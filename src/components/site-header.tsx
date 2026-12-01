import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { notificationService } from "@/lib/notifications";
import { getSessionUser } from "@/lib/session";

function HeaderShell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b">
      <nav className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <Link href="/" className="font-semibold tracking-tight">
          Vespara
        </Link>
        <form
          action="/search"
          method="get"
          role="search"
          className="mx-4 hidden flex-1 sm:block"
        >
          <Input
            type="search"
            name="q"
            placeholder="Search…"
            aria-label="Search posts, tags and people"
            maxLength={100}
            className="max-w-xs"
          />
        </form>
        <div className="flex items-center gap-2">{children}</div>
      </nav>
    </header>
  );
}

/** Static placeholder while the session is read (keeps layout from shifting). */
export function SiteHeaderFallback() {
  return <HeaderShell />;
}

export async function SiteHeader() {
  const user = await getSessionUser();
  const unread = user ? await notificationService.unreadCount(user.id) : 0;
  return (
    <HeaderShell>
      {user ? (
        <>
          <Button asChild size="sm">
            <Link href="/new">Write</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link
              href="/notifications"
              aria-label={
                unread ? `Notifications, ${unread} unread` : "Notifications"
              }
              className="relative"
            >
              <span aria-hidden>🔔</span>
              {unread > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-1 -right-1 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground"
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/dashboard">Your posts</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/reading-list">Reading list</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/settings">Settings</Link>
          </Button>
          {(user.role === "moderator" || user.role === "admin") && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/moderation">Moderation</Link>
            </Button>
          )}
          {user.role === "admin" && (
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin">Admin</Link>
            </Button>
          )}
          <span className="text-sm text-muted-foreground">
            @{user.username}
          </span>
          <SignOutButton />
        </>
      ) : (
        <>
          <Button asChild variant="ghost" size="sm">
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/sign-up">Create account</Link>
          </Button>
        </>
      )}
    </HeaderShell>
  );
}
