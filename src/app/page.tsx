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
  TopicPicker,
} from "@/features/posts/components/home-sidebars";
import { EmptyState } from "@/features/posts/components/empty-state";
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
        empty={
          <EmptyState
            title="Nothing trending yet"
            primary={{ href: "/", label: "See the latest" }}
            secondary={{ href: "/new", label: "Write a post" }}
          >
            Top posts are ranked by reactions from the last 7 days. React to
            posts you enjoy to help them rise.
          </EmptyState>
        }
        signedIn={Boolean(user)}
      />
    );
  }

  let followedBy: string | undefined;
  if (tab === "following") {
    if (!user) {
      return (
        <EmptyState
          title="Your personal feed"
          primary={{ href: "/sign-in", label: "Sign in" }}
          secondary={{ href: "/sign-up", label: "Create an account" }}
        >
          Sign in to see posts from the people and topics you follow.
        </EmptyState>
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
        tab === "following" ? (
          <EmptyState
            title="Follow topics and writers"
            primary={{ href: "/?tab=top", label: "See what's popular" }}
            secondary={{ href: "/search", label: "Search" }}
          >
            Pick topics above, or follow writers from the sidebar, and their new
            posts will show up here.
          </EmptyState>
        ) : (
          <EmptyState
            title="No stories yet"
            primary={{ href: "/new", label: "Write the first post" }}
            secondary={{ href: "/s/podcast", label: "Share a podcast" }}
          >
            Vespara is just getting started. Share an article, a video, a
            podcast or today&apos;s news.
          </EmptyState>
        )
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
            <TopicPicker />
          </Suspense>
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
