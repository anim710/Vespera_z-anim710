import { createAuthClient } from "better-auth/react";

// Same-origin: calls this app's /api/auth/* routes.
export const authClient = createAuthClient();
