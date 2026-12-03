import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

type Action = { href: string; label: string };

/** What an empty feed shows: why it's empty and what to do next. */
export function EmptyState({
  title,
  children,
  primary,
  secondary,
}: {
  title: string;
  children?: React.ReactNode;
  primary?: Action;
  secondary?: Action;
}) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center">
      <span aria-hidden className="text-4xl">
        ✍️
      </span>
      <h2 className="font-heading text-2xl font-semibold">{title}</h2>
      {children && <p className="max-w-md text-muted-foreground">{children}</p>}
      {(primary || secondary) && (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {primary && (
            <Link href={primary.href} className={buttonVariants()}>
              {primary.label}
            </Link>
          )}
          {secondary && (
            <Link
              href={secondary.href}
              className={buttonVariants({ variant: "outline" })}
            >
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
