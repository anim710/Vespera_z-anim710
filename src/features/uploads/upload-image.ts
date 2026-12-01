import type { UploadKind } from "@/lib/cloudinary";
import { getUploadSignature } from "./actions";

const MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export type UploadResult =
  { error: string } | { publicId: string; url: string };

/** Browser → Cloudinary directly, with a one-file signature from our server. */
export async function uploadImage(
  file: File,
  kind: UploadKind,
): Promise<UploadResult> {
  // Friendly early checks; Cloudinary and the server enforce the real limits.
  if (!IMAGE_TYPES.includes(file.type))
    return { error: "Use a JPEG, PNG, WebP or GIF image." };
  if (file.size > MAX_BYTES) return { error: "Images can be at most 5 MB." };
  try {
    const signed = await getUploadSignature(kind);
    if ("error" in signed) return signed;
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", signed.apiKey);
    form.append("timestamp", String(signed.timestamp));
    form.append("public_id", signed.publicId);
    form.append("overwrite", "false");
    form.append("allowed_formats", signed.allowedFormats);
    form.append("signature", signed.signature);
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
      { method: "POST", body: form },
    );
    const body = (await response.json()) as { public_id?: string };
    if (!response.ok || body.public_id !== signed.publicId) {
      return { error: "Upload failed. Try another image." };
    }
    return { publicId: signed.publicId, url: signed.url };
  } catch {
    return { error: "Upload failed. Check your connection and try again." };
  }
}
