"use server";

import { redirect } from "next/navigation";
import { postService } from "@/lib/posts";
import { requireUser } from "@/lib/session";
import { renderMarkdown } from "./markdown";
import { PostError } from "./service";

export type EditorState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  notice?: string;
};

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
    input: {
      title: field("title"),
      contentMd: field("contentMd"),
      tags: field("tags").split(","),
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
  const { intent, postId, input } = readForm(formData);
  let destination: string;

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
        await postService.publish(user.id, saved.id);
        destination = `/${user.username}/${saved.slug}`;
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
  await requireUser();
  if (typeof markdown !== "string" || markdown.length > PREVIEW_MAX_CHARS) {
    return "";
  }
  return (await renderMarkdown(markdown)).html;
}
