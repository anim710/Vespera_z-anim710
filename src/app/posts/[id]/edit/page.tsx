import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PostEditor } from "@/features/posts/components/post-editor";
import { PostError } from "@/features/posts/service";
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
  const { id: postId, title, contentMd, tags, status } = post;
  return <PostEditor post={{ id: postId, title, contentMd, tags, status }} />;
}

export default function EditPostPage(props: PageProps<"/posts/[id]/edit">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Edit post</h1>
      <Suspense>
        <EditPost params={props.params} />
      </Suspense>
    </main>
  );
}
