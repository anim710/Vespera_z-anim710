import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { FollowButton } from "@/features/engagement/components/follow-button";
import { normalizeTag } from "@/features/posts/schemas";
import { postService } from "@/lib/posts";

type Props = PageProps<"/t/[tag]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tag = normalizeTag((await params).tag);
  return {
    title: `#${tag}`,
    alternates: { canonical: `/t/${tag}` },
    description: `Posts tagged #${tag} on Vespara`,
  };
}

async function TagFeed({ params, searchParams }: Props) {
  const tag = normalizeTag((await params).tag);
  if (!tag) notFound();
  const { cursor } = await searchParams;
  const { posts, nextCursor } = await postService.listFeed({
    tag,
    cursor: singleParam(cursor),
  });
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">#{tag}</h1>
        <Suspense fallback={null}>
          <FollowButton kind="tag" target={tag} />
        </Suspense>
      </div>
      <PostFeed
        posts={posts}
        nextHref={nextCursor ? `/t/${tag}?cursor=${nextCursor}` : null}
        empty={`No posts tagged #${tag} yet.`}
      />
    </>
  );
}

export default function TagPage(props: Props) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      <Suspense fallback={<FeedSkeleton />}>
        <TagFeed params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
