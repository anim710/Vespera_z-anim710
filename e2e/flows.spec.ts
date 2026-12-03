import { expect, test } from "@playwright/test";
import {
  accountMenuItem,
  BASE_URL,
  createVerifiedUser,
  PASSWORD,
  signIn,
  sql,
  uniqueEmail,
} from "./helpers";

// Production builds enforce rate limits; every test starts with fresh counters.
test.beforeEach(async () => {
  await sql`delete from rate_limits`;
});

test.afterAll(async () => {
  await sql.end();
});

test("repeated failed sign-ins are rate limited", async ({ request }) => {
  const statuses: number[] = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await request.post("/api/auth/sign-in/email", {
      data: { email: uniqueEmail("guess"), password: "wrong password!!" },
      headers: { Origin: BASE_URL },
    });
    statuses.push(response.status());
  }
  expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
  expect(statuses[5]).toBe(429);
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
  // No verification email for now: sign-up lands the writer on the site, signed in.
  await expect(page).toHaveURL(`${BASE_URL}/`);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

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
  await expect(await accountMenuItem(page, "Admin")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto(`/admin?q=${encodeURIComponent(victim.email)}`);
  const row = page.getByRole("row").filter({ hasText: victim.email });
  await row.getByRole("button", { name: "Ban" }).click();
  await expect(row.getByRole("button", { name: "Unban" })).toBeVisible();

  await (await accountMenuItem(page, "Sign out")).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
  await signIn(page, victim.email);
  await expect(page.getByText("This account has been suspended")).toBeVisible();
});

test("readers comment, reply, and deleting keeps the thread intact", async ({
  page,
  request,
}) => {
  const writer = await createVerifiedUser(request, "commenter");
  await signIn(page, writer.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  await page.goto("/new");
  await page.getByLabel("Title").fill(`Discuss ${Date.now()}`);
  await page.getByLabel("Content (Markdown)").fill("Thoughts?");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("heading", { name: /Comments \(0\)/ }),
  ).toBeVisible();

  await page
    .getByLabel("Post comment")
    .fill("First! <script>alert(1)</script>");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(
    page.getByRole("heading", { name: /Comments \(1\)/ }),
  ).toBeVisible();
  // Shown as text, never run.
  await expect(
    page.getByText("First! <script>alert(1)</script>"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Reply" }).first().click();
  await page.getByLabel("Reply").fill("A reply");
  await page.getByRole("button", { name: "Reply", exact: true }).last().click();
  await expect(page.getByText("A reply")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Comments \(2\)/ }),
  ).toBeVisible();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("[deleted]")).toBeVisible();
  await expect(page.getByText("A reply")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Comments \(1\)/ }),
  ).toBeVisible();
});

