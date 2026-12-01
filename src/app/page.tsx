import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";

const TABS = [
  { id: "latest", label: "Latest" },
  { id: "following", label: "Following" },
  { id: "top", label: "Top this week" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function parseTab(value: string | undefined): Tab {
  return TABS.some((t) => t.id === value) ? (value as Tab) : "latest";
}

async function Feed({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const params = await searchParams;
  const tab = parseTab(singleParam(params.tab));
  const cursor = singleParam(params.cursor);

  if (tab === "top") {
    // "Top this week" reads the clock; mark it request-time for Next.
    await connection();
    return (
      <PostFeed
        posts={await postService.listTop()}
        nextHref={null}
        empty="No posts this week yet."
      />
    );
  }

  let followedBy: string | undefined;
  if (tab === "following") {
    const user = await getSessionUser();
    if (!user) {
      return (
        <p className="text-muted-foreground">
          <Link href="/sign-in" className="underline">
            Sign in
          </Link>{" "}
          to see posts from people and tags you follow.
        </p>
      );
    }
    followedBy = user.id;
  }

  const { posts, nextCursor } = await postService.listFeed({
    cursor,
    followedBy,
  });
  const base = tab === "following" ? "/?tab=following&" : "/?";
  return (
    <PostFeed
      posts={posts}
      nextHref={nextCursor ? `${base}cursor=${nextCursor}` : null}
      empty={
        tab === "following"
          ? "Nothing here yet. Follow people or tags to fill this feed."
          : "No posts yet. Be the first to write one!"
      }
    />
  );
}

async function Tabs({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const active = parseTab(singleParam((await searchParams).tab));
  return (
    <nav aria-label="Feeds" className="flex gap-4 border-b">
      {TABS.map((t) => (
        <Link
          key={t.id}
          href={t.id === "latest" ? "/" : `/?tab=${t.id}`}
          aria-current={t.id === active ? "page" : undefined}
          className="-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
        >
          {t.label}
        </Link>
      ))}
    </nav>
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
      <h1 className="text-2xl font-semibold">Posts</h1>
      <Suspense>
        <Tabs searchParams={props.searchParams} />
      </Suspense>
      <Suspense fallback={<FeedSkeleton />}>
        <Feed searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
