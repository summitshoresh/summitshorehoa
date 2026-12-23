/**
 * Shrinks photos in the browser before they are uploaded. Use this for every
 * image upload in the portal.
 *
 * - JPEG: at most 2560 px on the long side, saved at 90% quality, which looks
 *   the same as the original on screen. Location data is dropped with it.
 * - PNG: resized the same way and stored without any loss, so text stays sharp.
 * - GIF and WebP: left alone, because they may be animated.
 * - The original is kept whenever optimizing does not save at least 10%.
 */
export const MAX_EDGE = 2560;
const JPEG_QUALITY = 0.9;
const WORTHWHILE = 0.9;

export function targetSize(width: number, height: number) {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function optimizeImage(file: File): Promise<File> {
  const jpeg = /\.jpe?g$/i.test(file.name);
  if (!jpeg && !/\.png$/i.test(file.name)) return file;
  try {
    // Applies the camera's rotation, which would otherwise be lost with the metadata.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = targetSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    // WebP at quality 1 is lossless. Browsers that cannot write it return a PNG instead.
    const blob = await new Promise<Blob | null>((resolve) =>
      jpeg ? canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY) : canvas.toBlob(resolve, "image/webp", 1));
    if (!blob || blob.size > file.size * WORTHWHILE) return file;
    const name = blob.type === "image/webp" ? file.name.replace(/\.png$/i, ".webp") : file.name;
    return new File([blob], name, { type: blob.type });
  } catch {
    return file; // Not a readable image. The server's content check decides what happens to it.
  }
}
