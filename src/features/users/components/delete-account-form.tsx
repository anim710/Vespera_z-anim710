"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteAccount, type SettingsState } from "../actions";

export function DeleteAccountForm({ username }: { username: string }) {
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(
    deleteAccount,
    {},
  );

  return (
    <form action={formAction} className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        This permanently deletes your account and all your posts. It cannot be
        undone. Download your data first if you want a copy.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="confirm">
          Type <b>{username}</b> to confirm
        </Label>
        <Input id="confirm" name="confirm" autoComplete="off" required />
      </div>
      {(state.fieldErrors?.confirm ?? (state.error ? [state.error] : [])).map(
        (message) => (
          <p key={message} role="alert" className="text-sm text-destructive">
            {message}
          </p>
        ),
      )}
      <Button
        type="submit"
        variant="destructive"
        disabled={pending}
        className="justify-self-start"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
