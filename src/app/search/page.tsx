import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { postService } from "@/lib/posts";

// Result pages are thin, duplicate content for search engines.
export const metadata: Metadata = {
  title: "Search",
  robots: { index: false },
};

async function Results({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const query = singleParam((await searchParams).q)?.trim() ?? "";
  if (!query) {
    return (
      <p className="text-muted-foreground">Search posts, tags and people.</p>
    );
  }
  const { posts, tags, people } = await postService.search(query);

  return (
    <div className="grid gap-8">
      {people.length > 0 && (
        <section className="grid gap-2" aria-labelledby="people-heading">
          <h2 id="people-heading" className="font-semibold">
            People
          </h2>
          <ul className="flex flex-wrap gap-3">
            {people.map((person) => (
              <li key={person.username}>
                <Link href={`/${person.username}`} className="hover:underline">
                  {person.name}{" "}
                  <span className="text-muted-foreground">
                    @{person.username}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tags.length > 0 && (
        <section className="grid gap-2" aria-labelledby="tags-heading">
          <h2 id="tags-heading" className="font-semibold">
            Tags
          </h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {tags.map((tag) => (
              <li key={tag}>
                <Link
                  href={`/t/${tag}`}
                  className="rounded-md bg-muted px-2 py-0.5 hover:underline"
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="grid gap-2" aria-labelledby="posts-heading">
        <h2 id="posts-heading" className="font-semibold">
          Posts
        </h2>
        <PostFeed
          posts={posts}
          nextHref={null}
          empty={`No posts match “${query}”.`}
        />
      </section>
    </div>
  );
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Search</h1>
      <Suspense fallback={<FeedSkeleton />}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
