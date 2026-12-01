"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { parseEnv } from "@/lib/env";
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
