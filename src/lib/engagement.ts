import { createEngagementService } from "@/features/engagement/service";
import { getDb } from "@/lib/db";

export const engagementService = createEngagementService({ db: getDb() });
