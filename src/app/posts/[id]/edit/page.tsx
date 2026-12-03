import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { restoreRevisionAction } from "@/features/posts/actions";
import { PostEditor } from "@/features/posts/components/post-editor";
import { PostError } from "@/features/posts/service";
import { formatDateTime } from "@/lib/format";
import { postService } from "@/lib/posts";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Edit post" };

async function EditPost({
  params,
}: Pick<PageProps<"/posts/[id]/edit">, "params">) {
  const user = await requireUser();
  const { id } = await params;
  const post = await postService.getForEdit(user.id, id).catch((error) => {
    if (error instanceof PostError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  // Only what the editor needs reaches the browser (not search_vector, HTML, …).
  const {
    id: postId,
    title,
    contentMd,
    tags,
    status,
    seriesTitle,
    section,
  } = post;
  const cover =
    post.coverImageId && post.coverUrl
      ? { id: post.coverImageId, url: post.coverUrl }
      : null;
  const revisions = await postService.listRevisions(user.id, postId);
  return (
    <>
      <PostEditor
        post={{
          id: postId,
          title,
          contentMd,
          tags,
          status,
          series: seriesTitle,
          section,
          cover,
        }}
      />
      {revisions.length > 0 && (
        <section
          aria-labelledby="history-heading"
          className="grid gap-2 border-t pt-6"
        >
          <h2 id="history-heading" className="text-lg font-semibold">
            History
          </h2>
          <ul className="divide-y rounded-lg border text-sm">
            {revisions.map((rev) => (
              <li key={rev.id} className="flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1 truncate">{rev.title}</span>
                <time
                  dateTime={rev.createdAt.toISOString()}
                  className="text-muted-foreground"
                >
                  {formatDateTime(rev.createdAt)}
                </time>
                <form action={restoreRevisionAction}>
                  <input type="hidden" name="postId" value={postId} />
                  <input type="hidden" name="revisionId" value={rev.id} />
                  <Button type="submit" size="sm" variant="outline">
                    Restore
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function EditPostPage(props: PageProps<"/posts/[id]/edit">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Edit post</h1>
      <Suspense>
        <EditPost params={props.params} />
      </Suspense>
    </main>
  );
}
