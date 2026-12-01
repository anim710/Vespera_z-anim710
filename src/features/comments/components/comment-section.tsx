import Link from "next/link";
import { commentService } from "@/lib/comments";
import { getSessionUser } from "@/lib/session";
import type { CommentNode } from "../tree";
import { CommentForm } from "./comment-form";
import { CommentThread } from "./comment-thread";

function countLive(nodes: CommentNode[]): number {
  return nodes.reduce(
    (sum, node) => sum + (node.deleted ? 0 : 1) + countLive(node.replies),
    0,
  );
}

export async function CommentSection({ postId }: { postId: string }) {
  const [nodes, user] = await Promise.all([
    commentService.listForPost(postId),
    getSessionUser(),
  ]);
  const viewer = user
    ? {
        // NOT NULL in the database; Better Auth just types extra fields as optional.
        username: user.username ?? "",
        canModerate: user.role === "moderator" || user.role === "admin",
      }
    : null;

  return (
    <section
      aria-labelledby="comments-heading"
      className="grid gap-4 border-t pt-8"
    >
      <h2 id="comments-heading" className="text-xl font-semibold">
        Comments ({countLive(nodes)})
      </h2>
      {viewer ? (
        <CommentForm postId={postId} submitLabel="Post comment" />
      ) : (
        <p className="text-sm text-muted-foreground">
          <Link href="/sign-in" className="underline">
            Sign in
          </Link>{" "}
          to join the discussion.
        </p>
      )}
      <CommentThread nodes={nodes} postId={postId} viewer={viewer} />
    </section>
  );
}
