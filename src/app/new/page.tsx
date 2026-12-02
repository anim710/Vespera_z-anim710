import type { Metadata } from "next";
import { Suspense } from "react";
import { PostEditor } from "@/features/posts/components/post-editor";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Write a post" };

async function NewPost() {
  await requireUser();
  return <PostEditor />;
}

export default function NewPostPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Write a post</h1>
      <Suspense>
        <NewPost />
      </Suspense>
    </main>
  );
}
