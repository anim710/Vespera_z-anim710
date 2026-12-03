import { formatDateTime } from "@/lib/format";
import { getHeadlines } from "../headlines";

/** Outside headlines, linking out; renders nothing when no feed answered. */
export async function NewsHeadlines({
  limit,
  className,
}: {
  limit: number;
  className?: string;
}) {
  const headlines = (await getHeadlines()).slice(0, limit);
  if (headlines.length === 0) return null;
  return (
    <section aria-labelledby="headlines-heading" className={className}>
      <h2 id="headlines-heading" className="font-semibold">
        Headlines
      </h2>
      <ul className="grid gap-3">
        {headlines.map((item) => (
          <li key={`${item.source}:${item.url}`} className="grid gap-0.5">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="line-clamp-2 text-sm font-medium hover:text-primary"
            >
              {item.title}
            </a>
            <span className="text-xs text-muted-foreground">
              {item.source} ·{" "}
              <time dateTime={item.publishedAt.toISOString()}>
                {formatDateTime(item.publishedAt)}
              </time>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
