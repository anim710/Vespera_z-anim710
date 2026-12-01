import { createNotificationService } from "@/features/notifications/service";
import { getDb } from "@/lib/db";

export const notificationService = createNotificationService({ db: getDb() });
