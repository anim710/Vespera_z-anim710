import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { resolveReportAction } from "@/features/reports/actions";
import { ReportError } from "@/features/reports/service";
import { formatDate } from "@/lib/format";
import { reportService } from "@/lib/reports";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Moderation",
  robots: { index: false },
};

const REASON_LABELS = {
  spam: "Spam",
  harassment: "Harassment",
  inappropriate: "Inappropriate",
  other: "Other",
} as const;

async function Queue() {
  const me = await requireUser();
  // Readers and authors get a plain 404: the page doesn't admit it exists.
  const reports = await reportService.listOpen(me.id).catch((error) => {
    if (error instanceof ReportError) notFound();
    throw error;
  });

  if (reports.length === 0) {
    return <p className="text-muted-foreground">Nothing to review.</p>;
  }

  return (
    <ul className="grid gap-4">
      {reports.map((report) => {
        const kind = report.commentId ? "comment" : "post";
        return (
          <li
            key={report.id}
            className="grid gap-3 rounded-2xl border bg-card p-4"
          >
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {REASON_LABELS[report.reason]}
              </span>{" "}
              · {kind} · {formatDate(report.createdAt)}
            </p>
            {report.commentBody !== null && (
              <blockquote className="border-l-4 pl-3 break-words whitespace-pre-wrap">
                {report.commentBody}
              </blockquote>
            )}
            <p className="text-sm">
              {report.commentId ? "On " : ""}
              <Link
                href={`/${report.postAuthorUsername}/${report.postSlug}`}
                className="underline"
              >
                {report.postTitle}
              </Link>{" "}
              by @{report.postAuthorUsername}
            </p>
            {report.details && (
              <p className="text-sm text-muted-foreground">
                Reporter says: {report.details}
              </p>
            )}
            <form action={resolveReportAction} className="flex gap-2">
              <input type="hidden" name="reportId" value={report.id} />
              <Button
                type="submit"
                name="decision"
                value="remove"
                variant="destructive"
                size="sm"
              >
                Remove {kind}
              </Button>
              <Button
                type="submit"
                name="decision"
                value="dismiss"
                variant="outline"
                size="sm"
              >
                Dismiss
              </Button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}

export default function ModerationPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Moderation queue</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Queue />
      </Suspense>
    </main>
  );
}
