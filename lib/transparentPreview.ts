import sharp from "sharp";

const maxPixels = 100_000_000;

/** File types that can be see-through. Drive's own previews fill the background in and can stretch SVGs. */
export const transparentTypes = ["image/png", "image/webp", "image/svg+xml"];

/**
 * A resized preview that keeps transparency and proportions. Always returns a
 * bitmap, so an uploaded SVG's code never runs on our site. Returns null when
 * it can't be drawn faithfully here, like an SVG that needs an installed font.
 */
export async function createTransparentPreview(bytes: Buffer, mimeType: string, size: number) {
  const isSvg = mimeType === "image/svg+xml";

  if (isSvg && /<text[\s>]/i.test(bytes.toString("utf8"))) {
    return null;
  }

  try {
    const { width = 0, height = 0 } = await sharp(bytes, { limitInputPixels: maxPixels }).metadata();
    // Draw SVGs at the preview's size instead of enlarging a small bitmap.
    const density = isSvg
      ? Math.min(2400, Math.max(1, (72 * size) / Math.max(width, height, 1)))
      : undefined;

    return await sharp(bytes, { limitInputPixels: maxPixels, density })
      .rotate()
      .resize(size, size, { fit: "inside", withoutEnlargement: !isSvg })
      .webp({ quality: 90 })
      .toBuffer();
  } catch {
    return null;
  }
}
