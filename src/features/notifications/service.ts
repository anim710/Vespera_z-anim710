import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { countUnread, listNotifications, markAllRead } from "./repository";

const LIST_LIMIT = 50;

/** Reading side; notifications are written by the features where things happen. */
export function createNotificationService({ db }: { db: PostgresJsDatabase }) {
  return {
    list(userId: string) {
      return listNotifications(db, userId, LIST_LIMIT);
    },

    unreadCount(userId: string) {
      return countUnread(db, userId);
    },

    markAllRead(userId: string) {
      return markAllRead(db, userId);
    },
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
