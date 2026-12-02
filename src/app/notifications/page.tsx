import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { markAllReadAction } from "@/features/notifications/actions";
import { formatDate } from "@/lib/format";
import { notificationService } from "@/lib/notifications";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Notifications",
  robots: { index: false },
};

const VERBS = {
  comment: "commented on",
  reply: "replied to your comment on",
  reaction: "reacted to",
  follow: "started following you",
} as const;

async function NotificationList() {
  const user = await requireUser();
  const items = await notificationService.list(user.id);

  if (items.length === 0) {
    return (
      <p className="text-muted-foreground">
        Nothing yet. Comments, replies, reactions and new followers show up
        here.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {items.some((n) => !n.read) && (
        <form action={markAllReadAction}>
          <Button type="submit" variant="outline" size="sm">
            Mark all as read
          </Button>
        </form>
      )}
      <ul className="grid gap-2">
        {items.map((n) => (
          <li
            key={n.id}
            className={`rounded-2xl border p-3 text-sm ${n.read ? "bg-card" : "border-primary/40 bg-accent/50"}`}
          >
            {!n.read && <span className="sr-only">Unread: </span>}
            <Link href={`/${n.actorUsername}`} className="font-medium">
              {n.actorName}
            </Link>{" "}
            {VERBS[n.type]}
            {n.postTitle ? (
              <>
                {" "}
                <Link
                  href={`/${n.postAuthorUsername}/${n.postSlug}`}
                  className="underline"
                >
                  {n.postTitle}
                </Link>
              </>
            ) : (
              n.type !== "follow" && " a post that's no longer available"
            )}{" "}
            <span className="text-muted-foreground">
              ·{" "}
              <time dateTime={n.createdAt.toISOString()}>
                {formatDate(n.createdAt)}
              </time>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <main className="mx-auto grid w-full max-w-2xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Notifications</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <NotificationList />
      </Suspense>
    </main>
  );
}
