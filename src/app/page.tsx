import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HomeHero } from "@/components/home-hero";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import {
  LeftSidebar,
  RightSidebar,
  SectionChips,
} from "@/features/posts/components/home-sidebars";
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
  const user = await getSessionUser();

  if (tab === "top") {
    // "Top this week" reads the clock; mark it request-time for Next.
    await connection();
    return (
      <PostFeed
        posts={await postService.listTop(user?.id)}
        nextHref={null}
        empty="No posts this week yet."
        signedIn={Boolean(user)}
      />
    );
  }

  let followedBy: string | undefined;
  if (tab === "following") {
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
    viewerId: user?.id,
  });
  const base = tab === "following" ? "/?tab=following&" : "/?";
  return (
    <PostFeed
      posts={posts}
      signedIn={Boolean(user)}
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
    <nav
      aria-label="Feeds"
      className="flex w-fit gap-1 rounded-full border bg-muted/50 p-1"
    >
      {TABS.map((t) => (
        <Link
          key={t.id}
          href={t.id === "latest" ? "/" : `/?tab=${t.id}`}
          aria-current={t.id === active ? "page" : undefined}
          className="rounded-full px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

async function FeaturedPosts() {
  const user = await getSessionUser();
  const featured = await postService.listFeatured(user?.id);
  if (featured.length === 0) return null;
  return (
    <section className="grid gap-4" aria-labelledby="featured-heading">
      <h2
        id="featured-heading"
        className="flex items-center gap-2 text-3xl font-semibold"
      >
        <span aria-hidden className="text-primary">
          ✦
        </span>{" "}
        Featured
      </h2>
      <PostFeed
        posts={featured}
        nextHref={null}
        empty={null}
        signedIn={Boolean(user)}
      />
    </section>
  );
}

/** The welcome banner is for visitors; signed-in readers go straight to the feed. */
async function Hero() {
  return (await getSessionUser()) ? null : <HomeHero />;
}

export default function Home(props: PageProps<"/">) {
  return (
    <>
      <Suspense>
        <Hero />
      </Suspense>
      {/* Phones: one column (sections as chips, discover panels after the feed). */}
      <main className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[12rem_minmax(0,1fr)_18rem]">
        <div className="hidden lg:block">
          <div className="sticky top-24">
            <Suspense>
              <LeftSidebar />
            </Suspense>
          </div>
        </div>
        <div className="grid min-w-0 content-start gap-8">
          <SectionChips />
          <Suspense>
            <FeaturedPosts />
          </Suspense>
          <h1 id="latest" className="scroll-mt-24 text-3xl font-semibold">
            Stories
          </h1>
          <Suspense>
            <Tabs searchParams={props.searchParams} />
          </Suspense>
          <Suspense fallback={<FeedSkeleton />}>
            <Feed searchParams={props.searchParams} />
          </Suspense>
        </div>
        <div>
          <div className="lg:sticky lg:top-24">
            <Suspense>
              <RightSidebar />
            </Suspense>
          </div>
        </div>
      </main>
    </>
  );
}
