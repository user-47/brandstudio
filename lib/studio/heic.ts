/**
 * iPhone photos (HEIC/HEIF) for studio uploads. Browsers other than Safari can't draw HEIC, so
 * the photo is converted to a JPEG in the browser as soon as it's picked. Re-encoding through a
 * canvas also drops the photo's metadata (GPS location and so on). Nothing leaves the computer.
 */

/** Longest side of the converted JPEG; designs export at up to 2160 px, so this leaves room to zoom. */
const MAX_EDGE = 4096;

export const HEIC_ACCEPT = "image/heic,image/heif,.heic,.heif";

export const isHeicFile = (f: File) => /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

async function decode(file: File): Promise<ImageBitmap> {
  // Safari decodes HEIC natively (and quickly); everything else uses libheif compiled to WebAssembly,
  // loaded only when a HEIC photo turns up (it's about 3 MB).
  try {
    return await createImageBitmap(file);
  } catch {
    const { heicTo } = await import("heic-to/next");
    return heicTo({ blob: file, type: "bitmap" });
  }
}

export async function heicToJpeg(file: File): Promise<Blob> {
  let bmp: ImageBitmap;
  try {
    bmp = await decode(file);
  } catch {
    throw new Error("Couldn't read that HEIC photo. Try exporting it from Photos as a JPEG.");
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't convert that HEIC photo. Try exporting it from Photos as a JPEG.");
  return blob;
}
