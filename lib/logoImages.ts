import sharp from "sharp";
import { safeFetchBytes } from "@/lib/teamBranding";

// Looks at the pixels of an image we found, to tell a team's logo from their
// school's or a sponsor's. Images come from other websites, so they are capped
// in size and only decoded as plain bitmaps.
const maxImageBytes = 4 * 1024 * 1024;
const maxPixels = 40_000_000;
const cacheTtlMs = 24 * 60 * 60 * 1000;
const maxCacheEntries = 2000;
const cache = new Map<string, { value: Promise<ImageInfo | null>; expiresAt: number }>();

type ImageInfo = {
  width: number;
  height: number;
  // How much of the image is each hue (0-359), ignoring grays. Sums to 1.
  hues: Map<number, number>;
  // Share of the visible pixels that have a clear color at all.
  colorful: number;
  // Share of the image made of its few main colors: high for logos, low for photos.
  solid: number;
};

function getHue(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);

  if (chroma < 45) {
    return undefined;
  }

  const sector =
    max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;

  return Math.round(sector * 60) % 360;
}

async function loadImageInfo(url: string): Promise<ImageInfo | null> {
  const file = await safeFetchBytes(url, maxImageBytes, "image/png,image/jpeg,image/webp,image/*;q=0.5");

  if (!file || !/^image\/(png|jpe?g|webp|gif)/i.test(file.contentType)) {
    return null;
  }

  const image = sharp(file.bytes, { limitInputPixels: maxPixels });
  const { width, height } = await image.metadata();
  const { data } = await image
    .resize(72, 72, { fit: "inside", kernel: "nearest" })
    .toColorspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Map<number, number>();
  const ranges = new Map<number, number>();
  let visible = 0;
  let colored = 0;

  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 128) {
      continue;
    }

    visible += 1;
    const range = ((data[index] >> 5) << 6) | ((data[index + 1] >> 5) << 3) | (data[index + 2] >> 5);
    ranges.set(range, (ranges.get(range) || 0) + 1);
    const hue = getHue(data[index], data[index + 1], data[index + 2]);

    if (hue !== undefined) {
      colored += 1;
      counts.set(hue, (counts.get(hue) || 0) + 1);
    }
  }

  return {
    width: width || 0,
    height: height || 0,
    hues: new Map(Array.from(counts, ([hue, count]) => [hue, count / colored])),
    colorful: visible ? colored / visible : 0,
    solid: visible
      ? Array.from(ranges.values())
          .sort((a, b) => b - a)
          .slice(0, 4)
          .reduce((sum, count) => sum + count, 0) / visible
      : 0,
  };
}

function getImageInfo(url: string) {
  const cached = cache.get(url);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (cache.size >= maxCacheEntries) {
    cache.clear();
  }

  const value = loadImageInfo(url).catch(() => null);
  cache.set(url, { value, expiresAt: Date.now() + cacheTtlMs });

  return value;
}

/** Whether most of an image's color is the team's. False when we can't tell, like an all-white logo. */
export async function matchesTeamColors(url: string, teamColors: string[]) {
  const teamHues = teamColors
    .map((hex) => Number.parseInt(hex.slice(1), 16))
    .map((value) => getHue((value >> 16) & 255, (value >> 8) & 255, value & 255))
    .filter((hue): hue is number => hue !== undefined);

  if (teamHues.length === 0) {
    return false;
  }

  const info = await getImageInfo(url);

  if (!info || info.colorful < 0.05) {
    return false;
  }

  let matching = 0;

  for (const [hue, share] of info.hues) {
    const distance = Math.min(
      ...teamHues.map((teamHue) => Math.min(Math.abs(hue - teamHue), 360 - Math.abs(hue - teamHue))),
    );

    if (distance <= 22) {
      matching += share;
    }
  }

  return matching >= 0.7;
}

/** Some teams use a photo of their robot as a profile picture. */
export async function looksLikeLogo(url: string) {
  const info = await getImageInfo(url);

  return Boolean(info && info.solid >= 0.6);
}

/** A team's GitHub picture, or undefined if they never set one. */
export async function getGitHubLogo(account: string | undefined) {
  const name = account?.split("/")[0];

  if (!name || !/^[a-z\d][a-z\d-]{0,38}$/i.test(name)) {
    return undefined;
  }

  const url = `https://github.com/${name}.png?size=460`;
  const info = await getImageInfo(url);

  // GitHub's generated pattern is always 420 x 420; uploaded pictures come back at 460 or less.
  return info && info.solid >= 0.6 && !(info.width === 420 && info.height === 420)
    ? url
    : undefined;
}

