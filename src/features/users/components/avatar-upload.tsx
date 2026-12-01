"use client";

import Image from "next/image";
import { useState } from "react";
import { getAvatarSignature, saveAvatar } from "../actions";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function AvatarUpload({ current }: { current: string | null }) {
  const [message, setMessage] = useState<{ error?: string; notice?: string }>(
    {},
  );
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    // Friendly early checks; Cloudinary and the server enforce the real limits.
    if (!TYPES.includes(file.type))
      return setMessage({ error: "Use a JPEG, PNG, WebP or GIF image." });
    if (file.size > MAX_BYTES)
      return setMessage({ error: "Images can be at most 5 MB." });
    setBusy(true);
    setMessage({});
    try {
      const signed = await getAvatarSignature();
      if ("error" in signed) return setMessage({ error: signed.error });
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", signed.apiKey);
      form.append("timestamp", String(signed.timestamp));
      form.append("public_id", signed.publicId);
      form.append("overwrite", "false");
      form.append("allowed_formats", signed.allowedFormats);
      form.append("signature", signed.signature);
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
        { method: "POST", body: form },
      );
      const body = (await response.json()) as { public_id?: string };
      if (!response.ok || !body.public_id) {
        return setMessage({ error: "Upload failed. Try another image." });
      }
      setMessage(await saveAvatar(body.public_id));
    } catch {
      setMessage({
        error: "Upload failed. Check your connection and try again.",
      });
    } finally {
      setBusy(false);
    }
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
            accept={TYPES.join(",")}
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
