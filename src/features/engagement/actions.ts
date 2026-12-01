"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { engagementService } from "@/lib/engagement";
import { consumeRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";

const TOGGLE_LIMIT = { max: 60, windowMs: 60_000 };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// Errors (unknown post or type) only come from crafted requests; the page
// never offers them, so letting them reach the error page is fine.
export async function engagementAction(formData: FormData) {
  const user = await requireUser();
  if (
    !(await consumeRateLimit(getDb(), `app:engage:${user.id}`, TOGGLE_LIMIT))
  ) {
    return; // Silently ignore bursts; the button simply doesn't change.
  }
  const postId = field(formData, "postId");
  const intent = field(formData, "intent");
  if (intent === "follow-user") {
    await engagementService.toggleFollowUser(
      user.id,
      field(formData, "target"),
    );
  } else if (intent === "follow-tag") {
    await engagementService.toggleFollowTag(user.id, field(formData, "target"));
  } else if (intent === "bookmark") {
    await engagementService.toggleBookmark(user.id, postId);
  } else {
    await engagementService.toggleReaction(
      user.id,
      postId,
      field(formData, "type"),
    );
  }
  refresh();
}
