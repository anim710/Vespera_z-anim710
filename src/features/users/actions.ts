"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { avatarFolder, signParams } from "@/lib/cloudinary";
import { getDb } from "@/lib/db";
import { parseEnv } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { userService } from "@/lib/users";
import { UserError } from "./service";

export type SettingsState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  notice?: string;
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function toState(error: unknown): SettingsState {
  if (error instanceof UserError) {
    return { error: error.message, fieldErrors: error.fieldErrors };
  }
  throw error;
}

export async function saveProfile(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  try {
    await userService.updateProfile(user.id, {
      name: field(formData, "name"),
      bio: field(formData, "bio"),
      website: field(formData, "website"),
    });
  } catch (error) {
    return toState(error);
  }
  return { notice: "Profile saved." };
}

export async function deleteAccount(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const user = await requireUser();
  try {
    // Deleting the user cascades to its sessions, so the cookie stops working too.
    await userService.deleteAccount(user.id, field(formData, "confirm"));
  } catch (error) {
    return toState(error);
  }
  // The header lives in the root layout; without this it keeps showing the old user.
  refresh();
  redirect("/");
}

const AVATAR_LIMIT = { max: 10, windowMs: 3_600_000 };
const ALLOWED_FORMATS = "jpg,png,webp,gif";

export type AvatarSignature =
  | { error: string }
  | {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      publicId: string;
      allowedFormats: string;
      signature: string;
    };

/** Signs one upload into the user's own folder; the secret never leaves the server. */
export async function getAvatarSignature(): Promise<AvatarSignature> {
  const user = await requireUser();
  const env = parseEnv(process.env);
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    return { error: "Image uploads aren't set up yet." };
  }
  if (
    !(await consumeRateLimit(getDb(), `app:avatar:${user.id}`, AVATAR_LIMIT))
  ) {
    return { error: "Too many uploads. Try again later." };
  }
  // One signature = one file: a server-chosen name that can't be overwritten,
  // so a reused signature can't upload more (Cloudinary accepts it ~1 hour).
  const params = {
    allowed_formats: ALLOWED_FORMATS,
    overwrite: "false",
    public_id: `${avatarFolder(user.id)}/${randomUUID().replaceAll("-", "")}`,
    timestamp: Math.floor(Date.now() / 1000),
  };
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp: params.timestamp,
    publicId: params.public_id,
    allowedFormats: ALLOWED_FORMATS,
    signature: signParams(params, env.CLOUDINARY_API_SECRET),
  };
}

export async function saveAvatar(publicId: string): Promise<SettingsState> {
  const user = await requireUser();
  const cloudName = parseEnv(process.env).CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return { error: "Image uploads aren't set up yet." };
  try {
    await userService.setAvatar(user.id, publicId, cloudName);
  } catch (error) {
    return toState(error);
  }
  refresh();
  return { notice: "Avatar updated." };
}
