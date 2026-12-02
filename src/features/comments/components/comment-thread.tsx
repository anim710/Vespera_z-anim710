"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ReportButton } from "@/features/reports/components/report-button";
import { formatDate } from "@/lib/format";
import { type CommentState, commentAction } from "../actions";
import type { CommentNode } from "../tree";
import { CommentForm } from "./comment-form";

export type Viewer = { username: string; canModerate: boolean } | null;

const MAX_INDENT_DEPTH = 4;

function DeleteButton({ commentId }: { commentId: string }) {
  const [state, formAction, pending] = useActionState<CommentState, FormData>(
    commentAction,
    {},
  );
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm("Delete this comment?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="intent" value="delete" />
      <input type="hidden" name="commentId" value={commentId} />
      <button type="submit" disabled={pending} className="hover:underline">
        Delete
      </button>
      {state.error && <span role="alert"> {state.error}</span>}
    </form>
  );
}

function CommentItem({
  node,
  postId,
  viewer,
  depth,
}: {
  node: CommentNode;
  postId: string;
  viewer: Viewer;
  depth: number;
}) {
  const [mode, setMode] = useState<"view" | "reply" | "edit">("view");
  const isAuthor = viewer !== null && node.author?.username === viewer.username;

  return (
    <li className="grid gap-2">
      {node.deleted ? (
        <p className="text-sm italic text-muted-foreground">[deleted]</p>
      ) : (
        <div className="grid gap-1 rounded-2xl border bg-card p-3">
          <p className="text-sm text-muted-foreground">
            <Link
              href={`/${node.author?.username}`}
              className="font-medium hover:underline"
            >
              {node.author?.name}
            </Link>{" "}
            ·{" "}
            <time dateTime={node.createdAt.toISOString()}>
              {formatDate(node.createdAt)}
            </time>
          </p>
          {mode === "edit" ? (
            <CommentForm
              postId={postId}
              commentId={node.id}
              initialBody={node.body}
              submitLabel="Save"
              onDone={() => setMode("view")}
            />
          ) : (
            // Plain text: React escapes it; line breaks are kept by CSS.
            <p className="whitespace-pre-wrap break-words">{node.body}</p>
          )}
          {viewer && mode === "view" && (
            <div className="flex gap-3 text-sm text-muted-foreground">
              <button
                type="button"
                className="hover:underline"
                onClick={() => setMode("reply")}
              >
                Reply
              </button>
              {isAuthor && (
                <button
                  type="button"
                  className="hover:underline"
                  onClick={() => setMode("edit")}
                >
                  Edit
                </button>
              )}
              {(isAuthor || viewer.canModerate) && (
                <DeleteButton commentId={node.id} />
              )}
              {!isAuthor && (
                <ReportButton target="comment" targetId={node.id} />
              )}
            </div>
          )}
        </div>
      )}
      {mode === "reply" && (
        <CommentForm
          postId={postId}
          parentId={node.id}
          submitLabel="Reply"
          onDone={() => setMode("view")}
        />
      )}
      {node.replies.length > 0 && (
        <ul
          className={
            depth < MAX_INDENT_DEPTH ? "grid gap-3 border-l pl-4" : "grid gap-3"
          }
        >
          {node.replies.map((reply) => (
            <CommentItem
              key={reply.id}
              node={reply}
              postId={postId}
              viewer={viewer}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CommentThread({
  nodes,
  postId,
  viewer,
}: {
  nodes: CommentNode[];
  postId: string;
  viewer: Viewer;
}) {
  if (nodes.length === 0) {
    return <p className="text-sm text-muted-foreground">No comments yet.</p>;
  }
  return (
    <ul className="grid gap-4">
      {nodes.map((node) => (
        <CommentItem
          key={node.id}
          node={node}
          postId={postId}
          viewer={viewer}
          depth={0}
        />
      ))}
    </ul>
  );
}
