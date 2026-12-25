import { lookup } from "dns/promises";
import { isIP } from "net";
import type {
  BrandDownload,
  BrandFontInfo,
  BrandKit,
  BrandLink,
  BrandLogo,
  BrandSwatch,
  TeamBranding,
} from "@/types";
import { getGitHubLogo, getMissingLogoColors, looksLikeLogo, matchesTeamColors } from "@/lib/logoImages";

type TbaTeam = {
  nickname?: string;
  website?: string | null;
};

type TbaMedia = {
  type: string;
  foreign_key: string;
  details?: {
    base64Image?: string;
  };
};

type FrcColorsResponse = {
  primaryHex?: string;
  secondaryHex?: string;
  verified?: boolean;
};

type ScrapedLogo = {
  url: string;
  label: string;
  rank: number;
};

export type WebsiteScrape = {
  logos: ScrapedLogo[];
  colors: { hex: string; label: string }[];
  fonts: { name: string; url?: string }[];
};

const tbaAuthKey = process.env.TBA_AUTH_KEY;
const tbaBaseUrl = "https://www.thebluealliance.com/api/v3";
const scrapeUserAgent =
  "Mozilla/5.0 (compatible; FMC-BrandFinder/1.0; +https://www.firstmediacommunity.org)";
const maxHtmlBytes = 1_500_000;
const maxCssBytes = 600_000;
const maxStylesheets = 4;
const maxRedirects = 3;
const scrapeTimeoutMs = 7000;
const scrapeCacheTtlMs = 6 * 60 * 60 * 1000;
const scrapeCache = new Map<string, { value: WebsiteScrape; expiresAt: number }>();

// ---------------------------------------------------------------------------
// Safe fetching. Team websites come from TBA, which teams edit themselves, so
// every request (and every redirect) is checked against private addresses.
// ---------------------------------------------------------------------------

function isPrivateIPv4(address: string) {
  const [a, b] = address.split(".").map(Number);

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateAddress(address: string) {
  if (isIP(address) === 4) {
    return isPrivateIPv4(address);
  }

  const normalized = address.toLowerCase();
  const mappedIPv4 = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);

  if (mappedIPv4) {
    return isPrivateIPv4(mappedIPv4[1]);
  }

  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80") ||
    normalized.startsWith("ff")
  );
}

async function isPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }

  if (url.port && url.port !== "80" && url.port !== "443") {
    return false;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");

  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    return false;
  }

  try {
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true });

    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

