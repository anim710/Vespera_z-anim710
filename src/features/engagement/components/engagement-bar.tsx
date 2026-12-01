import Link from "next/link";
import { REACTION_TYPES } from "@/db/schema";
import { engagementService } from "@/lib/engagement";
import { getSessionUser } from "@/lib/session";
import { engagementAction } from "../actions";

const LABELS = {
  like: { emoji: "❤️", name: "Like" },
  unicorn: { emoji: "🦄", name: "Unicorn" },
  fire: { emoji: "🔥", name: "Fire" },
} as const;

const buttonClass =
  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm aria-pressed:border-foreground aria-pressed:bg-muted disabled:opacity-60";

export async function EngagementBar({ postId }: { postId: string }) {
  const user = await getSessionUser();
  const { counts, mine, bookmarked } = await engagementService.getSummary(
    postId,
    user?.id ?? null,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {REACTION_TYPES.map((type) => {
        const pressed = mine.includes(type);
        const label = `${LABELS[type].name}: ${counts[type]}`;
        return (
          <form key={type} action={engagementAction}>
            <input type="hidden" name="intent" value="reaction" />
            <input type="hidden" name="postId" value={postId} />
            <input type="hidden" name="type" value={type} />
            <button
              type="submit"
              className={buttonClass}
              aria-pressed={pressed}
              aria-label={label}
              disabled={!user}
              title={user ? LABELS[type].name : "Sign in to react"}
            >
              <span aria-hidden>{LABELS[type].emoji}</span>
              {counts[type]}
            </button>
          </form>
        );
      })}
      {user ? (
        <form action={engagementAction} className="ml-auto">
          <input type="hidden" name="intent" value="bookmark" />
          <input type="hidden" name="postId" value={postId} />
          <button
            type="submit"
            className={buttonClass}
            aria-pressed={bookmarked}
          >
            {bookmarked ? "Saved" : "Save"}
          </button>
        </form>
      ) : (
        <Link href="/sign-in" className="ml-auto text-sm underline">
          Sign in to react or save
        </Link>
      )}
    </div>
  );
}
