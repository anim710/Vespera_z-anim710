"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { type CommentState, commentAction } from "../actions";

type Props = {
  postId: string;
  parentId?: string;
  commentId?: string;
  initialBody?: string;
  submitLabel: string;
  onDone?: () => void;
};

export function CommentForm({
  postId,
  parentId,
  commentId,
  initialBody = "",
  submitLabel,
  onDone,
}: Props) {
  const [body, setBody] = useState(initialBody);
  const [state, formAction, pending] = useActionState<CommentState, FormData>(
    commentAction,
    {},
  );
  // Clear only after a successful save, so a rejected comment isn't lost.
  const [handledAt, setHandledAt] = useState(state.savedAt);
  if (state.savedAt !== handledAt) {
    setHandledAt(state.savedAt);
    if (!commentId) setBody("");
    onDone?.();
  }

  return (
    <form action={formAction} className="grid gap-2">
      <input
        type="hidden"
        name="intent"
        value={commentId ? "edit" : "create"}
      />
      <input type="hidden" name="postId" value={postId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      {commentId && <input type="hidden" name="commentId" value={commentId} />}
      <Textarea
        name="body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={5000}
        required
        aria-label={submitLabel}
        className="min-h-20"
      />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        {onDone && (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
