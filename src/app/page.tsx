import { Suspense } from "react";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { postService } from "@/lib/posts";

async function LatestFeed({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const { cursor } = await searchParams;
  const { posts, nextCursor } = await postService.listFeed({
    cursor: singleParam(cursor),
  });
  return (
    <PostFeed
      posts={posts}
      nextHref={nextCursor ? `/?cursor=${nextCursor}` : null}
      empty="No posts yet. Be the first to write one!"
    />
  );
}

async function FeaturedPosts() {
  const featured = await postService.listFeatured();
  if (featured.length === 0) return null;
  return (
    <section className="grid gap-4" aria-labelledby="featured-heading">
      <h2 id="featured-heading" className="text-2xl font-semibold">
        Featured
      </h2>
      <PostFeed posts={featured} nextHref={null} empty={null} />
    </section>
  );
}

export default function Home(props: PageProps<"/">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      <Suspense>
        <FeaturedPosts />
      </Suspense>
      <h1 className="text-2xl font-semibold">Latest posts</h1>
      <Suspense fallback={<FeedSkeleton />}>
        <LatestFeed searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
