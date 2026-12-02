import type { Metadata } from "next";
import { Suspense } from "react";
import { FeedSkeleton, PostFeed } from "@/features/posts/components/post-feed";
import { engagementService } from "@/lib/engagement";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Reading list",
  robots: { index: false },
};

async function SavedPosts() {
  const user = await requireUser();
  const posts = await engagementService.listBookmarks(user.id);
  return (
    <PostFeed
      posts={posts}
      nextHref={null}
      empty="Nothing saved yet. Use “Save” on a post to read it later."
    />
  );
}

export default function ReadingListPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Reading list</h1>
      <Suspense fallback={<FeedSkeleton />}>
        <SavedPosts />
      </Suspense>
    </main>
  );
}
