"use client";

import Image from "next/image";
import { useActionState, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type EditorState, previewMarkdown, submitPost } from "../actions";
import { MAX_TAGS } from "../schemas";
import { POST_SECTIONS, type PostSection, SECTION_INFO } from "../sections";
import { ImageUploadButton } from "./image-upload-button";

export type EditablePost = {
  id: string;
  title: string;
  contentMd: string;
  series: string;
  section: PostSection;
  cover: { id: string; url: string } | null;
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

export function PostEditor({
  post,
  defaultSection = "article",
}: {
  post?: EditablePost;
  /** For new posts only; an existing post keeps its own section. */
  defaultSection?: PostSection;
}) {
  // Controlled on purpose: React 19 resets uncontrolled fields after a form
  // action, which would snap the editor back to the originally loaded text.
  // Unique per instance: Next keeps the previous page mounted (hidden), so a
  // fixed id="title" would make the label point at the hidden form's field.
  const uid = useId();
  const [title, setTitle] = useState(post?.title ?? "");
  const [tags, setTags] = useState(post?.tags.join(", ") ?? "");
  const [seriesName, setSeriesName] = useState(post?.series ?? "");
  const [section, setSection] = useState<string>(
    post?.section ?? defaultSection,
  );
  const [content, setContent] = useState(post?.contentMd ?? "");
  const [cover, setCover] = useState(post?.cover ?? null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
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

  /** Puts the image's Markdown where the cursor is (or at the end). */
  function insertImage(url: string) {
    const at = contentRef.current?.selectionStart ?? content.length;
    const snippet = `
![Describe the image](${url})
`;
    setContent(content.slice(0, at) + snippet + content.slice(at));
  }

  const isPublished = post?.status === "published";

  return (
    <form action={formAction} className="grid gap-5">
      {post && <input type="hidden" name="postId" value={post.id} />}

      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-title`}>Title</Label>
        <Input
          id={`${uid}-title`}
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={150}
          required
          className="text-lg"
        />
        <FieldError messages={state.fieldErrors?.title} />
      </div>

      <div className="grid gap-2">
        <span className="text-sm font-medium">Cover image (optional)</span>
        {/* "" removes the cover on save. */}
        <input type="hidden" name="coverImageId" value={cover?.id ?? ""} />
        {cover && (
          <Image
            src={cover.url}
            alt="Cover preview"
            width={1200}
            height={630}
            className="aspect-[1200/630] w-full rounded-lg border object-cover"
          />
        )}
        <div className="flex flex-wrap items-start gap-2">
          <ImageUploadButton
            label={cover ? "Change cover" : "Add cover"}
            onUploaded={({ publicId, url }) => setCover({ id: publicId, url })}
          />
          {cover && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setCover(null)}
            >
              Remove cover
            </Button>
          )}
        </div>
        <FieldError messages={state.fieldErrors?.coverImageId} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-section`}>Section</Label>
        <select
          id={`${uid}-section`}
          name="section"
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
        >
          {POST_SECTIONS.map((id) => (
            <option key={id} value={id}>
              {SECTION_INFO[id].label}
            </option>
          ))}
        </select>
        <FieldError messages={state.fieldErrors?.section} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-series`}>Series (optional)</Label>
        <Input
          id={`${uid}-series`}
          name="series"
          value={seriesName}
          onChange={(e) => setSeriesName(e.target.value)}
          maxLength={100}
          placeholder="e.g. Learning Rust"
        />
        <FieldError messages={state.fieldErrors?.series} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-tags`}>
          Tags (up to {MAX_TAGS}, comma-separated)
        </Label>
        <Input
          id={`${uid}-tags`}
          name="tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="javascript, webdev"
        />
        <FieldError messages={state.fieldErrors?.tags} />
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor={`${uid}-contentMd`}>Content (Markdown)</Label>
          <div className="flex items-center gap-1">
            <ImageUploadButton
              label="Insert image"
              onUploaded={({ url }) => insertImage(url)}
            />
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
        </div>
        {/* Kept mounted while previewing so its value is always submitted. */}
        <Textarea
          ref={contentRef}
          id={`${uid}-contentMd`}
          name="contentMd"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          // Textarea auto-sizes to content (field-sizing), so rows has no effect.
          className={tab === "write" ? "min-h-80 font-mono" : "hidden"}
        />
        {tab === "preview" && (
          <div className="min-h-64 rounded-2xl border bg-card p-4">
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
        <p className="text-xs text-muted-foreground">
          Paste a YouTube, Vimeo, Spotify or SoundCloud link on its own line to
          show a player.
        </p>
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
