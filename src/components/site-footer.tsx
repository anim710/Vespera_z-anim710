import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <nav
        aria-label="Footer"
        className="mx-auto flex h-14 w-full max-w-5xl items-center gap-4 px-4 text-sm text-muted-foreground"
      >
        <span>© Vespara</span>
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
