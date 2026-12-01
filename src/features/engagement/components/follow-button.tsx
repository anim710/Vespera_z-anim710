import Link from "next/link";
import { engagementService } from "@/lib/engagement";
import { getSessionUser } from "@/lib/session";
import { engagementAction } from "../actions";

/** Follow a person (by username) or a tag (by name). */
export async function FollowButton({
  kind,
  target,
}: {
  kind: "user" | "tag";
  target: string;
}) {
  const user = await getSessionUser();
  if (!user) {
    return (
      <Link href="/sign-in" className="text-sm underline">
        Sign in to follow
      </Link>
    );
  }
  if (kind === "user" && user.username === target) return null;

  const following =
    kind === "user"
      ? await engagementService.isFollowingUser(user.id, target)
      : await engagementService.isFollowingTag(user.id, target);

  return (
    <form action={engagementAction}>
      <input type="hidden" name="intent" value={`follow-${kind}`} />
      <input type="hidden" name="target" value={target} />
      <button
        type="submit"
        aria-pressed={following}
        className="rounded-full border px-4 py-1 text-sm aria-pressed:bg-muted"
      >
        {following ? "Following" : "Follow"}
      </button>
    </form>
  );
}
