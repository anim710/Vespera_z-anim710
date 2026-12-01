"use client";

import { useState } from "react";
import { IMAGE_TYPES, uploadImage } from "@/features/uploads/upload-image";

/** A file picker styled as a small button; uploads into the user's post images. */
export function ImageUploadButton({
  label,
  onUploaded,
}: {
  label: string;
  onUploaded: (image: { publicId: string; url: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function upload(file: File) {
    setBusy(true);
    setError(undefined);
    const result = await uploadImage(file, "posts");
    setBusy(false);
    if ("error" in result) setError(result.error);
    else onUploaded(result);
  }

  return (
    <span className="inline-grid gap-1">
      <label className="inline-flex h-7 cursor-pointer items-center rounded-md border px-2.5 text-sm hover:bg-muted has-[:disabled]:cursor-wait has-[:disabled]:opacity-60 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
        {busy ? "Uploading…" : label}
        <input
          type="file"
          accept={IMAGE_TYPES.join(",")}
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
