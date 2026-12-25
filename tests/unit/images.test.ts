import { afterEach, describe, expect, it, vi } from "vitest";
import { clampOffset, cropSquare } from "@/lib/images/crop";
import { optimizeImage, targetSize } from "@/lib/images/optimize";

it("limits the long side, keeps proportions and never enlarges", () => {
  expect(targetSize(4000, 3000)).toEqual({ width: 2560, height: 1920 });
  expect(targetSize(3000, 4000)).toEqual({ width: 1920, height: 2560 });
  expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 });
  expect(targetSize(100_000, 1)).toEqual({ width: 2560, height: 1 });
});

describe("optimizing", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([["a.png", "image/png"], ["b.JPG", "image/jpeg"], ["c.webp", "image/webp"], ["d.gif", "image/gif"]])("keeps the name and format of %s", async (name, type) => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 4000, height: 3000, close() {} }));
    vi.stubGlobal("document", { createElement: () => ({
      getContext: () => ({ drawImage() {} }),
      toBlob: (done: (blob: Blob) => void, wanted: string) => done(new Blob(["x"], { type: wanted })),
    }) });
    const result = await optimizeImage(new File(["x".repeat(100)], name, { type }));
    expect([result.name, result.type]).toEqual([name, type]);
    expect(result.size).toBe(/png|jpg/i.test(name) ? 1 : 100);
  });
});

describe("cropping", () => {
  const image = { width: 400, height: 200 };
  it("starts on the centered square", () => expect(cropSquare({ x: 0, y: 0 }, image, 100, 1)).toEqual({ x: 100, y: 0, side: 200 }));
  it("never shows space outside the image", () => {
    const corner = clampOffset({ x: 999, y: 999 }, image, 100, 2);
    expect(cropSquare(corner, image, 100, 2)).toEqual({ x: 0, y: 0, side: 100 });
    const opposite = clampOffset({ x: -999, y: -999 }, image, 100, 2);
    expect(cropSquare(opposite, image, 100, 2)).toEqual({ x: 300, y: 100, side: 100 });
  });
});
