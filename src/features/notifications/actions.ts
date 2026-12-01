"use server";

import { refresh } from "next/cache";
import { notificationService } from "@/lib/notifications";
import { requireUser } from "@/lib/session";

export async function markAllReadAction() {
  const user = await requireUser();
  await notificationService.markAllRead(user.id);
  // The unread badge lives in the root layout's header.
  refresh();
}
