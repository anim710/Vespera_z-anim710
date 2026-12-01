"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type SettingsState, saveProfile } from "../actions";

type Profile = { name: string; bio: string | null; website: string | null };

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {messages.join(" ")}
    </p>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  // Controlled: React 19 resets uncontrolled fields to their old defaults after an action.
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [website, setWebsite] = useState(profile.website ?? "");
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(
    saveProfile,
    {},
  );

  const uid = useId();
  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-name`}>Display name</Label>
        <Input
          id={`${uid}-name`}
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
        />
        <FieldError messages={state.fieldErrors?.name} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-bio`}>Bio</Label>
        <Textarea
          id={`${uid}-bio`}
          name="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={300}
          className="min-h-24"
        />
        <p className="text-xs text-muted-foreground">{bio.length}/300</p>
        <FieldError messages={state.fieldErrors?.bio} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-website`}>Website</Label>
        <Input
          id={`${uid}-website`}
          name="website"
          type="url"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://example.com"
          maxLength={200}
        />
        <FieldError messages={state.fieldErrors?.website} />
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
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
