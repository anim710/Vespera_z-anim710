import { headers } from "next/headers";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { auth } from "@/lib/auth";

function HeaderShell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b">
      <nav className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <Link href="/" className="font-semibold tracking-tight">
          Vespara
        </Link>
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
  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <HeaderShell>
      {session ? (
        <>
          <span className="text-sm text-muted-foreground">
            @{session.user.username}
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
