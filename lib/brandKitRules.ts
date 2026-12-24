import type { BrandColor, BrandFont, BrandKitFileKind } from "@/types";

// Shared by the brand kit form and its API routes so both enforce the same limits.
export const brandKitLimits = {
  maxFiles: 25,
  maxFileBytes: 100 * 1024 * 1024,
  maxTotalBytes: 500 * 1024 * 1024,
  maxColors: 10,
  maxFonts: 8,
  maxNameLength: 80,
  maxNotesLength: 1000,
  maxUrlLength: 500,
};

// The "Ask FMC to get it" form.
export const brandRequestUses = [
  "Video or edit",
  "Photos or social media post",
  "Graphic or thumbnail",
  "Shirt or merch",
  "Something else",
];

export const brandRequestLimits = { name: 80, email: 254, details: 1500 };

export const brandKitRoles = ["Team member", "Mentor", "Alumni", "Other"];

const previewableImageExtensions = ["png", "jpg", "jpeg", "svg", "webp", "gif"];
const otherLogoExtensions = ["ai", "eps"];
const fontExtensions = ["ttf", "otf", "woff", "woff2"];
const guideExtensions = ["pdf"];
const archiveExtensions = ["zip"];

export const brandKitAcceptedExtensions = [
  ...previewableImageExtensions,
  ...otherLogoExtensions,
  ...fontExtensions,
  ...guideExtensions,
  ...archiveExtensions,
];

export function getFileExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

export function isAcceptedBrandFile(fileName: string) {
  return brandKitAcceptedExtensions.includes(getFileExtension(fileName));
}

// Only images a browser can preview count as "logo"; .ai/.eps are listed as files.
export function getBrandFileKind(fileName: string): BrandKitFileKind {
  const extension = getFileExtension(fileName);

  if (previewableImageExtensions.includes(extension)) {
    return "logo";
  }

  if (fontExtensions.includes(extension)) {
    return "font";
  }

  if (guideExtensions.includes(extension)) {
    return "guide";
  }

  return "other";
}

const mimeTypesByExtension: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  webp: "image/webp",
  gif: "image/gif",
  ai: "application/postscript",
  eps: "application/postscript",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  pdf: "application/pdf",
  zip: "application/zip",
};

export function getBrandFileMimeType(fileName: string) {
  return mimeTypesByExtension[getFileExtension(fileName)] || "application/octet-stream";
}

export function normalizeHexColor(value: unknown) {
  const match = String(value || "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);

  if (!match) {
    return undefined;
  }

  const hex = match[1].length === 3
    ? match[1].split("").map((character) => character + character).join("")
    : match[1];

  return `#${hex.toUpperCase()}`;
}

export function normalizeHttpUrl(value: unknown) {
  const trimmed = String(value || "").trim();

  if (!trimmed || trimmed.length > brandKitLimits.maxUrlLength) {
    return undefined;
  }

  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function parseBrandColors(value: unknown): BrandColor[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .flatMap((item): BrandColor[] => {
      const hex = normalizeHexColor(item?.hex);
      const name = String(item?.name || "").trim().slice(0, 40) || undefined;

      return hex ? [{ hex, name }] : [];
    })
    .slice(0, brandKitLimits.maxColors);
}

export function parseBrandFonts(value: unknown): BrandFont[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => ({
      name: String(item?.name || "").trim().slice(0, 60),
      usage: String(item?.usage || "").trim().slice(0, 40) || undefined,
      url: normalizeHttpUrl(item?.url),
    }))
    .filter((font) => font.name.length > 0)
    .slice(0, brandKitLimits.maxFonts);
}
