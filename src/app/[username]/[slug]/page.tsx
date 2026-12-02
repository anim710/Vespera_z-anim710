import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { cache, Suspense } from "react";
import { ReadingProgress } from "@/components/reading-progress";
import { CommentSection } from "@/features/comments/components/comment-section";
import { AuthorAvatar } from "@/features/posts/components/post-feed";
import { EngagementBar } from "@/features/engagement/components/engagement-bar";
import { ReportButton } from "@/features/reports/components/report-button";
import { formatDate } from "@/lib/format";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";
import { statsService } from "@/lib/stats";
import { siteUrl } from "@/lib/site";

type Props = PageProps<"/[username]/[slug]">;

// One query per request, shared by generateMetadata and the page.
const getPost = cache((username: string, slug: string) =>
  postService.getPublished(username, slug),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username, slug } = await params;
  const post = await getPost(username, slug);
  // Crawlers wait for metadata, so this gives them a real 404 status.
  if (!post) notFound();
  return {
    title: post.title,
    alternates: { canonical: `/${username}/${slug}` },
    description: post.excerpt,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      publishedTime: post.publishedAt?.toISOString(),
      authors: [post.author.name],
      tags: post.tags,
      ...(post.coverUrl && {
        images: [{ url: post.coverUrl, width: 1200, height: 630 }],
      }),
    },
  };
}

/** Signed-in readers can flag a post; authors can't flag their own. */
async function PostReport({
  postId,
  authorUsername,
}: {
  postId: string;
  authorUsername: string;
}) {
  const user = await getSessionUser();
  if (!user || user.username === authorUsername) return null;
  return <ReportButton target="post" targetId={postId} />;
}

async function PostView({ params }: Pick<Props, "params">) {
  const { username, slug } = await params;
  const post = await getPost(username, slug);
  if (!post) notFound();
  // Counted after the response is sent, so it never slows the page.
  after(() => statsService.recordView(post.id));

  const url = `${siteUrl}/${username}/${slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: {
      "@type": "Person",
      name: post.author.name,
      url: `${siteUrl}/${username}`,
    },
    keywords: post.tags.join(", "),
    ...(post.coverUrl && { image: post.coverUrl }),
    mainEntityOfPage: url,
  };

  return (
    <article className="grid gap-8">
      <ReadingProgress />
      <script
        type="application/ld+json"
        // Titles are user-written: escape "<" so "</script>" can't break out.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {post.coverUrl && (
        <Image
          src={post.coverUrl}
          alt=""
          width={1200}
          height={630}
          fetchPriority="high"
          className="aspect-[1200/630] w-full rounded-xl object-cover"
        />
      )}
      <header className="grid gap-5">
        <h1 className="text-4xl leading-[1.1] font-semibold sm:text-5xl">
          {post.title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <AuthorAvatar
            name={post.author.name}
            image={post.author.image}
            size={36}
          />
          <Link
            href={`/${post.author.username}`}
            className="font-medium text-foreground hover:underline"
          >
            {post.author.name}
          </Link>
          {post.publishedAt && (
            <>
              {" · "}
              <time dateTime={post.publishedAt.toISOString()}>
                {formatDate(post.publishedAt, "long")}
              </time>
            </>
          )}
          {" · "}
          {post.readingMinutes} min read
        </p>
        {post.tags.length > 0 && (
          <ul className="flex flex-wrap gap-2 text-sm" aria-label="Tags">
            {post.tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={`/t/${tag}`}
                  className="rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </header>
      <div
        className="post-content"
        // Rendered from Markdown and sanitized (rehype-sanitize) when saved.
        dangerouslySetInnerHTML={{ __html: post.contentHtml }}
      />
      {post.series && post.series.parts.length > 1 && (
        <nav
          aria-label="Series"
          className="grid gap-2 rounded-2xl border bg-card p-4"
        >
          <p className="text-sm font-medium">
            Part {post.series.parts.findIndex((p) => p.current) + 1} of{" "}
            {post.series.parts.length} · {post.series.title}
          </p>
          <ol className="list-decimal pl-5 text-sm">
            {post.series.parts.map((p) => (
              <li key={p.slug}>
                {p.current ? (
                  <span aria-current="page" className="font-medium">
                    {p.title}
                  </span>
                ) : (
                  <Link href={`/${username}/${p.slug}`} className="underline">
                    {p.title}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <Suspense fallback={null}>
        <EngagementBar postId={post.id} />
      </Suspense>
      <Suspense fallback={null}>
        <PostReport postId={post.id} authorUsername={post.author.username} />
      </Suspense>
      <Suspense
        fallback={<p className="text-muted-foreground">Loading comments…</p>}
      >
        <CommentSection postId={post.id} />
      </Suspense>
    </article>
  );
}

export default function PostPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <PostView params={props.params} />
      </Suspense>
    </main>
  );
}