async function readLimitedBytes(response: Response, maxBytes: number) {
  if (!response.body) {
    return Buffer.alloc(0);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (total < maxBytes) {
    const { done, value } = await reader.read();

    if (done || !value) {
      break;
    }

    chunks.push(value);
    total += value.byteLength;
  }

  await reader.cancel().catch(() => undefined);

  return Buffer.concat(chunks).subarray(0, maxBytes);
}

// Fetches from sites teams link to. Checks every redirect, so a link can't reach
// our own network.
export async function safeFetchBytes(startUrl: string, maxBytes: number, accept: string) {
  let url = new URL(startUrl);

  for (let redirect = 0; redirect <= maxRedirects; redirect += 1) {
    if (!(await isPublicUrl(url))) {
      return null;
    }

    const response = await fetch(url, {
      headers: {
        Accept: accept,
        "User-Agent": scrapeUserAgent,
      },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(scrapeTimeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");

      if (!location) {
        return null;
      }

      url = new URL(location, url);
      continue;
    }

    if (!response.ok) {
      return null;
    }

    return {
      bytes: await readLimitedBytes(response, maxBytes),
      finalUrl: url,
      contentType: response.headers.get("content-type") || "",
    };
  }

  return null;
}

async function safeFetchText(startUrl: string, maxBytes: number, accept: string) {
  const file = await safeFetchBytes(startUrl, maxBytes, accept);

  return file && { ...file, text: new TextDecoder().decode(file.bytes) };
}

// ---------------------------------------------------------------------------
// HTML and CSS parsing. Regex is enough here: we only need a handful of tags
// and are fine missing the odd edge case.
// ---------------------------------------------------------------------------

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x2F;/gi, "/")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function getAttributes(tag: string) {
  const attributes: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

  for (const match of tag.matchAll(pattern)) {
    attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }

  return attributes;
}

function getTags(html: string, tagName: string) {
  return Array.from(html.matchAll(new RegExp(`<${tagName}\\b[^>]*>`, "gi"))).map(
    (match) => getAttributes(match[0]),
  );
}

function resolveUrl(value: string | undefined, base: URL) {
  if (!value || value.startsWith("data:") || value.startsWith("blob:")) {
    return undefined;
  }

  try {
    const url = new URL(value.trim(), base);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return undefined;
    }

    // Avoid mixed-content images on the HTTPS site.
    if (url.protocol === "http:") {
      url.protocol = "https:";
    }

    return url;
  } catch {
    return undefined;
  }
}

function getLargestSrcsetUrl(srcset: string | undefined) {
  if (!srcset) {
    return undefined;
  }

  let best: { url: string; size: number } | undefined;

  // Wix image URLs contain commas (/w_324,h_324,al_c/), so only split between images.
  for (const candidate of srcset.split(/(?<=\s[\d.]+[wx])\s*,\s*|,\s+/)) {
    const [url, descriptor = ""] = candidate.trim().split(/\s+/);
    const size = Number.parseFloat(descriptor) || 1;

    if (url && (!best || size > best.size)) {
      best = { url, size };
    }
  }

  return best?.url;
}

// Website builders serve resized copies; these ask for the original upload.
function getOriginalImageUrl(url: URL) {
  if (url.hostname === "static.wixstatic.com") {
    const match = url.pathname.match(/^(\/media\/[^/]+)/);

    if (match) {
      return new URL(match[1], url.origin).toString();
    }
  }

  if (url.hostname.endsWith("squarespace-cdn.com")) {
    const original = new URL(url);
    original.search = "?format=original";
    return original.toString();
  }

  // WordPress resizes uploads to name-150x150.png; the original drops the size.
  if (url.pathname.includes("/wp-content/uploads/")) {
    const original = new URL(url);
    original.pathname = original.pathname.replace(/-\d{2,4}x\d{2,4}(\.\w+)$/, "$1");
    return original.toString();
  }

  return url.toString();
}

// Other brands' logos that show up on team sites: common FRC sponsors, FIRST itself,
// and website builders. Matched as whole words in the file name or alt text.
const otherBrandPattern =
  /(^|[^a-z])(first|frc|ftc|fll|nasa|google|haas|boeing|lockheed|raytheon|rtx|northrop|bae|boston scientific|medtronic|intuitive|qualcomm|microsoft|amazon|apple|intel|nvidia|ford|gm|general motors|toyota|honda|tesla|chevron|exxon|exxonmobil|bosch|siemens|solidworks|onshape|autodesk|gene haas|plug and play|comcast|disney|dow|jcpenney|bayer|abbott|caterpillar|john deere|instagram|facebook|youtube|twitter|tiktok|github|discord|wix|weebly|squarespace)([^a-z]|$)/i;

function isOtherBrand(...values: (string | undefined)[]) {
  return values.some(
    (value) => value && otherBrandPattern.test(safeDecode(value).replace(/[_\-+.]+/g, " ")),
  );
}

// Original uploads can be huge (one team's is 27,900 px wide), so previews use a resized copy.
function getPreviewImageUrl(url: string) {
  return /^https:\/\/static\.wixstatic\.com\/media\/[^/]+$/.test(url)
    ? `${url}/v1/fit/w_800,h_600/logo.png`
    : url;
}

function mentionsLogo(...values: (string | undefined)[]) {
  return values.some((value) => value && /logo|brand|emblem/i.test(value));
}

function getIconSize(sizes: string | undefined) {
  const match = sizes?.match(/(\d+)x\d+/);
  return match ? Number(match[1]) : 0;
}

const unconfirmedLabel = "Might be a school or sponsor";

function findLogos(html: string, pageUrl: URL, teamNumber: string, teamName?: string) {
  const logos: ScrapedLogo[] = [];
  const hints = [teamNumber, ...(teamName?.toLowerCase().split(/\s+/) || [])].filter(
    (hint) => hint.length >= 3,
  );

  function add(rawUrl: string | undefined, label: string, rank: number) {
    const url = resolveUrl(rawUrl, pageUrl);

    // A free Wix or Weebly site uses the builder's own icon.
    if (url && !/(^|\.)(wix|weebly|squarespace)\.com$/i.test(url.hostname)) {
      logos.push({ url: getOriginalImageUrl(url), label, rank });
    }
  }

  // Structured data often names the official logo directly.
  for (const match of html.matchAll(/"logo"\s*:\s*(?:\{[^}]*?"url"\s*:\s*)?"([^"]+)"/gi)) {
    add(match[1].replace(/\\\//g, "/"), "Logo from site data", 0);
  }

  let imageLogoCount = 0;
  let hasUnnamedLogo = false;

  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const img = getAttributes(match[0]);
    const src =
      getLargestSrcsetUrl(img.srcset || img["data-srcset"]) ||
      img["data-src"] ||
      img["data-lazy-src"] ||
      img.src;

    if (!src || imageLogoCount >= 3) {
      continue;
    }

    const fileName = src.split("?")[0].split("/").pop()?.toLowerCase() || "";

    // Favicons tagged "logo" are usually tiny, and often another brand's.
    if (fileName.endsWith(".ico") || !mentionsLogo(fileName, img.alt, img.class, img.id)) {
      continue;
    }

    // Sponsor walls are full of other companies' logos.
    const before = html.slice(Math.max(0, (match.index || 0) - 1500), match.index);

    if (/sponsor|partner|supporter|donor/i.test(before) || /sponsor|partner/i.test(match[0])) {
      continue;
    }

    const namesTeam = [fileName, img.alt]
      .some((value) => value && hints.some((hint) => value.toLowerCase().includes(hint)));
    const isSvg = fileName.endsWith(".svg");

    // Without the team's name on it, only trust the first one (usually the header).
    if (!namesTeam && (hasUnnamedLogo || isOtherBrand(fileName, img.alt))) {
      continue;
    }

    hasUnnamedLogo ||= !namesTeam;
    // Could be their school, a sponsor, or an event they run, so it goes last.
    add(
      src,
      namesTeam ? (isSvg ? "Logo (SVG)" : "Logo image") : unconfirmedLabel,
      namesTeam ? 1 : 6,
    );
    imageLogoCount += 1;
  }

  for (const link of getTags(html, "link")) {
    const rel = link.rel?.toLowerCase() || "";

    if (rel.includes("apple-touch-icon")) {
      add(link.href, "App icon", 3);
    } else if (rel.includes("mask-icon") || (rel.includes("icon") && link.href?.includes(".svg"))) {
      add(link.href, "Icon (SVG)", 3);
    } else if (rel.includes("icon") && getIconSize(link.sizes) >= 96) {
      add(link.href, `Icon (${getIconSize(link.sizes)}px)`, 4);
    }
  }

  for (const meta of getTags(html, "meta")) {
    const key = (meta.property || meta.name || "").toLowerCase();

    // Social previews are usually team photos; keep them only if named as a logo.
    if ((key === "og:image" || key === "twitter:image") && mentionsLogo(meta.content)) {
      const fileName = meta.content.split("?")[0].split("/").pop()?.toLowerCase() || "";
      const namesTeam = hints.some((hint) => fileName.includes(hint));

      add(meta.content, namesTeam ? "Social preview logo" : unconfirmedLabel, namesTeam ? 5 : 6);
    }
  }

  const seen = new Set<string>();

  return logos
    .sort((a, b) => a.rank - b.rank)
    .filter((logo) => {
      const key = safeDecode(logo.url.replace(/^https?:/, ""));

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    })
    .slice(0, 6);
}

function normalizeHex(value: string | undefined) {
  const match = value?.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i);

  if (!match) {
    return undefined;
  }

  const hex = match[1].length === 3
    ? match[1].split("").map((character) => character + character).join("")
    : match[1];

  return `#${hex.toUpperCase()}`;
}

