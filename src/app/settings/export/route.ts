import { requireUser } from "@/lib/session";
import { userService } from "@/lib/users";

export async function GET() {
  const user = await requireUser();
  const data = await userService.exportData(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="vespara-${user.username}.json"`,
      // Personal data: never store in any shared or browser cache.
      "Cache-Control": "no-store",
    },
  });
}
