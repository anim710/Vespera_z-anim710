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

/** Each kind of upload lives in its own per-user folder. */
export const UPLOAD_KINDS = ["avatars", "posts"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

export const uploadFolder = (kind: UploadKind, userId: string) =>
  `vespara/${kind}/${userId}`;

/** Only plain ids inside the user's own folder (no paths, URLs or "..") are accepted. */
export function isOwnUploadId(
  kind: UploadKind,
  publicId: string,
  userId: string,
): boolean {
  const prefix = `${uploadFolder(kind, userId)}/`;
  return (
    publicId.startsWith(prefix) &&
    /^[A-Za-z0-9_-]{1,100}$/.test(publicId.slice(prefix.length))
  );
}

/** Every image we serve starts with this; anything else is someone else's host. */
export const imageUrlPrefix = (cloudName: string) =>
  `https://res.cloudinary.com/${cloudName}/image/upload/`;

// Delivery URLs are built on the server: resized and re-encoded by Cloudinary.
const TRANSFORMS = {
  avatar: "c_fill,g_face,w_256,h_256,f_auto,q_auto",
  cover: "c_fill,g_auto,w_1200,h_630,f_auto,q_auto",
  inline: "c_limit,w_1600,f_auto,q_auto",
} as const;

export function imageUrl(
  cloudName: string,
  publicId: string,
  size: keyof typeof TRANSFORMS,
): string {
  return `${imageUrlPrefix(cloudName)}${TRANSFORMS[size]}/${publicId}`;
}
