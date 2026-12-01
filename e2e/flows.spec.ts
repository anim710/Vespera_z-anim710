import { expect, test } from "@playwright/test";
import {
  createVerifiedUser,
  PASSWORD,
  signIn,
  sql,
  uniqueEmail,
  verifyEmail,
} from "./helpers";

test.afterAll(async () => {
  await sql.end();
});

test("signed-out visitors are sent to sign in from private pages", async ({
  page,
}) => {
  for (const path of ["/new", "/dashboard", "/settings"]) {
    // The redirect streams in after the shell, aborting a full "load" wait.
    await page.goto(path, { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("a writer signs up, publishes a post, and readers find it", async ({
  page,
}) => {
  // Any script that runs would open a dialog; fail loudly if one appears.
  page.on("dialog", (dialog) => {
    throw new Error(`Unexpected dialog: ${dialog.message()}`);
  });

  const email = uniqueEmail("writer");
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E Writer");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();

  await verifyEmail(email);
  await signIn(page, email);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  const token = `e2etoken${Date.now()}`;
  const title = `Hello from Playwright ${token}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel(/^Tags/).fill("E2E, Testing");
  await page
    .getByLabel("Content (Markdown)")
    .fill('Some **bold** words.\n\n<img src=x onerror="alert(1)">');
  await page.getByRole("button", { name: "Publish" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  const content = page.locator(".post-content");
  await expect(content.locator("strong")).toHaveText("bold");
  await expect(content.locator("img")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "#e2e" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  await page.goto(`/search?q=${token}`);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("an admin bans a user, who then cannot sign in", async ({
  page,
  request,
}) => {
  const victim = await createVerifiedUser(request, "victim");
  const admin = await createVerifiedUser(request, "boss", { admin: true });

  await signIn(page, admin.email);
  await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  await page.goto(`/admin?q=${encodeURIComponent(victim.email)}`);
  const row = page.getByRole("row").filter({ hasText: victim.email });
  await row.getByRole("button", { name: "Ban" }).click();
  await expect(row.getByRole("button", { name: "Unban" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await signIn(page, victim.email);
  await expect(page.getByText("This account has been suspended")).toBeVisible();
});
