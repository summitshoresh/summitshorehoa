/** Geometry for the photo cropper. The frame is a square of `frame` pixels; the offset moves the image's center. */
export type Point = { x: number; y: number };
type Size = { width: number; height: number };

export const PHOTO_SIZE = 512;
export const MAX_ZOOM = 4;

/** Zoom 1 fills the frame exactly. */
export const scaleFor = (image: Size, frame: number, zoom: number) => (frame / Math.min(image.width, image.height)) * zoom;

/** Keeps the image covering the whole frame. */
export function clampOffset(offset: Point, image: Size, frame: number, zoom: number): Point {
  const scale = scaleFor(image, frame, zoom);
  const limit = (length: number, value: number) => {
    const max = Math.max(0, (length * scale - frame) / 2);
    return Math.min(max, Math.max(-max, value));
  };
  return { x: limit(image.width, offset.x), y: limit(image.height, offset.y) };
}

/** The square of the original image that is visible in the frame. */
export function cropSquare(offset: Point, image: Size, frame: number, zoom: number) {
  const scale = scaleFor(image, frame, zoom);
  const side = frame / scale;
  return { x: image.width / 2 - offset.x / scale - side / 2, y: image.height / 2 - offset.y / scale - side / 2, side };
}
