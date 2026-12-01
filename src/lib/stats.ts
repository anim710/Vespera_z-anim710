import { createStatsService } from "@/features/stats/service";
import { getDb } from "@/lib/db";

export const statsService = createStatsService({ db: getDb() });