test("readers react to a post and save it to their reading list", async ({
  page,
  request,
}) => {
  const reader = await createVerifiedUser(request, "reactor");
  await signIn(page, reader.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  const title = `Likeable ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Please react.");
  await page.getByRole("button", { name: "Publish" }).click();

  const like = page.getByRole("button", { name: /^Like: / });
  await expect(like).toHaveAttribute("aria-label", "Like: 0");
  await like.click();
  await expect(like).toHaveAttribute("aria-label", "Like: 1");
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await like.click();
  await expect(like).toHaveAttribute("aria-label", "Like: 0");

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await (await accountMenuItem(page, "Reading list")).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("following a writer fills the Following feed", async ({
  page,
  request,
}) => {
  const writer = await createVerifiedUser(request, "followee");
  const reader = await createVerifiedUser(request, "follower");

  await signIn(page, writer.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  const title = `Follow me ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Worth following.");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  const profileUrl = new URL(page.url()).pathname
    .split("/")
    .slice(0, 2)
    .join("/");
  await (await accountMenuItem(page, "Sign out")).click();
  // Post pages also show "Sign in" prompts for comments; check the header's.
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();

  await signIn(page, reader.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  await page.goto("/?tab=following");
  await expect(
    page.getByRole("heading", { name: "Follow topics and writers" }),
  ).toBeVisible();

  await page.goto(profileUrl);
  await page.getByRole("button", { name: "Follow" }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();

  await page.goto("/?tab=following");
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.getByRole("link", { name: "Top this week" }).click();
  await expect(
    page.getByRole("link", { name: "Top this week" }),
  ).toHaveAttribute("aria-current", "page");
});

test("an author restores an earlier version from the history", async ({
  page,
  request,
}) => {
  const author = await createVerifiedUser(request, "historian");
  await signIn(page, author.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  await page.goto("/new");
  await page.getByLabel("Title").fill("Original title");
  await page.getByLabel("Content (Markdown)").fill("Original text");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/posts\/.+\/edit$/);
  await expect(page.getByRole("heading", { name: "Edit post" })).toBeVisible();
  // Next keeps the /new page mounted but hidden: act on the visible editor.
  const titleField = page.getByLabel("Title").filter({ visible: true });

  await titleField.fill("Changed title");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await page.reload();

  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByText("Original title")).toBeVisible();
  await history.getByRole("button", { name: "Restore" }).click();
  await expect(titleField).toHaveValue("Original title");
});

test("a scheduled post waits on the dashboard and stays off the feed", async ({
  page,
  request,
}) => {
  const author = await createVerifiedUser(request, "scheduler");
  await signIn(page, author.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  const title = `Tomorrow's news ${Date.now()}`;
  const tomorrow = new Date(Date.now() + 86_400_000);
  const local = new Date(
    tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60_000,
  )
    .toISOString()
    .slice(0, 16); // datetime-local format, in the browser's zone

  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Not yet!");
  await page.getByLabel("Schedule for").fill(local);
  await page.getByRole("button", { name: "Schedule" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  const row = page.getByRole("listitem").filter({ hasText: title });
  await expect(row.getByText(/Scheduled for/)).toBeVisible();
  await expect(row.getByRole("link", { name: "View" })).toHaveCount(0);

  await page.goto("/");
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
});

test("posts in a series link to each other", async ({ page, request }) => {
  const author = await createVerifiedUser(request, "serialist");
  await signIn(page, author.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  const stamp = Date.now();
  for (const n of [1, 2]) {
    await page.goto("/new");
    await page.getByLabel("Title").fill(`Saga part ${n} ${stamp}`);
    await page.getByLabel("Series (optional)").fill("E2E Saga");
    await page.getByLabel("Content (Markdown)").fill(`Chapter ${n}`);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      `part ${n}`,
    );
  }

  const box = page.getByRole("navigation", { name: "Series" });
  await expect(box).toContainText("Part 2 of 2 · E2E Saga");
  await box.getByRole("link", { name: `Saga part 1 ${stamp}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("part 1");
});

test("a post filed under a section shows on that section's page only", async ({
  page,
  request,
}) => {
  const author = await createVerifiedUser(request, "podcaster");
  await signIn(page, author.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  const title = `Episode one ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Section").selectOption({ label: "Podcast" });
  await page
    .getByLabel("Content (Markdown)")
    .fill(
      "Show notes\n\nhttps://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    );
  // Tests never reach real outside services: the player itself isn't loaded.
  await page.route("https://open.spotify.com/**", (route) => route.abort());
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await expect(
    page.locator(".post-content iframe[title='Spotify player']"),
  ).toHaveAttribute(
    "src",
    "https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
  );

  await page.goto("/s/podcast");
  await expect(
    page.getByRole("heading", { level: 1, name: "Podcasts" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  // The card shows its section, counts, and a Save button that works.
  const card = page.getByRole("article").filter({ hasText: title });
  await expect(
    card.getByRole("link", { name: "Podcast", exact: true }),
  ).toBeVisible();
  await expect(card.getByLabel("0 reactions")).toBeVisible();
  await expect(card.getByLabel("0 comments")).toBeVisible();
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.goto("/reading-list");
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  await page.goto("/s/video");
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  // Streamed pages start with 200, so check the not-found page and its noindex.
  await page.goto("/s/gossip");
  await expect(page.getByText("This page could not be found")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
});

test("the home page has browse and discover columns, and chips on phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const browse = page.getByRole("navigation", { name: "Browse" });
  await expect(browse.getByRole("link", { name: "Podcasts" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Trending this week" }),
  ).toBeVisible();
  await browse.getByRole("link", { name: "Tech Talks" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Tech Talks" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(browse).toBeHidden();
  await expect(
    page
      .getByRole("navigation", { name: "Sections" })
      .getByRole("link", { name: "Videos" }),
  ).toBeVisible();
});

test("new readers pick topics, and empty pages point to the editor", async ({
  page,
  request,
}) => {
  const reader = await createVerifiedUser(request, "newreader");
  await signIn(page, reader.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  // A published tagged post makes sure there is a popular tag to pick.
  const tag = `topic${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(`Tagged ${tag}`);
  await page.getByLabel(/^Tags/).fill(tag);
  await page.getByLabel("Content (Markdown)").fill("Hello topics");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(tag);

  await page.goto("/");
  const picker = page.getByRole("region", { name: "Pick topics you like" });
  const chip = picker.getByRole("button").first();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(picker.getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.goto(`/t/never${Date.now()}`);
  await page.getByRole("link", { name: /^Write about #/ }).click();
  await expect(page.getByLabel("Section")).toHaveValue("article");

  await page.goto("/new?section=video");
  await expect(page.getByLabel("Section")).toHaveValue("video");
});

test("authors see views, reactions and comments on their stats page", async ({
  page,
  request,
}) => {
  const author = await createVerifiedUser(request, "statsfan");
  await signIn(page, author.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  const title = `Measured ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Count me.");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /^Like: / }).click();

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Stats" }).click();
  // Wait for the navigation, or the reload below would reload /dashboard.
  await page.waitForURL("**/dashboard/stats");
  const row = page.getByRole("row").filter({ hasText: title });
  // Views are recorded after each response, so allow a moment.
  await expect(async () => {
    await page.reload();
    await expect(row).toBeVisible(); // the table streams in after the shell
    const cells = await row.getByRole("cell").allInnerTexts();
    expect(Number(cells[1])).toBeGreaterThanOrEqual(2); // views
    expect(cells[2]).toBe("1"); // reactions
  }).toPass({ timeout: 10_000 });
});

test("a reader reports a post and a moderator takes it down", async ({
  page,
  request,
}) => {
  const writer = await createVerifiedUser(request, "spammer");
  const reader = await createVerifiedUser(request, "flagger");
  const moderator = await createVerifiedUser(request, "moddy");
  await sql`update users set role = 'moderator' where email = ${moderator.email}`;

  await signIn(page, writer.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  const title = `Cheap pills ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Buy now!");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const postUrl = page.url();

  await page.context().clearCookies();
  await signIn(page, reader.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  await page.goto(postUrl);
  await page.getByText("Report", { exact: true }).click();
  await page.getByLabel("Spam or advertising").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("A moderator will take a look")).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, moderator.email);
  await (await accountMenuItem(page, "Moderation")).click();
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item).toContainText("Spam");
  await item.getByRole("button", { name: "Remove post" }).click();
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);

  await page.goto(postUrl);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
});

test("a comment lights up the writer's notification bell", async ({
  page,
  request,
}) => {
  const writer = await createVerifiedUser(request, "belled");
  const reader = await createVerifiedUser(request, "ringer");

  await signIn(page, writer.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  const title = `Ring me ${Date.now()}`;
  await page.goto("/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Content (Markdown)").fill("Say hi.");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const postUrl = page.url();

  await page.context().clearCookies();
  await signIn(page, reader.email);
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();
  await page.goto(postUrl);
  await page.getByLabel("Post comment").fill("Hi there");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Hi there")).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, writer.email);
  await page.getByRole("link", { name: "Notifications, 1 unread" }).click();
  await expect(page.getByRole("listitem").first()).toContainText(
    `commented on ${title}`,
  );
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(
    page.getByRole("link", { name: "Notifications", exact: true }),
  ).toBeVisible();
});
