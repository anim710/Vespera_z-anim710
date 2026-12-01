"use server";

import { refresh } from "next/cache";
import { adminService } from "@/lib/admin";
import { requireUser } from "@/lib/session";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// Errors (not an admin, banning an admin, …) are only reachable with crafted
// requests: the page never shows those buttons, so throwing to the error page is fine.
export async function setUserStatusAction(formData: FormData) {
  const user = await requireUser();
  await adminService.setStatus(
    user.id,
    field(formData, "userId"),
    field(formData, "status"),
  );
  refresh();
}

export async function setFeaturedAction(formData: FormData) {
  const user = await requireUser();
  await adminService.setFeatured(
    user.id,
    field(formData, "postId"),
    field(formData, "featured") === "true",
  );
  refresh();
}
