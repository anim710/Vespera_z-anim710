import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewsHeadlines } from "@/features/news/components/news-headlines";
import { EmptyState } from "@/features/posts/components/empty-state";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import {
  isPostSection,
  POST_SECTIONS,
  type PostSection,
  SECTION_INFO,
} from "@/features/posts/sections";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";

type Props = PageProps<"/s/[section]">;

// Prerenders the known sections; anything else reaches notFound() below.
export function generateStaticParams() {
  return POST_SECTIONS.map((section) => ({ section }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  if (!isPostSection(section)) return {};
  const info = SECTION_INFO[section];
  return {
    title: info.title,
    alternates: { canonical: `/s/${section}` },
    description: info.blurb,
  };
}

async function SectionFeed({
  section,
  searchParams,
}: { section: PostSection } & Pick<Props, "searchParams">) {
  const { cursor } = await searchParams;
  const viewer = await getSessionUser();
  const { posts, nextCursor } = await postService.listFeed({
    section,
    cursor: singleParam(cursor),
    viewerId: viewer?.id,
  });
  return (
    <PostFeed
      posts={posts}
      signedIn={Boolean(viewer)}
      nextHref={nextCursor ? `/s/${section}?cursor=${nextCursor}` : null}
      empty={
        <EmptyState
          title={`Nothing in ${SECTION_INFO[section].title} yet`}
          primary={{
            href: `/new?section=${section}`,
            label: `Post in ${SECTION_INFO[section].title}`,
          }}
          secondary={{ href: "/", label: "Back to all stories" }}
        >
          Be the first to share something here.
        </EmptyState>
      }
    />
  );
}

export default async function SectionPage({ params, searchParams }: Props) {
  // Unknown sections render the not-found page (status 200 + noindex: the
  // shell streams first under Cache Components).
  const { section } = await params;
  if (!isPostSection(section)) notFound();
  const info = SECTION_INFO[section];
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <header className="grid gap-2">
        <h1 className="text-4xl font-semibold">{info.title}</h1>
        <p className="text-muted-foreground">{info.blurb}</p>
      </header>
      {section === "daily-news" && (
        <Suspense>
          <NewsHeadlines
            limit={12}
            className="grid gap-3 rounded-2xl border bg-card p-4"
          />
        </Suspense>
      )}
      <Suspense fallback={<FeedSkeleton />}>
        <SectionFeed section={section} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
