import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/reveal";
import { formatDate } from "@/lib/format";

export type FeedPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  readingMinutes: number;
  publishedAt: Date | null;
  // Optional: search and reading-list rows don't carry images.
  coverUrl?: string | null;
  author: { username: string; name: string; image?: string | null };
  tags: string[];
};

/** Query params can repeat (?a=1&a=2); a feed only ever wants one value. */
export function singleParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

export function FeedSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading posts">
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-3 rounded-2xl border p-5">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="h-6 w-3/4 animate-pulse rounded bg-muted" />
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function AuthorAvatar({
  name,
  image,
  size = 24,
}: {
  name: string;
  image?: string | null;
  size?: number;
}) {
  return image ? (
    <Image
      src={image}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function PostCard({ post }: { post: FeedPost }) {
  const href = `/${post.author.username}/${post.slug}`;
  return (
    <article className="group relative flex gap-5 rounded-2xl border bg-card p-5 transition duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5">
      <div className="grid min-w-0 flex-1 content-start gap-2">
        <p className="relative z-10 flex items-center gap-2 text-sm text-muted-foreground">
          <AuthorAvatar name={post.author.name} image={post.author.image} />
          <Link
            href={`/${post.author.username}`}
            className="font-medium text-foreground hover:underline"
          >
            {post.author.name}
          </Link>
          {post.publishedAt && (
            <>
              <span aria-hidden>·</span>
              <time dateTime={post.publishedAt.toISOString()}>
                {formatDate(post.publishedAt)}
              </time>
            </>
          )}
        </p>
        <h2 className="font-heading text-2xl leading-tight font-semibold">
          {/* Stretched link: the whole card opens the post. */}
          <Link
            href={href}
            className="transition-colors after:absolute after:inset-0 after:rounded-2xl group-hover:text-primary"
          >
            {post.title}
          </Link>
        </h2>
        {post.excerpt && (
          <p className="line-clamp-2 text-muted-foreground">{post.excerpt}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {post.tags.map((tag) => (
            <Link
              key={tag}
              href={`/t/${tag}`}
              className="relative z-10 rounded-full bg-muted px-2.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              #{tag}
            </Link>
          ))}
          <span className="ml-auto text-muted-foreground">
            {post.readingMinutes} min read
          </span>
        </div>
      </div>
      {post.coverUrl && (
        <div className="hidden w-40 shrink-0 overflow-hidden rounded-xl sm:block">
          <Image
            src={post.coverUrl}
            alt=""
            width={320}
            height={168}
            className="aspect-[1200/630] h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
      )}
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
      {posts.map((post, i) => (
        // Stagger only the first screenful; later cards appear as you scroll.
        <Reveal key={post.id} delay={Math.min(i, 5) * 0.05}>
          <PostCard post={post} />
        </Reveal>
      ))}
      {nextHref && (
        <Link
          href={nextHref}
          className="justify-self-center rounded-full border px-4 py-2 text-sm transition-colors hover:bg-muted"
        >
          Older posts →
        </Link>
      )}
    </div>
  );
}
