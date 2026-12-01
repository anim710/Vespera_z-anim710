"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { type ReportState, reportAction } from "../actions";

const REASONS = [
  ["spam", "Spam or advertising"],
  ["harassment", "Harassment or hate"],
  ["inappropriate", "Inappropriate content"],
  ["other", "Something else"],
] as const;

/** A collapsed "Report" link that opens a short reason form. */
export function ReportButton({
  target,
  targetId,
}: {
  target: "post" | "comment";
  targetId: string;
}) {
  const [state, formAction, pending] = useActionState<ReportState, FormData>(
    reportAction,
    {},
  );

  if (state.notice) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {state.notice}
      </p>
    );
  }

  return (
    <details className="text-sm text-muted-foreground">
      <summary className="cursor-pointer hover:underline">Report</summary>
      <form action={formAction} className="mt-2 grid max-w-sm gap-2">
        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="targetId" value={targetId} />
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-medium text-foreground">
            What&apos;s wrong with this {target}?
          </legend>
          {REASONS.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input type="radio" name="reason" value={value} required />
              {label}
            </label>
          ))}
        </fieldset>
        <textarea
          name="details"
          maxLength={500}
          aria-label="Details (optional)"
          placeholder="Anything a moderator should know (optional)"
          className="min-h-16 rounded-md border bg-transparent p-2"
        />
        {state.error && (
          <p role="alert" className="text-destructive">
            {state.error}
          </p>
        )}
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={pending}
          className="justify-self-start"
        >
          {pending ? "Sending…" : "Send report"}
        </Button>
      </form>
    </details>
  );
}
