"use client";

import Image from "next/image";
import { useState } from "react";
import { IMAGE_TYPES, uploadImage } from "@/features/uploads/upload-image";
import { saveAvatar } from "../actions";

export function AvatarUpload({ current }: { current: string | null }) {
  const [message, setMessage] = useState<{ error?: string; notice?: string }>(
    {},
  );
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    setMessage({});
    const uploaded = await uploadImage(file, "avatars");
    setMessage(
      "error" in uploaded ? uploaded : await saveAvatar(uploaded.publicId),
    );
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-4">
      {current ? (
        <Image
          src={current}
          alt="Your avatar"
          width={64}
          height={64}
          className="rounded-full"
        />
      ) : (
        <div aria-hidden className="size-16 rounded-full bg-muted" />
      )}
      <div className="grid gap-1">
        <label className="text-sm font-medium">
          {busy ? "Uploading…" : "Change avatar"}
          <input
            type="file"
            accept={IMAGE_TYPES.join(",")}
            disabled={busy}
            className="mt-1 block text-sm"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </label>
        {message.error && (
          <p role="alert" className="text-sm text-destructive">
            {message.error}
          </p>
        )}
        {message.notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {message.notice}
          </p>
        )}
      </div>
    </div>
  );
}