function isNeutral(hex: string) {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);

  return Math.max(r, g, b) - Math.min(r, g, b) < 18;
}

function findColors(html: string, css: string) {
  const colors: { hex: string; label: string }[] = [];

  for (const meta of getTags(html, "meta")) {
    const name = (meta.name || "").toLowerCase();

    if (name === "theme-color" || name === "msapplication-tilecolor") {
      const hex = normalizeHex(meta.content);

      if (hex) {
        colors.push({ hex, label: "Website theme color" });
      }
    }
  }

  // CSS variables named like brand colors (--primary, --brand-accent, ...).
  const variablePattern =
    /--([\w-]*(?:primary|secondary|accent|brand|main)[\w-]*)\s*:\s*(#[0-9a-f]{3,8})\b/gi;

  for (const match of `${html}\n${css}`.matchAll(variablePattern)) {
    const hex = normalizeHex(match[2]);

    if (hex && !isNeutral(hex)) {
      colors.push({ hex, label: `Website CSS (--${match[1]})` });
    }
  }

  const seen = new Set<string>();

  return colors
    .filter(({ hex }) => {
      if (seen.has(hex)) {
        return false;
      }

      seen.add(hex);
      return true;
    })
    .slice(0, 5);
}

const ignoredFontPattern =
  /icon|awesome|^wsocial|glyph|dashicons|icomoon|eicons|swiper|slick|revicons|themify|genericons|woocommerce|ui-font|wixfreemium|^astra$|^wf_|^madefor|^helvetica|^arial|^times|^georgia|^verdana|^tahoma|^courier|^segoe|^roboto mono$|^system-ui|^inherit$|^initial$|serif$|^monospace$|^cursive$|^fantasy$|^-apple-system|^blinkmacsystemfont/i;

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const fontWeightWords =
  /\s+(thin|extralight|light|regular|book|medium|semibold|demibold|bold|extrabold|heavy|black|italic|oblique)$/i;

function cleanFontName(value: string) {
  const name = safeDecode(value.replace(/\+/g, " "))
    .replace(/["']/g, "")
    .split(":")[0]
    .trim();

  // Wix and similar builders name fonts like "avenir-lt-w01_35-light1475496".
  if (/^[a-z0-9_-]+$/.test(name)) {
    let pretty = name
      .replace(/\d{4,}$/, "")
      .replace(/-w0\d/g, "")
      .replace(/_\d+/g, "")
      .replace(/[-_]+/g, " ")
      .trim();

    while (fontWeightWords.test(pretty)) {
      pretty = pretty.replace(fontWeightWords, "");
    }

    return pretty.replace(/\b\w/g, (character) => character.toUpperCase());
  }

  return name;
}

function findFonts(html: string, css: string, stylesheetUrls: string[]) {
  const fonts = new Map<string, { name: string; url?: string }>();

  function add(rawName: string, url?: string) {
    const rawTrimmed = rawName.replace(/["']/g, "").trim();
    const name = cleanFontName(rawName);

    if (
      name.length < 2 ||
      name.length > 60 ||
      ignoredFontPattern.test(name) ||
      ignoredFontPattern.test(rawTrimmed)
    ) {
      return;
    }

    const key = name.toLowerCase();

    if (!fonts.has(key) || (url && !fonts.get(key)?.url)) {
      fonts.set(key, { name, url });
    }
  }

  const googleFontUrls = [
    ...stylesheetUrls,
    ...Array.from(`${html}\n${css}`.matchAll(/fonts\.googleapis\.com\/css2?\?[^"')\s]+/gi)).map(
      (match) => `https://${match[0]}`,
    ),
  ].filter((url) => url.includes("fonts.googleapis.com"));

  for (const rawUrl of googleFontUrls) {
    try {
      const url = new URL(decodeEntities(rawUrl));

      for (const family of url.searchParams.getAll("family")) {
        for (const name of family.split("|")) {
          const cleaned = cleanFontName(name);
          add(cleaned, `https://fonts.google.com/specimen/${cleaned.replace(/ /g, "+")}`);
        }
      }
    } catch {
      // Ignore malformed font links.
    }
  }

  for (const match of css.matchAll(/@font-face\s*{[^}]*?font-family\s*:\s*([^;}]+)/gi)) {
    add(match[1]);
  }

  return Array.from(fonts.values()).slice(0, 6);
}

function getStylesheetUrls(html: string, pageUrl: URL) {
  return getTags(html, "link")
    .filter((link) => link.rel?.toLowerCase().includes("stylesheet") && link.href)
    .map((link) => resolveUrl(link.href, pageUrl))
    .filter((url): url is URL => Boolean(url));
}

// Only fetch CSS that is likely to name the site's own fonts: the site itself
// and Adobe Fonts kits (used by Squarespace and many custom sites).
function shouldFetchStylesheet(url: URL, pageUrl: URL) {
  const pageSite = pageUrl.hostname.split(".").slice(-2).join(".");

  return url.hostname.endsWith(pageSite) || url.hostname === "use.typekit.net";
}

export async function scrapeTeamWebsite(website: string, teamNumber: string, teamName?: string) {
  const cached = scrapeCache.get(website);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const page = await safeFetchText(website, maxHtmlBytes, "text/html,application/xhtml+xml");

  if (!page || (page.contentType && !page.contentType.includes("html"))) {
    return null;
  }

  const stylesheetUrls = getStylesheetUrls(page.text, page.finalUrl);
  const inlineCss = Array.from(page.text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi))
    .map((match) => match[1])
    .join("\n");
  const fetchedCss = await Promise.all(
    stylesheetUrls
      .filter((url) => shouldFetchStylesheet(url, page.finalUrl))
      .slice(0, maxStylesheets)
      .map((url) =>
        safeFetchText(url.toString(), maxCssBytes, "text/css,*/*;q=0.1")
          .then((result) => result?.text || "")
          .catch(() => ""),
      ),
  );
  const css = [inlineCss, ...fetchedCss].join("\n");
  const value: WebsiteScrape = {
    logos: findLogos(page.text, page.finalUrl, teamNumber, teamName),
    colors: findColors(page.text, css),
    fonts: findFonts(page.text, css, stylesheetUrls.map((url) => url.toString())),
  };

  scrapeCache.set(website, { value, expiresAt: Date.now() + scrapeCacheTtlMs });

  return value;
}

// ---------------------------------------------------------------------------
// Other automatic sources
// ---------------------------------------------------------------------------

async function fetchTba<T>(path: string) {
  if (!tbaAuthKey) {
    return null;
  }

  try {
    const response = await fetch(`${tbaBaseUrl}${path}`, {
      headers: { "X-TBA-Auth-Key": tbaAuthKey },
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(8000),
    });

    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

async function getTbaAvatar(teamNumber: string) {
  const currentYear = new Date().getFullYear();

  for (const year of [currentYear, currentYear - 1, currentYear - 2]) {
    const media = await fetchTba<TbaMedia[]>(`/team/frc${teamNumber}/media/${year}`);
    const avatar = media?.find((item) => item.type === "avatar" && item.details?.base64Image);

    if (avatar?.details?.base64Image) {
      return `data:image/png;base64,${avatar.details.base64Image}`;
    }
  }

  return undefined;
}

async function getFrcColors(teamNumber: string) {
  try {
    const response = await fetch(`https://api.frc-colors.com/v1/team/${teamNumber}`, {
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(6000),
    });

    return response.ok ? ((await response.json()) as FrcColorsResponse) : null;
  } catch {
    return null;
  }
}

async function getFrcLogo(teamNumber: string) {
  try {
    const response = await fetch("https://logos.frc.sh/", {
      next: { revalidate: 60 * 60 * 24 },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return undefined;
    }

    const html = await response.text();
    const img = getTags(html, "img").find((tag) => tag.alt === `Team ${teamNumber}`);

    return img?.src ? new URL(img.src, "https://logos.frc.sh/").toString() : undefined;
  } catch {
    return undefined;
  }
}

// The channel's own picture, usually the team's logo. TBA stores channels as a
// handle ("@team254"), an id ("channel/UC..."), or an old username ("user/...").
async function getYouTubeLogo(channel: string | undefined) {
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey || !channel) {
    return undefined;
  }

  const id = channel.match(/(?:^|\/)(UC[\w-]{22})$/)?.[1];
  const username = channel.match(/^user\/([^/]+)/)?.[1];
  const handle = channel.replace(/^c\//, "").replace(/^@/, "").split("/")[0];
  // A plain name could be a handle or, for older channels, a username.
  const lookups: [string, string][] = id
    ? [["id", id]]
    : username
      ? [["forUsername", username]]
      : [["forHandle", `@${handle}`], ["forUsername", handle]];

  try {
    for (const [field, value] of lookups) {
      const params = new URLSearchParams({ part: "snippet", key: apiKey, [field]: value });
      const response = await fetch(`https://www.googleapis.com/youtube/v3/channels?${params}`, {
        next: { revalidate: 60 * 60 * 24 },
        signal: AbortSignal.timeout(6000),
      });
      const data = (await response.json()) as {
        items?: { snippet?: { thumbnails?: Record<string, { url?: string }> } }[];
      };
      const thumbnails = data.items?.[0]?.snippet?.thumbnails;
      const url = thumbnails?.high?.url || thumbnails?.medium?.url;

      if (url) {
        return (await looksLikeLogo(url)) ? url : undefined;
      }
    }

    return undefined;
  } catch {
    return undefined;
  }
}

const socialLabels: Record<string, { label: string; url: (key: string) => string }> = {
  "instagram-profile": { label: "Instagram", url: (key) => `https://www.instagram.com/${key}` },
  "twitter-profile": { label: "X / Twitter", url: (key) => `https://x.com/${key}` },
  "facebook-profile": { label: "Facebook", url: (key) => `https://www.facebook.com/${key}` },
  "youtube-channel": { label: "YouTube", url: (key) => `https://www.youtube.com/${key}` },
  "github-profile": { label: "GitHub", url: (key) => `https://github.com/${key}` },
};

function normalizeWebsite(website: string | null | undefined) {
  const trimmed = website?.trim();

  if (!trimmed) {
    return undefined;
  }

  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function getDriveDownloadUrl(fileId: string) {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

function getDrivePreviewUrl(fileId: string) {
  return `/api/media/thumbnail?fileId=${encodeURIComponent(fileId)}&size=800&v=2`;
}

// ---------------------------------------------------------------------------
// Putting it together. Team-submitted (approved) data comes first, then
// automatic sources, each labelled so visitors know how much to trust it.
// ---------------------------------------------------------------------------

export async function getTeamBranding(
  teamNumber: string,
  verifiedKit: BrandKit | null,
): Promise<TeamBranding> {
  const [tbaTeam, socials, avatar, frcColors, frcLogo] = await Promise.all([
    fetchTba<TbaTeam>(`/team/frc${teamNumber}`),
    fetchTba<{ type: string; foreign_key: string }[]>(`/team/frc${teamNumber}/social_media`),
    getTbaAvatar(teamNumber),
    getFrcColors(teamNumber),
    getFrcLogo(teamNumber),
  ]);
  const website = normalizeWebsite(tbaTeam?.website);
  const scrape = website
    ? await scrapeTeamWebsite(website, teamNumber, tbaTeam?.nickname).catch(() => null)
    : null;

  const teamHexes = [frcColors?.primaryHex, frcColors?.secondaryHex]
    .map(normalizeHex)
    .filter((hex): hex is string => Boolean(hex));
  const getSocial = (type: string) =>
    socials?.find((social) => social.type === type)?.foreign_key;
  const [gitHubLogo, youTubeLogo, siteLogos] = await Promise.all([
    getGitHubLogo(getSocial("github-profile")),
    getYouTubeLogo(getSocial("youtube-channel")),
    // An image that doesn't name the team still counts if it's in their colors.
    Promise.all(
      (scrape?.logos || []).map(async (logo) => {
        const previewUrl = getPreviewImageUrl(logo.url);
        const isMatch =
          logo.label === unconfirmedLabel && (await matchesTeamColors(previewUrl, teamHexes));

        return {
          url: logo.url,
          previewUrl,
          label: isMatch ? "Matches the team's colors" : logo.label,
          source: "website" as const,
        };
      }),
    ),
  ]);

  const logos: BrandLogo[] = [];
  const colors: BrandSwatch[] = [];
  const fonts: BrandFontInfo[] = [];
  const downloads: BrandDownload[] = [];

  for (const file of verifiedKit?.files || []) {
    if (file.kind === "logo") {
      logos.push({
        url: getDriveDownloadUrl(file.fileId),
        previewUrl: getDrivePreviewUrl(file.fileId),
        downloadUrl: getDriveDownloadUrl(file.fileId),
        label: file.name,
        source: "team",
      });
    } else {
      downloads.push({
        name: file.name,
        kind: file.kind,
        url: getDriveDownloadUrl(file.fileId),
      });
    }
  }

  for (const color of verifiedKit?.colors || []) {
    colors.push({ hex: color.hex, label: color.name || "Team color", source: "team" });
  }

  for (const font of verifiedKit?.fonts || []) {
    fonts.push({ name: font.name, usage: font.usage, url: font.url, source: "team" });
  }

  if (gitHubLogo) {
    logos.push({ url: gitHubLogo, previewUrl: gitHubLogo, label: "GitHub picture", source: "github" });
  }

  logos.push(...siteLogos.filter(({ label }) => label !== unconfirmedLabel));

  if (frcLogo) {
    logos.push({ url: frcLogo, previewUrl: frcLogo, label: "Community logo", source: "frc-logos" });
  }

  if (youTubeLogo) {
    logos.push({ url: youTubeLogo, previewUrl: youTubeLogo, label: "YouTube channel picture", source: "youtube" });
  }

  if (avatar) {
    logos.push({ url: avatar, previewUrl: avatar, label: "FIRST avatar (40px)", source: "tba" });
  }

  logos.push(...siteLogos.filter(({ label }) => label === unconfirmedLabel));

  const primary = normalizeHex(frcColors?.primaryHex);
  const secondary = normalizeHex(frcColors?.secondaryHex);

  if (primary) {
    colors.push({ hex: primary, label: frcColors?.verified ? "Primary (verified)" : "Primary", source: "frc-colors" });
  }

  if (secondary) {
    colors.push({ hex: secondary, label: frcColors?.verified ? "Secondary (verified)" : "Secondary", source: "frc-colors" });
  }

  // frc-colors only stores two colors per team, so add the others from the logo.
  const mainLogo = logos.find(
    ({ source, label, url }) =>
      source !== "team" && label !== unconfirmedLabel && !/\.svg($|\?)/i.test(url),
  );

  if (mainLogo) {
    const known = colors.map(({ hex }) => hex);

    for (const hex of await getMissingLogoColors(mainLogo.previewUrl, known)) {
      colors.push({ hex, label: "From their logo", source: mainLogo.source });
    }
  }

  for (const color of scrape?.colors || []) {
    colors.push({ ...color, source: "website" });
  }

  for (const font of scrape?.fonts || []) {
    fonts.push({ ...font, source: "website" });
  }

  const seenColors = new Set<string>();
  const seenFonts = new Set<string>();
  const links: BrandLink[] = [];

  if (website) {
    links.push({ label: "Website", url: website });
  }

  for (const social of socials || []) {
    const config = socialLabels[social.type];

    if (config && social.foreign_key) {
      links.push({ label: config.label, url: config.url(social.foreign_key) });
    }
  }

  links.push({ label: "The Blue Alliance", url: `https://www.thebluealliance.com/team/${teamNumber}` });

  return {
    teamNumber,
    teamName: tbaTeam?.nickname,
    website,
    websiteStatus: !website ? "none" : scrape ? "ok" : "failed",
    links,
    logos,
    colors: colors.filter(({ hex }) => !seenColors.has(hex) && Boolean(seenColors.add(hex))),
    fonts: fonts.filter(({ name }) => {
      const key = name.toLowerCase();
      return !seenFonts.has(key) && Boolean(seenFonts.add(key));
    }),
    downloads,
    guidelinesUrl: verifiedKit?.guidelinesUrl,
    notes: verifiedKit?.notes,
    verifiedKit: verifiedKit
      ? { submittedBy: verifiedKit.submittedBy, createdAt: verifiedKit.createdAt }
      : undefined,
  };
}
