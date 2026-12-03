import Link from "next/link";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { engagementAction } from "@/features/engagement/actions";
import { FollowButton } from "@/features/engagement/components/follow-button";
import { NewsHeadlines } from "@/features/news/components/news-headlines";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";
import { POST_SECTIONS, SECTION_INFO } from "../sections";
import { AuthorAvatar } from "./post-feed";

// Both sidebars render in one request: load their data once.
const loadSidebars = cache(async () => {
  // "This week" / "last 30 days" read the clock: render at request time.
  await connection();
  const user = await getSessionUser();
  return { user, data: await postService.discover(user?.id) };
});

const panel = "grid gap-3 rounded-2xl border bg-card p-4";
const navLink =
  "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

/** Sections as a scrollable chip row, for screens too narrow for the sidebar. */
export function SectionChips() {
  return (
    <nav
      aria-label="Sections"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden"
    >
      {POST_SECTIONS.map((id) => (
        <Link
          key={id}
          href={`/s/${id}`}
          className="shrink-0 rounded-full border px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          {SECTION_INFO[id].title}
        </Link>
      ))}
    </nav>
  );
}

const PICKER_UNTIL = 3; // Hide the picker once someone follows this many topics.

/** For signed-in readers who follow few topics: one-click follow chips. */
export async function TopicPicker() {
  const { user, data } = await loadSidebars();
  const followed = new Set(data.followedTags);
  if (!user || followed.size >= PICKER_UNTIL || data.popularTags.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="topics-heading"
      className="grid gap-3 rounded-2xl border bg-gradient-to-br from-primary/5 to-transparent p-5"
    >
      <div>
        <h2 id="topics-heading" className="font-semibold">
          Pick topics you like
        </h2>
        <p className="text-sm text-muted-foreground">
          Follow a few to fill your Following feed.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {data.popularTags.map(({ name }) => (
          <form key={name} action={engagementAction}>
            <input type="hidden" name="intent" value="follow-tag" />
            <input type="hidden" name="target" value={name} />
            <button
              type="submit"
              aria-pressed={followed.has(name)}
              className="rounded-full border px-3 py-1 text-sm transition-colors hover:border-primary/50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {followed.has(name) ? "✓ " : "+ "}#{name}
            </button>
          </form>
        ))}
      </div>
    </section>
  );
}

export async function LeftSidebar() {
  const { user, data } = await loadSidebars();
  return (
    <nav aria-label="Browse" className="grid content-start gap-6">
      <div className="grid gap-0.5">
        <Link href="/" className={navLink}>
          <span aria-hidden>🏠</span> Home
        </Link>
        {user && (
          <Link href="/reading-list" className={navLink}>
            <span aria-hidden>🔖</span> Reading list
          </Link>
        )}
        <Link href="/search" className={navLink}>
          <span aria-hidden>🔍</span> Search
        </Link>
      </div>
      <div className="grid gap-0.5">
        <h2 className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Sections
        </h2>
        {POST_SECTIONS.map((id) => (
          <Link key={id} href={`/s/${id}`} className={navLink}>
            {SECTION_INFO[id].title}
          </Link>
        ))}
      </div>
      {data.followedTags.length > 0 && (
        <div className="grid gap-0.5">
          <h2 className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Your tags
          </h2>
          {data.followedTags.map((tag) => (
            <Link key={tag} href={`/t/${tag}`} className={navLink}>
              #{tag}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}

export async function RightSidebar() {
  const { user, data } = await loadSidebars();
  const { trending, popularTags, suggestedAuthors } = data;
  return (
    <aside aria-label="Discover" className="grid content-start gap-4">
      <section className={panel} aria-labelledby="trending-heading">
        <h2 id="trending-heading" className="font-semibold">
          Trending this week
        </h2>
        {trending.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing yet. Reactions decide what trends.
          </p>
        ) : (
          <ol className="grid gap-3">
            {trending.map((post, i) => (
              <li key={post.id} className="flex gap-3">
                <span
                  aria-hidden
                  className="font-heading text-xl font-semibold text-muted-foreground/60"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <Link
                    href={`/${post.author.username}/${post.slug}`}
                    className="line-clamp-2 text-sm font-medium hover:text-primary"
                  >
                    {post.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {post.author.name}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <Suspense>
        <NewsHeadlines limit={6} className={panel} />
      </Suspense>

      {popularTags.length > 0 && (
        <section className={panel} aria-labelledby="tags-heading">
          <h2 id="tags-heading" className="font-semibold">
            Popular tags
          </h2>
          <div className="flex flex-wrap gap-2">
            {popularTags.map((tag) => (
              <Link
                key={tag.name}
                href={`/t/${tag.name}`}
                className="rounded-full bg-muted px-2.5 py-0.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {suggestedAuthors.length > 0 && (
        <section className={panel} aria-labelledby="writers-heading">
          <h2 id="writers-heading" className="font-semibold">
            Writers to follow
          </h2>
          <ul className="grid gap-3">
            {suggestedAuthors.map((author) => (
              <li key={author.username} className="flex items-center gap-3">
                <AuthorAvatar
                  name={author.name}
                  image={author.image}
                  size={32}
                />
                <Link
                  href={`/${author.username}`}
                  className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                >
                  {author.name}
                </Link>
                {user && <FollowButton kind="user" target={author.username} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
