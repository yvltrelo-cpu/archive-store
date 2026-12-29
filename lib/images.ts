import { supabase } from "./supabase";

const ALLOWED = ["image/png", "image/jpeg", "image/webp"];

/** Resize (never upscale) and re-encode in the browser before upload. */
async function optimise(file: File, maxSide: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.88));
  let out = await encode("image/webp");
  if (out?.type !== "image/webp") {
    // Some browsers cannot write WEBP. PNG keeps transparency; everything else becomes JPEG.
    out = await encode(file.type === "image/png" ? "image/png" : "image/jpeg");
  }
  if (!out) throw new Error("Could not process that image.");
  return out;
}

export async function uploadImage(file: File, folder: string, maxSide = 1600) {
  if (!ALLOWED.includes(file.type)) throw new Error("Use a PNG, JPG or WEBP image.");
  const blob = await optimise(file, maxSide);
  const ext = blob.type.split("/")[1];
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const bucket = supabase().storage.from("site-images");
  const { error } = await bucket.upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return { path, url: bucket.getPublicUrl(path).data.publicUrl };
}

export async function removeImage(path: string | null) {
  if (path) await supabase().storage.from("site-images").remove([path]);
}
