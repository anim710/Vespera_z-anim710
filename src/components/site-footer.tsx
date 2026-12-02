import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <nav
        aria-label="Footer"
        className="mx-auto flex h-16 w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 text-sm text-muted-foreground"
      >
        <span className="mr-auto font-heading text-base text-foreground">
          © Vespara
        </span>
        <Link href="/privacy" className="hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="hover:underline">
          Terms
        </Link>
        <a href="/feed.xml" className="hover:underline">
          RSS
        </a>
      </nav>
    </footer>
  );
}
