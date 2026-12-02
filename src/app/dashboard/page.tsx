import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import { postService } from "@/lib/posts";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your posts" };

async function PostList() {
  const user = await requireUser();
  const posts = await postService.listMine(user.id);
  const now = new Date();

  if (posts.length === 0) {
    return (
      <p className="text-muted-foreground">
        No posts yet.{" "}
        <Link href="/new" className="underline">
          Write your first one
        </Link>
        .
      </p>
    );
  }

  return (
    <ul className="divide-y rounded-lg border">
      {posts.map((post) => (
        <li key={post.id} className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{post.title}</p>
            <p className="text-sm text-muted-foreground">
              {post.status !== "published" || !post.publishedAt
                ? `Draft · edited ${formatDate(post.updatedAt)}`
                : post.publishedAt > now
                  ? `Scheduled for ${formatDateTime(post.publishedAt)}`
                  : `Published ${formatDate(post.publishedAt)}`}
            </p>
          </div>
          {post.status === "published" &&
            post.publishedAt &&
            post.publishedAt <= now && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/${user.username}/${post.slug}`}>View</Link>
              </Button>
            )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/posts/${post.id}/edit`}>Edit</Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-semibold">Your posts</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/stats">Stats</Link>
          </Button>
          <Button asChild>
            <Link href="/new">Write a post</Link>
          </Button>
        </div>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <PostList />
      </Suspense>
    </main>
  );
}
