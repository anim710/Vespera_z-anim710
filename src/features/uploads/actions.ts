"use server";

import { randomUUID } from "node:crypto";
import {
  imageUrl,
  signParams,
  UPLOAD_KINDS,
  type UploadKind,
  uploadFolder,
} from "@/lib/cloudinary";
import { getDb } from "@/lib/db";
import { parseEnv } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";

const ALLOWED_FORMATS = "jpg,png,webp,gif";
const LIMITS: Record<UploadKind, { max: number; windowMs: number }> = {
  avatars: { max: 10, windowMs: 3_600_000 },
  posts: { max: 60, windowMs: 3_600_000 },
};

export type UploadSignature =
  | { error: string }
  | {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      publicId: string;
      allowedFormats: string;
      signature: string;
      /** Where the image will be served once uploaded (in-post size). */
      url: string;
    };

/** Signs one upload into the user's own folder; the secret never leaves the server. */
export async function getUploadSignature(
  kind: UploadKind,
): Promise<UploadSignature> {
  const user = await requireUser();
  if (!UPLOAD_KINDS.includes(kind)) return { error: "Unknown upload type." };
  const env = parseEnv(process.env);
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    return { error: "Image uploads aren't set up yet." };
  }
  if (
    !(await consumeRateLimit(
      getDb(),
      `app:upload:${kind}:${user.id}`,
      LIMITS[kind],
    ))
  ) {
    return { error: "Too many uploads. Try again later." };
  }
  // One signature = one file: a server-chosen name that can't be overwritten,
  // so a reused signature can't upload more (Cloudinary accepts it ~1 hour).
  const params = {
    allowed_formats: ALLOWED_FORMATS,
    overwrite: "false",
    public_id: `${uploadFolder(kind, user.id)}/${randomUUID().replaceAll("-", "")}`,
    timestamp: Math.floor(Date.now() / 1000),
  };
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp: params.timestamp,
    publicId: params.public_id,
    allowedFormats: ALLOWED_FORMATS,
    signature: signParams(params, env.CLOUDINARY_API_SECRET),
    url: imageUrl(env.CLOUDINARY_CLOUD_NAME, params.public_id, "inline"),
  };
}
