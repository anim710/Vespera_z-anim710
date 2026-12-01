import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import {
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { FollowButton } from "@/features/engagement/components/follow-button";
import { formatDate } from "@/lib/format";
import { postService } from "@/lib/posts";

type Props = PageProps<"/[username]">;

// One lookup per request, shared by generateMetadata and the page.
const getAuthor = cache((username: string) => postService.getAuthor(username));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const author = await getAuthor((await params).username);
  if (!author) notFound();
  return {
    title: `${author.name} (@${author.username})`,
    description: `Posts by ${author.name} on Vespara`,
  };
}

async function AuthorPage({ params, searchParams }: Props) {
  const { username } = await params;
  const author = await getAuthor(username);
  if (!author) notFound();
  const { cursor } = await searchParams;
  const { posts, nextCursor } = await postService.listFeed({
    username,
    cursor: singleParam(cursor),
  });
  return (
    <>
      <header className="grid gap-1">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {author.image && (
              <Image
                src={author.image}
                alt=""
                width={48}
                height={48}
                className="rounded-full"
              />
            )}
            <h1 className="text-2xl font-semibold">{author.name}</h1>
          </div>
          <Suspense fallback={null}>
            <FollowButton kind="user" target={author.username} />
          </Suspense>
        </div>
        <p className="text-sm text-muted-foreground">
          @{author.username} · Joined {formatDate(author.createdAt)}
        </p>
        {author.bio && <p className="mt-2">{author.bio}</p>}
        {author.website && (
          <a
            href={author.website}
            rel="nofollow ugc noopener"
            className="text-sm underline"
          >
            {author.website.replace(/^https?:\/\//, "")}
          </a>
        )}
      </header>
      <PostFeed
        posts={posts}
        nextHref={nextCursor ? `/${username}?cursor=${nextCursor}` : null}
        empty={`${author.name} hasn't published anything yet.`}
      />
    </>
  );
}

export default function ProfilePage(props: Props) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      <Suspense fallback={<FeedSkeleton />}>
        <AuthorPage params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
