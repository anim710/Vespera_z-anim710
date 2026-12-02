import { Bell, PenLine, Search } from "lucide-react";
import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { notificationService } from "@/lib/notifications";
import { getSessionUser } from "@/lib/session";

function HeaderShell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/75 backdrop-blur-lg">
      <nav className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4">
        <Link
          href="/"
          className="group flex items-center gap-1.5 font-heading text-2xl font-semibold tracking-tight"
        >
          Vespara
          <span
            aria-hidden
            className="size-1.5 rounded-full bg-primary transition-transform duration-300 group-hover:scale-150"
          />
        </Link>
        <form
          action="/search"
          method="get"
          role="search"
          className="relative mx-auto hidden w-full max-w-sm md:block"
        >
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            name="q"
            placeholder="Search stories, tags, people"
            aria-label="Search posts, tags and people"
            maxLength={100}
            className="h-9 w-full rounded-full border bg-muted/60 pr-4 pl-9 text-sm transition outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-background focus:ring-3 focus:ring-ring/30"
          />
        </form>
        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <Button asChild variant="ghost" size="icon-sm" className="md:hidden">
            <Link href="/search" aria-label="Search">
              <Search className="size-4" />
            </Link>
          </Button>
          <ThemeToggle />
          {children}
        </div>
      </nav>
    </header>
  );
}

export function SiteHeaderFallback() {
  return <HeaderShell />;
}

export async function SiteHeader() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <HeaderShell>
        <Button asChild variant="ghost" size="sm">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild size="sm" className="rounded-full px-4">
          <Link href="/sign-up">Create account</Link>
        </Button>
      </HeaderShell>
    );
  }

  const unread = await notificationService.unreadCount(user.id);
  return (
    <HeaderShell>
      <Button asChild variant="ghost" size="icon-sm" className="relative">
        <Link
          href="/notifications"
          aria-label={
            unread ? `Notifications, ${unread} unread` : "Notifications"
          }
          title="Notifications"
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground ring-2 ring-background"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Link>
      </Button>
      <Button asChild size="sm" className="rounded-full px-3 sm:px-4">
        <Link href="/new" aria-label="Write">
          <PenLine className="size-4" />
          <span className="hidden sm:inline">Write</span>
        </Link>
      </Button>
      <AccountMenu
        // NOT NULL in the database; Better Auth just types extra fields as optional.
        name={user.name}
        username={user.username ?? ""}
        image={user.image ?? null}
        role={user.role ?? "author"}
      />
    </HeaderShell>
  );
}
