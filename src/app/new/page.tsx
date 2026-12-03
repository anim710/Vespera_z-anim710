import type { Metadata } from "next";
import { Suspense } from "react";
import { PostEditor } from "@/features/posts/components/post-editor";
import { singleParam } from "@/features/posts/components/post-feed";
import { isPostSection } from "@/features/posts/sections";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Write a post" };

async function NewPost({
  searchParams,
}: Pick<PageProps<"/new">, "searchParams">) {
  await requireUser();
  // ?section=video (from an empty section page) preselects that section.
  const section = singleParam((await searchParams).section);
  return (
    <PostEditor
      defaultSection={section && isPostSection(section) ? section : undefined}
    />
  );
}

export default function NewPostPage(props: PageProps<"/new">) {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Write a post</h1>
      <Suspense>
        <NewPost searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
