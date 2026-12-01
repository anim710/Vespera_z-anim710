"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type EditorState, previewMarkdown, submitPost } from "../actions";
import { MAX_TAGS } from "../schemas";

export type EditablePost = {
  id: string;
  title: string;
  contentMd: string;
  series: string;
  tags: string[];
  status: "draft" | "published" | "archived";
};

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {messages.join(" ")}
    </p>
  );
}

export function PostEditor({ post }: { post?: EditablePost }) {
  // Controlled on purpose: React 19 resets uncontrolled fields after a form
  // action, which would snap the editor back to the originally loaded text.
  const [title, setTitle] = useState(post?.title ?? "");
  const [tags, setTags] = useState(post?.tags.join(", ") ?? "");
  const [seriesName, setSeriesName] = useState(post?.series ?? "");
  const [content, setContent] = useState(post?.contentMd ?? "");
  const [scheduleLocal, setScheduleLocal] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewing, startPreview] = useTransition();
  const [state, formAction, pending] = useActionState<EditorState, FormData>(
    submitPost,
    {},
  );

  function showPreview() {
    setTab("preview");
    startPreview(async () => setPreviewHtml(await previewMarkdown(content)));
  }

  const isPublished = post?.status === "published";

  return (
    <form action={formAction} className="grid gap-5">
      {post && <input type="hidden" name="postId" value={post.id} />}

      <div className="grid gap-1.5">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={150}
          required
          className="text-lg"
        />
        <FieldError messages={state.fieldErrors?.title} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="series">Series (optional)</Label>
        <Input
          id="series"
          name="series"
          value={seriesName}
          onChange={(e) => setSeriesName(e.target.value)}
          maxLength={100}
          placeholder="e.g. Learning Rust"
        />
        <FieldError messages={state.fieldErrors?.series} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="tags">Tags (up to {MAX_TAGS}, comma-separated)</Label>
        <Input
          id="tags"
          name="tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="javascript, webdev"
        />
        <FieldError messages={state.fieldErrors?.tags} />
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="contentMd">Content (Markdown)</Label>
          <div className="flex gap-1" role="tablist" aria-label="Editor mode">
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={tab === "write"}
              variant={tab === "write" ? "secondary" : "ghost"}
              onClick={() => setTab("write")}
            >
              Write
            </Button>
            <Button
              type="button"
              size="sm"
              role="tab"
              aria-selected={tab === "preview"}
              variant={tab === "preview" ? "secondary" : "ghost"}
              onClick={showPreview}
            >
              Preview
            </Button>
          </div>
        </div>
        {/* Kept mounted while previewing so its value is always submitted. */}
        <Textarea
          id="contentMd"
          name="contentMd"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          // Textarea auto-sizes to content (field-sizing), so rows has no effect.
          className={tab === "write" ? "min-h-80 font-mono" : "hidden"}
        />
        {tab === "preview" && (
          <div className="min-h-64 rounded-lg border p-4">
            {previewing ? (
              <p className="text-sm text-muted-foreground">Rendering…</p>
            ) : (
              <div
                className="post-content"
                // Sanitized on the server by the same pipeline as saved posts.
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            )}
          </div>
        )}
        <FieldError messages={state.fieldErrors?.contentMd} />
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.notice}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="intent"
          value="save"
          variant="outline"
          disabled={pending}
        >
          {isPublished ? "Save changes" : "Save draft"}
        </Button>
        {!isPublished && (
          <>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Schedule for
              <input
                type="datetime-local"
                value={scheduleLocal}
                onChange={(e) => setScheduleLocal(e.target.value)}
                className="rounded-md border bg-transparent px-2 py-1"
              />
            </label>
            {/* datetime-local has no timezone: send the exact moment in the writer's zone. */}
            <input
              type="hidden"
              name="publishAt"
              value={scheduleLocal ? new Date(scheduleLocal).toISOString() : ""}
            />
            <Button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending}
            >
              {scheduleLocal ? "Schedule" : "Publish"}
            </Button>
          </>
        )}
        {isPublished && (
          <Button
            type="submit"
            name="intent"
            value="unpublish"
            variant="outline"
            disabled={pending}
          >
            Unpublish
          </Button>
        )}
        {post && (
          <Button
            type="submit"
            name="intent"
            value="delete"
            variant="destructive"
            disabled={pending}
            onClick={(e) => {
              if (!confirm("Delete this post permanently?")) e.preventDefault();
            }}
            className="ml-auto"
          >
            Delete
          </Button>
        )}
      </div>
    </form>
  );
}
