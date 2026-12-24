"use client";

// Turns a camera frame or a chosen file into an upright JPEG that is ready to
// send. Redrawing on a canvas also drops location and other photo metadata.

const FULL = { maxEdge: 2000, quality: 0.88 };
/** Small enough to send over a weak mobile connection. */
export const LIGHT = { maxEdge: 1280, quality: 0.72 };
export const MIN_EDGE = 360;

export type Photo = { blob: Blob; url: string; warning: string | null };

/** `aspect` crops to the middle, matching what the viewfinder showed. */
export async function toPhoto(
  source: HTMLVideoElement | ImageBitmap,
  aspect?: number,
  size = FULL
): Promise<Photo> {
  const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!sw || !sh) throw new Error("The camera is not ready yet. Please try again.");
  let w = sw;
  let h = sh;
  if (aspect) {
    if (sw / sh > aspect) w = sh * aspect;
    else h = sw / aspect;
  }
  if (Math.min(w, h) < MIN_EDGE) {
    throw new Error("This photo is too small to read. Please use a larger one.");
  }
  const scale = Math.min(1, size.maxEdge / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser cannot process photos.");
  // JPEG has no see-through areas; without this they would turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", size.quality));
  if (!blob) throw new Error("The photo could not be saved. Please try again.");
  return { blob, url: URL.createObjectURL(blob), warning: inspect(canvas) };
}

export async function fileToPhoto(file: File, size = FULL): Promise<Photo> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This file could not be opened as a photo. Please choose a JPG or PNG.");
  }
  try {
    return await toPhoto(bitmap, undefined, size);
  } finally {
    bitmap.close();
  }
}

/** Rough check for photos that are clearly too dark, washed out or blurred. */
function inspect(full: HTMLCanvasElement): string | null {
  const w = 320;
  const h = Math.max(3, Math.round((full.height / full.width) * w));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(full, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const grey = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < grey.length; i++) {
    const v = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    grey[i] = v;
    sum += v;
  }
  const mean = sum / grey.length;
  if (mean < 45) return "This photo looks very dark. Try again with more light.";
  if (mean > 235) return "This photo looks too bright. Move away from direct light.";

  let total = 0;
  let squares = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const edge = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - w]! - grey[i + w]!;
      total += edge;
      squares += edge * edge;
      n++;
    }
  }
  const variance = squares / n - (total / n) ** 2;
  return variance < 25 ? "This photo looks blurred. Hold still and try again." : null;
}
