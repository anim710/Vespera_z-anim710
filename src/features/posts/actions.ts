"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { postService } from "@/lib/posts";
import { requireUser } from "@/lib/session";
import { PostError } from "./service";

export type EditorState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  notice?: string;
};

const HOUR_MS = 3_600_000;
// Generous for real writers, tight enough to stop scripted spam.
const SAVE_LIMIT = { max: 30, windowMs: HOUR_MS };
const PUBLISH_LIMIT = { max: 10, windowMs: HOUR_MS };
const PREVIEW_LIMIT = { max: 120, windowMs: 10 * 60_000 };
const TOO_MANY = "You're doing that too often. Please try again later.";

const INTENTS = ["save", "publish", "unpublish", "delete"] as const;
type Intent = (typeof INTENTS)[number];

function isIntent(value: string): value is Intent {
  return (INTENTS as readonly string[]).includes(value);
}

function readForm(formData: FormData) {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const intent = field("intent");
  return {
    intent: isIntent(intent) ? intent : "save",
    postId: field("postId"),
    publishAtRaw: field("publishAt"),
    input: {
      title: field("title"),
      contentMd: field("contentMd"),
      tags: field("tags").split(","),
      series: field("series"),
      coverImageId: field("coverImageId"),
      // Missing (e.g. an older open editor): leave the section unchanged.
      section: field("section") || undefined,
    },
  };
}

// Server Actions are public endpoints: every one re-checks the session, and the
// service checks ownership, whatever the UI showed.
export async function submitPost(
  _prev: EditorState,
  formData: FormData,
): Promise<EditorState> {
  const user = await requireUser();
  const { intent, postId, publishAtRaw, input } = readForm(formData);
  let destination: string;

  if (intent !== "delete") {
    const db = getDb();
    const allowed =
      (await consumeRateLimit(db, `app:post-save:${user.id}`, SAVE_LIMIT)) &&
      (intent !== "publish" ||
        (await consumeRateLimit(
          db,
          `app:post-publish:${user.id}`,
          PUBLISH_LIMIT,
        )));
    if (!allowed) return { error: TOO_MANY };
  }

  try {
    if (intent === "delete") {
      await postService.remove(user.id, postId);
      destination = "/dashboard";
    } else {
      // Publishing/unpublishing saves the latest edits first.
      const saved = postId
        ? await postService.update(user.id, postId, input)
        : await postService.createDraft(user.id, input);
      if (intent === "publish") {
        const publishAt = publishAtRaw ? new Date(publishAtRaw) : null;
        if (publishAt && Number.isNaN(publishAt.getTime())) {
          return { fieldErrors: { publishAt: ["Pick a valid date and time"] } };
        }
        await postService.publish(user.id, saved.id, publishAt ?? undefined);
        // A scheduled post isn't public yet, so its page would 404: go to the dashboard.
        destination = publishAt
          ? "/dashboard"
          : `/${user.username}/${saved.slug}`;
      } else if (intent === "unpublish") {
        await postService.unpublish(user.id, saved.id);
        // Re-render the edit page so its buttons reflect the new status.
        destination = `/posts/${saved.id}/edit`;
      } else if (postId) {
        return { notice: "Changes saved." };
      } else {
        destination = `/posts/${saved.id}/edit`;
      }
    }
  } catch (error) {
    if (error instanceof PostError) {
      return { error: error.message, fieldErrors: error.fieldErrors };
    }
    throw error;
  }
  // redirect() throws, so it must run outside the try/catch above.
  redirect(destination);
}

const PREVIEW_MAX_CHARS = 100_000;

/** Same sanitizing pipeline as saving, so the preview matches the real page. */
export async function previewMarkdown(markdown: string): Promise<string> {
  const user = await requireUser();
  if (typeof markdown !== "string" || markdown.length > PREVIEW_MAX_CHARS) {
    return "";
  }
  if (
    !(await consumeRateLimit(getDb(), `app:preview:${user.id}`, PREVIEW_LIMIT))
  ) {
    return `<p>${TOO_MANY}</p>`;
  }
  return postService.preview(markdown);
}

export async function restoreRevisionAction(formData: FormData) {
  const user = await requireUser();
  const postId = String(formData.get("postId") ?? "");
  // A restore is a save: it shares the save budget.
  if (
    !(await consumeRateLimit(getDb(), `app:post-save:${user.id}`, SAVE_LIMIT))
  ) {
    redirect(`/posts/${encodeURIComponent(postId)}/edit`);
  }
  // Errors here (not your post, unknown revision) only come from crafted requests.
  await postService.restoreRevision(
    user.id,
    postId,
    String(formData.get("revisionId") ?? ""),
  );
  // Reload the edit page so the editor shows the restored text.
  redirect(`/posts/${postId}/edit`);
}
