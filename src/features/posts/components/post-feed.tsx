import Link from "next/link";
import { formatDate } from "@/lib/format";

export type FeedPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  readingMinutes: number;
  publishedAt: Date | null;
  author: { username: string; name: string };
  tags: string[];
};

/** Query params can repeat (?a=1&a=2); a feed only ever wants one value. */
export function singleParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export function FeedSkeleton() {
  return <p className="text-muted-foreground">Loading posts…</p>;
}

function PostCard({ post }: { post: FeedPost }) {
  const href = `/${post.author.username}/${post.slug}`;
  return (
    <article className="grid gap-2 rounded-lg border p-5">
      <p className="text-sm text-muted-foreground">
        <Link href={`/${post.author.username}`} className="hover:underline">
          {post.author.name}
        </Link>
        {post.publishedAt && (
          <>
            {" · "}
            <time dateTime={post.publishedAt.toISOString()}>
              {formatDate(post.publishedAt)}
            </time>
          </>
        )}
      </p>
      <h2 className="text-xl font-semibold tracking-tight">
        <Link href={href} className="hover:underline">
          {post.title}
        </Link>
      </h2>
      {post.excerpt && <p className="text-muted-foreground">{post.excerpt}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {post.tags.map((tag) => (
          <Link
            key={tag}
            href={`/t/${tag}`}
            className="rounded-md bg-muted px-2 py-0.5 hover:underline"
          >
            #{tag}
          </Link>
        ))}
        <span className="ml-auto text-muted-foreground">
          {post.readingMinutes} min read
        </span>
      </div>
    </article>
  );
}

export function PostFeed({
  posts,
  nextHref,
  empty,
}: {
  posts: FeedPost[];
  nextHref: string | null;
  empty: React.ReactNode;
}) {
  if (posts.length === 0) {
    return <p className="text-muted-foreground">{empty}</p>;
  }
  return (
    <div className="grid gap-4">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      {nextHref && (
        <Link href={nextHref} className="justify-self-center text-sm underline">
          Older posts →
        </Link>
      )}
    </div>
  );
}
