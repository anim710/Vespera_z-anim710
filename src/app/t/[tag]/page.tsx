import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/features/posts/components/empty-state";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { FollowButton } from "@/features/engagement/components/follow-button";
import { normalizeTag } from "@/features/posts/schemas";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";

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
  const viewer = await getSessionUser();
  const { posts, nextCursor } = await postService.listFeed({
    tag,
    cursor: singleParam(cursor),
    viewerId: viewer?.id,
  });
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-4xl font-semibold">#{tag}</h1>
        <Suspense fallback={null}>
          <FollowButton kind="tag" target={tag} />
        </Suspense>
      </div>
      <PostFeed
        posts={posts}
        signedIn={Boolean(viewer)}
        nextHref={nextCursor ? `/t/${tag}?cursor=${nextCursor}` : null}
        empty={
          <EmptyState
            title={`No posts tagged #${tag} yet`}
            primary={{ href: "/new", label: `Write about #${tag}` }}
            secondary={{ href: "/", label: "Back to all stories" }}
          />
        }
      />
    </>
  );
}

export default function TagPage(props: Props) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <Suspense fallback={<FeedSkeleton />}>
        <TagFeed params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