type Lab = [number, number, number];

// CIELAB, where distance is close to how different two colors look.
function toLab(r: number, g: number, b: number): Lab {
  const [lr, lg, lb] = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel > 0.04045 ? ((channel + 0.055) / 1.055) ** 2.4 : channel / 12.92;
  });
  const [x, y, z] = [
    (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047,
    lr * 0.2126 + lg * 0.7152 + lb * 0.0722,
    (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883,
  ].map((value) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116));

  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function hexToLab(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return toLab((value >> 16) & 255, (value >> 8) & 255, value & 255);
}

const labDistance = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Two colors closer than this look like the same brand color.
const sameColorDistance = 17;
const minColorShare = 0.03;
const paletteCache = new Map<string, { value: Promise<string[]>; expiresAt: number }>();

async function loadPalette(url: string) {
  const bytes = url.startsWith("data:")
    ? Buffer.from(url.slice(url.indexOf(",") + 1), "base64")
    : (await safeFetchBytes(url, maxImageBytes, "image/png,image/jpeg,image/webp,image/*;q=0.5"))?.bytes;

  if (!bytes || bytes.subarray(0, 300).toString("latin1").includes("<svg")) {
    return [];
  }

  const { data, info } = await sharp(bytes, { limitInputPixels: maxPixels })
    .resize(240, 240, { fit: "inside", kernel: "nearest", withoutEnlargement: true })
    .toColorspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => (y * info.width + x) * 4;
  const isClose = (a: number, b: number) =>
    data[b + 3] > 200 &&
    Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]) < 24;
  // Shaded areas have hundreds of slightly different shades, so count them in
  // small ranges and remember the most common exact shade in each.
  const ranges = new Map<number, Map<number, number>>();
  let total = 0;

  for (let y = 0; y < info.height - 1; y += 1) {
    for (let x = 0; x < info.width - 1; x += 1) {
      const index = at(x, y);

      // Only flat areas: the blended pixels along edges aren't real colors.
      if (data[index + 3] <= 200 || !isClose(index, at(x + 1, y)) || !isClose(index, at(x, y + 1))) {
        continue;
      }

      const color = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2];
      const range = ((data[index] >> 4) << 8) | ((data[index + 1] >> 4) << 4) | (data[index + 2] >> 4);
      const shades = ranges.get(range) || new Map<number, number>();
      shades.set(color, (shades.get(color) || 0) + 1);
      ranges.set(range, shades);
      total += 1;
    }
  }

  // Group look-alikes under their biggest range.
  const groups: { hex: string; lab: Lab; count: number }[] = [];
  const sorted = Array.from(ranges.values(), (shades) => {
    const [[color]] = Array.from(shades).sort((a, b) => b[1] - a[1]);
    const count = Array.from(shades.values()).reduce((sum, value) => sum + value, 0);

    return { color, count };
  }).sort((a, b) => b.count - a.count);

  for (const { color, count } of sorted) {
    const lab = toLab((color >> 16) & 255, (color >> 8) & 255, color & 255);
    const nearest = groups
      .map((group) => ({ group, distance: labDistance(group.lab, lab) }))
      .sort((a, b) => a.distance - b.distance)[0];

    if (nearest && nearest.distance < sameColorDistance) {
      nearest.group.count += count;
    } else {
      groups.push({ hex: `#${color.toString(16).padStart(6, "0").toUpperCase()}`, lab, count });
    }
  }

  return groups
    .filter(({ lab, count }) => {
      const isWhite = lab[0] > 92 && Math.hypot(lab[1], lab[2]) < 8;
      return !isWhite && count / total >= minColorShare;
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map(({ hex }) => hex);
}

/** The main colors in a logo that aren't already in `known`, biggest first. Skips white, which is usually background. */
export async function getMissingLogoColors(url: string, known: string[]) {
  const cached = paletteCache.get(url);
  const isFresh = cached && cached.expiresAt > Date.now();
  const value = isFresh ? cached.value : loadPalette(url).catch(() => []);

  if (!isFresh) {
    if (paletteCache.size >= maxCacheEntries) {
      paletteCache.clear();
    }

    paletteCache.set(url, { value, expiresAt: Date.now() + cacheTtlMs });
  }

  const knownLabs = known.map(hexToLab);

  return (await value).filter((hex) =>
    knownLabs.every((lab) => labDistance(lab, hexToLab(hex)) >= sameColorDistance),
  );
}
