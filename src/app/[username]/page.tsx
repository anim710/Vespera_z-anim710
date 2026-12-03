import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import {
  AuthorAvatar,
  FeedSkeleton,
  PostFeed,
  singleParam,
} from "@/features/posts/components/post-feed";
import { FollowButton } from "@/features/engagement/components/follow-button";
import { formatDate } from "@/lib/format";
import { postService } from "@/lib/posts";
import { getSessionUser } from "@/lib/session";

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
  const viewer = await getSessionUser();
  const { posts, nextCursor } = await postService.listFeed({
    username,
    cursor: singleParam(cursor),
    viewerId: viewer?.id,
  });
  return (
    <>
      <header className="grid gap-2 rounded-2xl border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <AuthorAvatar name={author.name} image={author.image} size={72} />
            <h1 className="text-4xl font-semibold">{author.name}</h1>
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
        signedIn={Boolean(viewer)}
        nextHref={nextCursor ? `/${username}?cursor=${nextCursor}` : null}
        empty={`${author.name} hasn't published anything yet.`}
      />
    </>
  );
}

export default function ProfilePage(props: Props) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <Suspense fallback={<FeedSkeleton />}>
        <AuthorPage params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
