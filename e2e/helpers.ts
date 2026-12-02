import { type APIRequestContext, expect, type Page } from "@playwright/test";
import postgres from "postgres";

export const E2E_PORT = 3100;
export const BASE_URL = `http://localhost:${E2E_PORT}`;
export const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgres://vespara:vespara@localhost:5432/vespara";

export const PASSWORD = "correct horse battery staple";

/** Test-only database access, to skip the email inbox step. */
export const sql = postgres(DATABASE_URL, { onnotice: () => {} });

export function uniqueEmail(name: string) {
  return `${name}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Signs up through the real API, then marks the email verified in the database. */
export async function createVerifiedUser(
  request: APIRequestContext,
  name: string,
  { admin = false } = {},
) {
  const email = uniqueEmail(name);
  const response = await request.post("/api/auth/sign-up/email", {
    data: { name, email, password: PASSWORD },
    headers: { Origin: BASE_URL },
  });
  expect(response.ok()).toBeTruthy();
  await verifyEmail(email);
  if (admin) await sql`update users set role = 'admin' where email = ${email}`;
  return { email, password: PASSWORD };
}

export async function verifyEmail(email: string) {
  await sql`update users set email_verified = true where email = ${email}`;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Opens the header's account menu and returns one of its items. */
export async function accountMenuItem(page: Page, name: string) {
  await page.getByRole("button", { name: "Account" }).click();
  return page.getByRole("menuitem", { name });
}
