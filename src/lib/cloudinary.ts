import { createHash } from "node:crypto";

/**
 * Cloudinary upload signature: parameters sorted by name, joined as
 * "key=value&…", the API secret appended, SHA-1 hex (per Cloudinary's docs).
 */
export function signParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1")
    .update(payload + apiSecret)
    .digest("hex");
}

export const avatarFolder = (userId: string) => `vespara/avatars/${userId}`;

/** Only plain ids inside the user's own folder (no paths, URLs or "..") are accepted. */
export function isOwnAvatarId(publicId: string, userId: string): boolean {
  const prefix = `${avatarFolder(userId)}/`;
  return (
    publicId.startsWith(prefix) &&
    /^[A-Za-z0-9_-]{1,100}$/.test(publicId.slice(prefix.length))
  );
}

/** Delivery URL built on the server: cropped, resized and re-encoded. */
export function avatarUrl(cloudName: string, publicId: string): string {
  return `https://res.cloudinary.com/${cloudName}/image/upload/c_fill,g_face,w_256,h_256,f_auto,q_auto/${publicId}`;
}
