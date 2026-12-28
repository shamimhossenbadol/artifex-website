import {
  expect as baseExpect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

// Admin authentication (07 §1, 09 §2, TESTING §4). These tests CHANGE the admin password, so they
// only run when E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD are set: in CI, against the throwaway CI DB.
// Never set them when pointing at a real database.
const EMAIL = process.env.E2E_ADMIN_EMAIL;
const INITIAL = process.env.E2E_ADMIN_PASSWORD;
const NEW_PASSWORD = "Walnut-Sofa-Testing-2026";
const SHOWROOM_PIN = "582039"; // ADR-143

// Every sign-in runs bcrypt (pure JS, cost 12). On a busy 2-core CI runner a few in a row can pass
// the default 5 s assertion timeout, so this file waits longer.
const expect = baseExpect.configure({ timeout: 15_000 });

/**
 * After client-side navigation Next keeps the previous page mounted but hidden (back/forward
 * state), so a label can match a hidden copy too. Only look at what's on screen.
 */
const shown = (locator: Locator) => locator.filter({ visible: true });

/** The sign-in form's own message (Next's route announcer is also role="alert"). */
const loginMessage = (page: Page) => page.locator("form").getByRole("alert");

// Serial, no retries: these tests share one admin whose password changes on first login, so a
// retry would replay one-time steps and fail for the wrong reason.
test.describe.configure({ mode: "serial", retries: 0 });
test.skip(!EMAIL || !INITIAL, "admin e2e only runs in CI (E2E_ADMIN_EMAIL/PASSWORD)");
test.skip(({ isMobile }) => isMobile, "runs once, on the desktop project");

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  // Fill the form only once the page's JavaScript has loaded; typing earlier can race hydration.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function newPage(browser: Browser) {
  return (await browser.newContext()).newPage();
}

test("admin pages redirect to the login page when signed out", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fproducts$/);
});

test("a forged session cookie is rejected by requireAdmin (not just the proxy)", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: "af_session", value: "forged.token.value", url: baseURL! }]);
  await page.goto("/admin/account");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("a wrong password shows a generic error", async ({ page }) => {
  await signIn(page, EMAIL!, "definitely-not-it");
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});

test("too many failures lock the email out", async ({ page }, testInfo) => {
  // A fresh email per attempt: in serial mode a retry re-runs this test, and the previous
  // attempt's lockout would still be in force for the same address.
  const victim = `nobody-lockout-${testInfo.retry}-${Date.now()}@example.com`;
  for (let i = 0; i < 5; i++) {
    await signIn(page, victim, `wrong-${i}`);
    // toHaveText reports what the form actually said if this ever fails.
    await expect(loginMessage(page), `attempt ${i + 1}`).toHaveText("Invalid email or password.");
  }
  await signIn(page, victim, "wrong-again");
  await expect(loginMessage(page)).toHaveText(/Too many attempts/);
});

test("first login forces a password change and logs out other sessions", async ({
  page,
  browser,
}) => {
  // A second device signed in before the change.
  const other = await newPage(browser);
  await signIn(other, EMAIL!, INITIAL!);
  await expect(other).toHaveURL(/\/admin\/account\/password$/);

  await signIn(page, EMAIL!, INITIAL!);
  await expect(page).toHaveURL(/\/admin\/account\/password$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set a new password");

  // Other admin pages are blocked until the password is changed.
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/admin\/account\/password$/);

  // Rules are enforced.
  await page.getByLabel("Current password").fill(INITIAL!);
  await page.getByLabel("New password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm new password").fill("password123");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("too easy to guess").first()).toBeVisible();

  await page.getByLabel("Current password").fill(INITIAL!);
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dashboard");

  // The other device's session was invalidated (sessionVersion bumped).
  await other.goto("/admin");
  await expect(other).toHaveURL(/\/admin\/login/);
});

test("logout, then sign in with the new password", async ({ page }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("button", { name: "Log out" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);

  // The old password no longer works.
  await signIn(page, EMAIL!, INITIAL!);
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});

test("admin pages are noindex and never cached", async ({ page }) => {
  const response = await page.goto("/admin/login");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  expect(response?.headers()["cache-control"]).toContain("no-store");
});

// --- Milestone 7b: settings and homepage editor. Non-destructive: invalid input is rejected,
// and valid saves re-save the current values. ---------------------------------------------------

test("settings tabs reject bad input and save valid values", async ({ page }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/settings/contact");
  await expect(page.getByRole("link", { name: "Contact", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const number = page.getByLabel("WhatsApp number");
  const original = await number.inputValue();
  await number.fill("12345");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Use a full number/).first()).toBeVisible();
  // A failed save keeps what was typed.
  await expect(number).toHaveValue("12345");

  await number.fill(original);
  await expect(page.getByRole("link", { name: /Test link/ })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\d+/,
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Settings saved. The website is updated.").first()).toBeVisible();

  await page.goto("/admin/settings/location");
  const map = page.getByLabel("Map embed");
  await map.fill("https://evil.example/embed");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/Paste the embed link from Google Maps/).first()).toBeVisible();
});

test("homepage editor shows the slider, sets the banner place and validates new banners", async ({
  page,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/); // the session cookie is set before navigating on
  await page.goto("/admin/homepage");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Homepage");

  // ADR-141: no page-heading form; the slider is a list of 2:1 slides (uploads need R2, so not
  // exercised here).
  await expect(page.getByLabel("Heading", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Slider" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose photos" })).toBeVisible();

  // Banner place saves on click; put it back at the bottom afterwards.
  // Click the visible labels: the radios themselves are visually hidden.
  await page.getByText("Under the categories", { exact: true }).click();
  await expect(page.getByText("Banners now show under the categories.").first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "Under the categories" })).toBeChecked();
  await page.getByText("Near the bottom", { exact: true }).click();
  await expect(page.getByText(/Banners now show near the bottom/).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "Near the bottom" })).toBeChecked();

  await page.getByRole("link", { name: "New banner" }).click();
  await expect(page).toHaveURL(/\/admin\/homepage\/banners\/new$/);
  await page.getByLabel("Image description").fill("A sofa");
  await page.getByRole("button", { name: "Create banner" }).click();
  await expect(page.getByText("Choose an image for the banner.").first()).toBeVisible();
});

// --- Milestone 7c: categories. Creates a throwaway category on the CI database and removes it. --

test("categories: create, show on the site, guard delete, then delete", async ({ page }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/categories/new");
  await page.getByLabel("Name", { exact: true }).fill("E2E Lounge Chairs");
  // Keep it off the homepage: home.spec counts the tiles in a parallel worker.
  await page.getByLabel("Show on the homepage").uncheck();
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page).toHaveURL(/\/admin\/categories$/);
  await expect(page.getByText("/categories/e2e-lounge-chairs")).toBeVisible();

  // A duplicate web address is rejected and the form keeps what was typed.
  await page.goto("/admin/categories/new");
  await page.getByLabel("Name", { exact: true }).fill("E2E Lounge Chairs");
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByText(/already uses this web address/).first()).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("E2E Lounge Chairs");

  // It's live on the public site straight away (cache revalidated).
  await page.goto("/categories/e2e-lounge-chairs");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Lounge Chairs");

  // Categories with products can't be deleted: they link to their products instead.
  await page.goto("/admin/categories");
  const sofas = page.getByRole("listitem").filter({ hasText: "/categories/sofas" });
  await expect(sofas.getByRole("link", { name: "View products" })).toBeVisible();
  await expect(sofas.getByRole("button", { name: "Delete" })).toHaveCount(0);

  const item = page.getByRole("listitem").filter({ hasText: "/categories/e2e-lounge-chairs" });
  await item.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Category deleted.").first()).toBeVisible();
  await expect(page.getByText("/categories/e2e-lounge-chairs")).toHaveCount(0);
});

// --- Milestone 7d: products. Creates throwaway products on the CI database and removes them. ---

test("products: create a draft, publish it, duplicate and delete", async ({ page, browser }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/products/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Title", { exact: true }).fill("E2E Walnut Bench");
  // Curtains, not Sofas: other e2e files count Sofas and run in parallel with this one.
  await page.getByLabel("Category").selectOption({ label: "Curtains" });
  await page.getByLabel("SEO description").fill("A bench made for e2e tests.");
  await page.getByLabel("Regular price (৳)").fill("20000");
  await page.getByLabel("Discount price (৳, optional)").fill("25000");
  await expect(page.getByText("Shown on the website as")).toBeVisible();
  await page.getByRole("button", { name: "Save product" }).click();
  // Server validation: the discount must be lower; the form keeps what was typed.
  await expect(page.getByText(/must be lower than the regular price/).first()).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("E2E Walnut Bench");

  await page.getByLabel("Discount price (৳, optional)").fill("18000");
  await page.getByRole("button", { name: "Add specification" }).click();
  await page.getByLabel("Label of specification 1").fill("Fabric");
  await page.getByLabel("Value of “Fabric”").fill("Solid walnut");
  await page.getByRole("button", { name: "Save product" }).click();
  // ADR-136: saving a new product opens its edit page with the photo upload ready and focused.
  await expect(page).toHaveURL(/\/admin\/products\/\d+\?added=1$/);
  await expect(shown(page.getByText("Product created.")).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Photos" })).toBeVisible();
  await expect(page.getByText("Saved. Now add the photos.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose photos" })).toBeFocused();

  // A draft isn't public.
  const editUrl = page.url().replace(/\?.*$/, "");
  await page.goto("/products/e2e-walnut-bench");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  // …but the signed-in admin can preview it (F1.2), marked noindex.
  await page.goto("/products/e2e-walnut-bench?preview=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Walnut Bench");
  await expect(page.getByText("Only you can see this")).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  // Anyone else gets not-found, even with ?preview=1.
  const visitor = await newPage(browser);
  await visitor.goto("/products/e2e-walnut-bench?preview=1");
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  await visitor.context().close();

  await page.goto(editUrl);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Status").selectOption("PUBLISHED");
  // ADR-102: any YouTube link is reduced to its ID; the page plays it only after a tap.
  await page.getByLabel("YouTube video (optional)").fill("https://youtu.be/dQw4w9WgXcQ?si=e2e");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(shown(page.getByText("Product saved.")).first()).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/products$/);
  await page.goto("/products/e2e-walnut-bench");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Walnut Bench");
  await expect(page.getByText("Solid walnut")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Watch it" })).toBeVisible();
  await expect(page.locator("iframe[src*='youtube']")).toHaveCount(0);
  await page.getByRole("button", { name: "Play video: E2E Walnut Bench" }).click();
  await expect(
    page.locator("iframe[src*='youtube-nocookie.com/embed/dQw4w9WgXcQ']"),
  ).toBeAttached();

  // ADR-103: price options. Cards show "From" the cheapest; chips change the price and message.
  await page.goto(editUrl);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Options").check();
  await page.getByLabel("Name of option 1").fill("Single");
  await page.getByLabel("Price of “Single” (৳)").fill("20000");
  await page.getByLabel("Name of option 2").fill("Pair");
  await page.getByLabel("Price of “Pair” (৳)").fill("36000");
  await page.getByLabel("Sale price of “Pair” (৳, optional)").fill("34000");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(shown(page.getByText("Product saved.")).first()).toBeVisible();
  await page.goto("/products/e2e-walnut-bench");
  await expect(page.getByRole("group", { name: "Choose an option" })).toBeVisible();
  await expect(page.locator("main").getByText("৳ 20,000").first()).toBeVisible();
  await page.getByText("Pair", { exact: true }).click();
  await expect(page.locator("main").getByText("৳ 34,000").first()).toBeVisible();
  const whatsapp = page.getByRole("link", { name: /Message on WhatsApp/ }).first();
  await expect(whatsapp).toHaveAttribute("href", /Pair/);

  // The list's status switch unpublishes and republishes without opening the form (ADR-056).
  await page.goto("/admin/products?q=E2E+Walnut");
  await page.waitForLoadState("networkidle");
  const statusSwitch = shown(page.getByRole("switch", { name: "Published: “E2E Walnut Bench”" }));
  await expect(statusSwitch).toHaveAttribute("aria-checked", "true");
  await statusSwitch.click();
  await expect(shown(page.getByText("Product moved to drafts.")).first()).toBeVisible();
  await expect(statusSwitch).toHaveAttribute("aria-checked", "false");
  await page.goto("/products/e2e-walnut-bench");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that page");
  await page.goto("/admin/products?q=E2E+Walnut");
  await page.waitForLoadState("networkidle");
  await statusSwitch.click();
  await expect(shown(page.getByText("Product published.")).first()).toBeVisible();
  await expect(statusSwitch).toHaveAttribute("aria-checked", "true");

  // Filter the list, duplicate, then delete both.
  await page.getByRole("button", { name: "Duplicate “E2E Walnut Bench”" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/\d+$/);
  await expect(shown(page.getByLabel("Title", { exact: true }))).toHaveValue(
    "E2E Walnut Bench (copy)",
  );
  await expect(shown(page.getByLabel("Status"))).toHaveValue("DRAFT");

  await page.goto("/admin/products?q=E2E+Walnut");
  for (const title of ["E2E Walnut Bench (copy)", "E2E Walnut Bench"]) {
    const row = page.getByRole("listitem").filter({ hasText: title }).first();
    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Product deleted.").first()).toBeVisible();
  }
  await expect(page.getByText("No products match these filters.")).toBeVisible();
});

// --- Milestone 7e: Journal. Creates a throwaway post on the CI database and removes it. --------

test("journal: write a draft, publish it, then delete it", async ({ page }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/blog/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Title", { exact: true }).fill("E2E Caring for Rattan");
  await page.getByLabel("Excerpt").fill("A short e2e post.");
  await page.getByLabel("Content", { exact: true }).fill("## Dust weekly\n\nUse a soft brush.");
  await expect(page.getByLabel("Author")).not.toHaveValue("");
  await page.getByLabel("Publish date").fill("2999-01-01");
  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page.getByText("The publish date can't be in the future.").first()).toBeVisible();

  await page.getByLabel("Publish date").fill("");
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("heading", { name: "Dust weekly" })).toBeVisible();
  await page.getByRole("tab", { name: "Write" }).click();
  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/admin\/blog\/\d+$/);

  await page.waitForLoadState("networkidle");
  await shown(page.getByLabel("Status")).selectOption("PUBLISHED");
  await page.getByRole("button", { name: "Save post" }).click();
  await expect(page.getByText("Post saved.").first()).toBeVisible();

  await page.goto("/blog/e2e-caring-for-rattan");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Caring for Rattan");

  // The Journal list has no search (ADR-093): pick the post's own row.
  await page.goto("/admin/blog");
  const postRow = page.getByRole("listitem").filter({ hasText: "E2E Caring for Rattan" }).first();
  await postRow.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Post deleted.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Caring for Rattan" })).toHaveCount(0);
});

// --- ADR-040: dashboard KPIs and the Meta Pixel setting. ----------------------------------------

test("dashboard shows visitor KPIs; the Pixel ID is validated and loads the pixel", async ({
  page,
  browser,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Visitors & inquiries" })).toBeVisible();
  await page.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/\/admin\?range=7$/);
  await expect(shown(page.getByRole("link", { name: "7 days" }))).toHaveAttribute(
    "aria-current",
    "page",
  );
  // ADR-079: Dhaka calendar days.
  for (const [name, range, comparison] of [
    ["Today", "today", "same time yesterday"],
    ["Yesterday", "yesterday", "the day before"],
  ] as const) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin\\?range=${range}$`));
    await expect(shown(page.getByRole("link", { name, exact: true }))).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByText(`vs ${comparison}`).first()).toBeVisible();
  }

  await page.goto("/admin/settings/tracking");
  await page.waitForLoadState("networkidle");
  const pixel = page.getByLabel("Pixel ID");
  await pixel.fill("<script>fbq('init','1')</script>");
  await page.getByRole("button", { name: /save/i }).click();
  await expect(page.getByText(/Enter only the Pixel ID/).first()).toBeVisible();

  await pixel.fill("1234 5678 9012 345");
  await page.getByRole("button", { name: /save/i }).click();
  await expect(page.getByText("Settings saved. The website is updated.").first()).toBeVisible();

  // A visitor (no admin session) gets the pixel stub with the configured ID.
  const visitor = await newPage(browser);
  await visitor.route("https://connect.facebook.net/**", (route) => route.abort());
  await visitor.goto("/");
  await expect
    .poll(() => visitor.evaluate(() => JSON.stringify(window.fbq?.queue ?? [])))
    .toContain("123456789012345");
  await visitor.close();

  await page.goto("/admin/settings/tracking");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Pixel ID").fill("");
  await page.getByRole("button", { name: /save/i }).click();
  await expect(page.getByText("Settings saved. The website is updated.").first()).toBeVisible();
});

// --- ADR-046: delivery challan. Built in the browser, printed, then cleared; nothing is stored. ---

test("showroom: PIN lock, then log a customer in the admin and from a phone (ADR-116, ADR-143)", async ({
  page,
  context,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/showroom");
  // No visible title (ADR-109): the h1 is for screen readers; the page opens on the cards.
  await expect(page.getByRole("heading", { level: 1, name: "Showroom" })).toBeAttached();
  // ADR-143: the report is locked until a Showroom PIN is set (fresh CI database) and entered.
  await expect(page.getByRole("heading", { name: "Set a Showroom PIN first" })).toBeVisible();
  await page.getByRole("link", { name: "Set the PIN" }).click();
  await expect(page).toHaveURL(/\/admin\/settings#showroom-pin$/);
  await page.getByLabel("Your admin password").fill(NEW_PASSWORD);
  await page.getByLabel("New PIN", { exact: true }).fill(SHOWROOM_PIN);
  await page.getByLabel("Confirm new PIN").fill(SHOWROOM_PIN);
  await page.getByRole("button", { name: "Set PIN" }).click();
  await expect(shown(page.getByText(/^Showroom PIN saved\./)).first()).toBeVisible();

  // Setting it unlocked this browser. Lock it: the report and its CSV are refused until the PIN.
  await page.goto("/admin/showroom");
  await page.getByRole("button", { name: "Lock now" }).click();
  await expect(page.getByRole("heading", { name: "Showroom is locked" })).toBeVisible();
  expect((await page.request.get("/admin/showroom/leads.csv")).status()).toBe(403);
  await page.getByLabel("PIN", { exact: true }).fill("246802");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That PIN is incorrect.").first()).toBeVisible();
  await page.getByLabel("PIN", { exact: true }).fill(SHOWROOM_PIN);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("button", { name: "Lock now" })).toBeVisible();
  expect((await page.request.get("/admin/showroom/leads.csv")).status()).toBe(200);
  await page.waitForLoadState("networkidle");

  // The admin form: salesman, status, the status's questions, Submit.
  await page.getByRole("button", { name: /^Log customer for / }).click();
  const sheet = page.getByRole("dialog", { name: "Log a customer" });
  await expect(sheet).toBeVisible();
  await sheet
    .getByLabel(/Type the salesman's name|Not in the list\? Type the name/)
    .fill("E2E Lead Man");
  await sheet.getByRole("button", { name: "Lost", exact: true }).click();
  await sheet.getByRole("button", { name: "Submit" }).click();
  await expect(sheet.getByText("Pick why the sale was lost")).toBeVisible();
  await sheet.getByRole("button", { name: "Price too high" }).click();
  await sheet.getByRole("button", { name: "Sofa", exact: true }).click();
  await sheet.getByRole("button", { name: "Submit" }).click();
  await expect(shown(page.getByText("Customer logged for E2E Lead Man.")).first()).toBeVisible();
  await expect(sheet).toBeHidden();

  // One lead = one customer for that salesman that day.
  const customers = page.getByRole("list", { name: /^Customers on / });
  await expect(customers.getByText("Price too high · came for Sofa")).toBeVisible();
  const day = page.getByRole("list", { name: /^Salesmen on / });
  await expect(day.getByRole("listitem").filter({ hasText: "E2E Lead Man" })).toContainText("1");

  // Connect a phone: add the salesman, make a one-time code, type it in the app.
  await page.getByLabel("New salesman's name").fill("E2E Phone Man");
  await page.getByRole("button", { name: "Add salesman" }).click();
  await expect(shown(page.getByText(/^E2E Phone Man added\./)).first()).toBeVisible();
  await page.getByRole("button", { name: "Connect a phone for E2E Phone Man" }).click();
  const codeText = await page.getByText(/^\d{3} \d{3}$/).textContent();
  const code = (codeText ?? "").replace(/\s/g, "");
  expect(code).toMatch(/^\d{6}$/);

  const phone = await context.newPage();
  await phone.goto("/lead");
  await phone.getByLabel("Code").fill(code);
  await phone.getByRole("button", { name: "Connect this phone" }).click();
  await expect(phone.getByText("Lead status")).toBeVisible();
  await expect(phone.getByText("E2E Phone Man")).toBeVisible();
  // Three statuses only (ADR-150).
  await expect(phone.getByRole("group", { name: /Lead status/ }).getByRole("button")).toHaveText([
    "Sold",
    "Follow-up",
    "Lost",
  ]);
  await phone.getByRole("button", { name: "Sold", exact: true }).click();
  // Sold asks for the customer, optional amount and advance, and the products bought (ADR-144, ADR-154).
  await phone.getByLabel("Name", { exact: true }).fill("E2E Buyer");
  await phone.getByLabel("Mobile number").fill("+880 1712-345678");
  await phone.getByLabel("Amount (৳)").fill("45000");
  await phone.getByLabel("Advance (৳)", { exact: true }).fill("10000");
  await expect(phone.getByRole("button", { name: "Submit" })).toHaveCount(0);
  await phone.getByRole("button", { name: "Cushion", exact: true }).click();
  await phone.getByRole("button", { name: "Submit" }).click();
  // Sent: the status pill goes back to ready (ADR-123).
  await expect(phone.getByRole("status")).toHaveText("Ready for the next customer");
  await expect(phone.getByText(/^1 customer today$/)).toBeVisible();

  // The same code can't connect a second phone.
  const second = await context.browser()!.newContext();
  const other = await second.newPage();
  await other.goto(new URL("/lead", page.url()).toString());
  await other.getByLabel("Code").fill(code);
  await other.getByRole("button", { name: "Connect this phone" }).click();
  await expect(other.getByText(/wrong or has expired/)).toBeVisible();
  await second.close();

  // The phone's customer is on the day; removing the salesman disconnects the phone.
  await page.reload();
  await expect(
    page
      .getByRole("list", { name: /^Salesmen on / })
      .getByRole("listitem")
      .filter({ hasText: "E2E Phone Man" }),
  ).toContainText("1 sold");
  await expect(page.getByRole("list", { name: /^Customers on / })).toContainText(
    "E2E Buyer · 01712345678 · ৳ 45,000 · advance ৳ 10,000 · Cushion",
  );
  await expect(page.getByText("৳ 45,000").first()).toBeVisible();
  await expect(page.getByText("advance ৳ 10,000").first()).toBeVisible();
  await page.getByRole("button", { name: "Remove E2E Phone Man", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Remove E2E Phone Man?" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(shown(page.getByText("E2E Phone Man removed.")).first()).toBeVisible();
  await phone.reload();
  await expect(phone.getByText("This phone was disconnected.", { exact: false })).toBeVisible();
  await phone.close();

  // Clean up: delete both customers.
  for (const salesman of ["E2E Phone Man", "E2E Lead Man"]) {
    await page
      .getByRole("list", { name: /^Customers on / })
      .getByRole("button", { name: new RegExp(`^Delete .* customer of ${salesman} at `) })
      .click();
    await page
      .getByRole("dialog", { name: "Delete this customer?" })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(shown(page.getByText("Customer deleted.")).first()).toBeVisible();
  }
});

test("reviews: a customer's review waits for approval, then shows on the site (ADR-104)", async ({
  page,
}) => {
  // Submit, approve, then check two public pages: longer than the default 30 s.
  test.setTimeout(90_000);
  const message = `E2E review ${Date.now()}: the sofa is wonderful and the delivery was on time.`;
  await page.goto("/review");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // The radio is visually hidden under its star; force the click through to the label.
  await page.getByRole("radio", { name: /^5 stars/ }).check({ force: true });
  await page.getByLabel("Your name").fill("E2E Customer");
  const product = page.getByLabel("Which piece? (optional)");
  const productTitle = (await product.locator("optgroup option").first().textContent())?.trim();
  await product.selectOption({ index: 1 });
  await page.getByLabel("Your review").fill(message);
  // A person needs a few seconds; faster sends are treated as bots (MIN_FILL_MS).
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Share my review" }).click();
  await expect(page.getByRole("heading", { name: "Thank you!" })).toBeVisible();

  // Not public until approved.
  await page.goto("/reviews");
  await expect(page.getByText(message)).toHaveCount(0);

  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/reviews?status=pending");
  const row = page.getByRole("listitem").filter({ hasText: message });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Approve review by E2E Customer" }).click();
  await expect(
    shown(page.getByText("Review approved. It's on the website now.")).first(),
  ).toBeVisible();

  await page.goto("/reviews");
  const card = page.locator("figure").filter({ hasText: message });
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: productTitle }).click();
  await expect(page.getByRole("heading", { name: "Reviews", level: 2 })).toBeVisible();
  // Next keeps the previous page (/reviews) hidden in the DOM; look only in this page's section.
  await expect(page.locator("#reviews").getByText(message)).toBeVisible();

  // Clean up so the homepage and later runs start empty.
  await page.goto("/admin/reviews?status=approved");
  const approved = page.getByRole("listitem").filter({ hasText: message });
  await approved.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(shown(page.getByText("Review deleted.")).first()).toBeVisible();
});

test("challan: fill, preview, print only the sheet, keep the form, clear on demand", async ({
  page,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/challan");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delivery challan");
  await page.waitForLoadState("networkidle");

  // Printing with an empty form explains what's missing instead.
  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => {
      (window as unknown as { printed: number }).printed++;
    };
  });
  await page.getByRole("button", { name: "Print challan" }).click();
  // ADR-128: the error sits under the field itself.
  await expect(page.getByText("Enter the customer's name.")).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("E2E Customer");
  await page.getByLabel("Phone").fill("01711-223344");
  await page.getByLabel("Delivery address").fill("House 12, Uttara, Dhaka");
  await page.getByLabel("Item 1").fill("Signature L-Shape Sofa");
  await page.getByLabel("Qty").fill("2");
  await page.getByLabel("Salesman").fill("E2E Salesman");

  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByText("E2E Customer")).toBeVisible();
  await expect(preview.getByText("Signature L-Shape Sofa")).toBeVisible();
  await expect(preview.getByText(/^Email: /)).toBeVisible();
  // ADR-098: Challan | Gate Pass switch sets the printed title; items have a unit.
  await expect(preview.getByRole("heading", { name: "Delivery Challan" })).toBeVisible();
  await page.getByLabel("Unit").selectOption("set");
  await expect(preview.getByRole("cell", { name: "set", exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Gate Pass" }).click();
  await expect(preview.getByRole("heading", { name: "Gate Pass" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print gate pass" })).toBeVisible();
  await page.getByRole("button", { name: "Challan", exact: true }).click();

  // Driver details are optional (ADR-066): off by default, printed under the items when on.
  await expect(preview.getByText("Driver & vehicle")).toHaveCount(0);
  await page.getByLabel("Print driver details under the items").check();
  await page.getByLabel("Driver name").fill("E2E Driver");
  await page.getByLabel("Vehicle number").fill("Dhaka Metro-Ta 11-2233");
  await expect(preview.getByText("Driver & vehicle")).toBeVisible();
  await expect(preview.getByText("E2E Driver")).toBeVisible();
  await expect(preview.getByText("Dhaka Metro-Ta 11-2233")).toBeVisible();

  // In print, only the portalled sheet is shown (the admin chrome is hidden).
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#challan-print-root")).toBeVisible();
  await expect(page.locator("#challan-print-root").getByText("E2E Customer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print challan" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("button", { name: "Print challan" }).click();
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  // Printing keeps the form (ADR-073); only Clear empties it.
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("E2E Customer");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
  await expect(preview.getByText("E2E Customer")).toHaveCount(0);
});

// --- ADR-128: Next keeps a page you leave alive but hidden. Visiting the invoice and then the
// challan once left both print copies in <body>, and each hid the other: a blank print.
test("print sheets: one print copy after moving between invoice and challan", async ({ page }) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/invoice");
  await page.waitForLoadState("networkidle");
  for (const [link, root] of [
    ["Challan", "#challan-print-root"],
    ["Invoice", "#invoice-print-root"],
    ["Challan", "#challan-print-root"],
  ] as const) {
    await page.getByRole("link", { name: link, exact: true }).first().click();
    await expect(page.locator("body > .print-root")).toHaveCount(1);
    await expect(page.locator(root)).toHaveCount(1);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(root)).toBeVisible();
    await expect(page.locator(root + " .challan-sheet")).toBeVisible();
    await page.emulateMedia({ media: "screen" });
  }
});

// --- ADR-067: invoice. Same flow as the challan: built in the browser, printed, then cleared. ---

test("invoice: items × prices, discount and advance, print only the sheet, keep the form", async ({
  page,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/invoice");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invoice");
  await page.waitForLoadState("networkidle");

  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => {
      (window as unknown as { printed: number }).printed++;
    };
  });
  await page.getByRole("button", { name: "Print invoice" }).click();
  // ADR-128: the error sits under the field itself.
  await expect(page.getByText("Enter the customer's name.")).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("E2E Invoice Customer");
  await page.getByLabel("Item 1").fill("Mk-1 Fabrics");
  await page.getByLabel("Qty").fill("27");
  await page.getByLabel("Unit", { exact: true }).selectOption("yds");
  await page.getByLabel("Unit price (৳)").fill("1500");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item 2").fill("Curtain Making");
  await page.getByLabel("Qty").nth(1).fill("2.5");
  await page.getByLabel("Unit price (৳)").nth(1).fill("80");
  await page.getByLabel("Discount (৳, optional)").fill("500");
  await page.getByLabel("Advance paid (৳, optional)").fill("10,000");
  await page.getByLabel("Invoice no. (optional)").fill("INV-1");
  // Digits only, padded to 6 digits when the field is left (ADR-082).
  await page.getByLabel("Invoice no. (optional)").blur();
  await expect(page.getByLabel("Invoice no. (optional)")).toHaveValue("000001");

  // 27 × 1500 = 40,500; 2.5 × 80 = 200; subtotal 40,700 − 500 − 10,000 = 30,200 due.
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(preview.getByText("E2E Invoice Customer")).toBeVisible();
  await expect(preview.getByText("000001")).toBeVisible();
  await expect(preview.getByText("40,500", { exact: true })).toBeVisible();
  await expect(preview.getByText("৳ 40,700")).toBeVisible();
  await expect(preview.getByText("৳ 30,200")).toBeVisible();
  await expect(preview.getByText(/^Email: /)).toBeVisible();

  // ADR-084: "Name: …" (label then value) and the salesman under the authorised signature.
  await expect(preview.getByText("Name:", { exact: true })).toBeVisible();
  // ADR-088: name, phone and date share the customer line.
  await expect(preview.getByText("Date:", { exact: true })).toBeVisible();
  await page.getByLabel("Salesman (optional)").fill("E2E Salesman");
  const signature = preview.locator("[data-invoice-signature]");
  await expect(signature.getByText("E2E Salesman")).toBeVisible();

  // ADR-081: advance payment method, signature side/position and optional terms.
  await page.getByLabel("Advance paid by (optional)").selectOption("cash");
  await expect(preview.getByText("Advance paid (Cash)")).toBeVisible();
  // ADR-086: a re-advance with its date and method, deducted from the amount due.
  await page.getByRole("button", { name: "Add re-advance" }).click();
  await page.getByLabel("Re-advance 1 (৳)").fill("5,000");
  await page.getByLabel("Paid on").fill("2026-11-25");
  await page.getByLabel("Paid by (optional)", { exact: true }).selectOption("bank");
  await expect(preview.getByText("Re-advance (Bank, 25 Nov 2026)")).toBeVisible();
  await expect(preview.getByText("৳ 25,200")).toBeVisible();
  await page.getByRole("button", { name: "Remove re-advance 1" }).click();
  await expect(preview.getByText("৳ 30,200")).toBeVisible();
  await expect(preview.getByText("Terms & Conditions")).toHaveCount(0);
  await page.getByLabel(/^No Return or Exchange:/).check();
  await expect(preview.getByText("Terms & Conditions")).toBeVisible();
  await expect(preview.getByText("All sales are final.", { exact: false })).toBeVisible();
  // ADR-082: the bottom signature moves up and down in 2 mm steps (space below it).
  await page.getByLabel("Signature position").selectOption("bottom");
  const signatureHeight = page.getByRole("group", { name: "Signature height" });
  await expect(signatureHeight.getByRole("button", { name: "Move down" })).toBeDisabled();
  await signatureHeight.getByRole("button", { name: "Move up" }).click();
  await signatureHeight.getByRole("button", { name: "Move up" }).click();
  await expect(signatureHeight.getByText("4 mm up")).toBeVisible();
  await expect(preview.locator("[data-invoice-signature-slot]")).toHaveAttribute(
    "style",
    /margin-bottom: 4mm/,
  );
  await signatureHeight.getByRole("button", { name: "Move down" }).click();
  await expect(signatureHeight.getByText("2 mm up")).toBeVisible();
  // ADR-083: the terms move down (more space above them) and back up the same way.
  const termsPosition = page.getByRole("group", { name: "Terms position" });
  await expect(termsPosition.getByRole("button", { name: "Move up" })).toBeDisabled();
  await termsPosition.getByRole("button", { name: "Move down" }).click();
  await expect(termsPosition.getByText("2 mm down")).toBeVisible();
  // The extra space is an inline calc() margin; browsers may rewrite its mm as px, so only check
  // that it's applied (the amount is shown above as "2 mm down").
  await expect(preview.locator("[data-invoice-terms]")).toHaveAttribute(
    "style",
    /margin-top: calc\(/,
  );
  await page.getByLabel("Signature side").selectOption("right");
  await page.getByLabel("Signature position").selectOption("up");
  await expect(preview.locator("div.justify-end > [data-invoice-signature]")).toHaveCount(1);
  await expect(preview.getByText("Visit our website:")).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#invoice-print-root")).toBeVisible();
  await expect(page.locator("#invoice-print-root").getByText("E2E Invoice Customer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print invoice" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("button", { name: "Print invoice" }).click();
  // Printing opens the print dialog straight away, then saves (ADR-111; ADR-094 saved first).
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed))
    .toBe(1);
  // The button stays disabled until the save is done.
  await expect(page.getByRole("button", { name: "Print invoice" })).toBeEnabled();
  // Printing keeps the form (ADR-073); only Clear empties it.
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("E2E Invoice Customer");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");

  // ADR-094 to 096: the header counts this and last month's invoices; the 4th of the seven dots
  // opens a search (number, name or phone) that loads the latest match (no list).
  await expect(page.locator('dl[aria-label="Invoices"]')).toContainText("This month");
  await page.getByRole("button", { name: "Saved invoices" }).click();
  const finder = page.getByRole("dialog", { name: "Find a saved invoice" });
  const findField = finder.getByLabel("Invoice number, customer name or phone");
  await findField.fill("999999");
  await finder.getByRole("button", { name: "Find" }).click();
  await expect(finder.getByText("No saved invoice found.")).toBeVisible();
  await findField.fill("E2E Invoice Cust");
  await finder.getByRole("button", { name: "Find" }).click();
  await expect(finder).toBeHidden();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("E2E Invoice Customer");
  await expect(page.getByLabel("Item 2")).toHaveValue("Curtain Making");
  await expect(page.getByText("Reopened from saved invoices.")).toBeVisible();
});

// --- ADR-077: 15 ordinary items fit one A4 page; Print measures the sheet and blocks an overflow. ---

test("invoice: 15 items print on one page, an overfull sheet is stopped at Print", async ({
  page,
}) => {
  await signIn(page, EMAIL!, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/invoice");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => {
      (window as unknown as { printed: number }).printed++;
    };
  });
  const printed = () => page.evaluate(() => (window as unknown as { printed: number }).printed);
  const overflow = page.getByText("Too much for one A4 page", { exact: false });

  await page.getByLabel("Name", { exact: true }).fill("E2E Fifteen Items");
  await page.getByLabel("Phone (optional)").fill("01711111111");
  await page.getByLabel("Address (optional)").fill("House 12, Road 3, Sector 10, Uttara, Dhaka");
  await page.getByLabel("Discount (৳, optional)").fill("500");
  await page.getByLabel("Advance paid (৳, optional)").fill("10000");
  // The signature is on the right by default (ADR-087); Auto moves only a left one up (ADR-081).
  await expect(page.getByLabel("Signature side")).toHaveValue("right");
  await page.getByLabel("Signature side").selectOption("left");
  for (let i = 0; i < 15; i++) {
    if (i > 0) await page.getByRole("button", { name: "Add item" }).click();
    await page
      .getByLabel(`Item ${i + 1}`, { exact: true })
      .fill(`Solid wood dining chair ${i + 1}`);
    await page.getByLabel("Unit price (৳)").nth(i).fill("12500");
  }
  // No item limit (ADR-085): the one-page check decides, not a fixed count.
  await expect(page.getByRole("button", { name: "Add item" })).toBeEnabled();

  // The 11th row used to trigger the warning; 15 ordinary rows now fit, with the signature at
  // the bottom of the page.
  const preview = page.getByRole("region", { name: "Preview" });
  const signatureBesideTotals = preview.locator(
    "div:has(> [data-invoice-totals]) > [data-invoice-signature]",
  );
  await expect(overflow).toHaveCount(0);
  await expect(preview.locator("[data-invoice-signature]")).toHaveCount(1);
  await expect(signatureBesideTotals).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  // Print saves first (ADR-094), so the print call comes a moment later.
  await expect.poll(printed).toBe(1);

  // Wrapping descriptions fill the page: as soon as the signature no longer fits at the bottom
  // it moves beside the totals (ADR-080), before any warning, and the invoice still prints.
  // How many rows that takes depends on fonts and letterhead details, so wrap them one by one.
  const settle = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  let wrapped = 0;
  while (wrapped < 15 && (await signatureBesideTotals.count()) === 0) {
    await page
      .getByLabel(`Item ${wrapped + 1}`, { exact: true })
      .fill(
        `Solid wood dining chair ${wrapped + 1}, hand-carved back, walnut finish, premium fabric seat`,
      );
    wrapped++;
    await settle();
  }
  await expect(signatureBesideTotals).toHaveCount(1);
  await expect(overflow).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  // Print saves first (ADR-094), so the print call comes a moment later.
  await expect.poll(printed).toBe(2);

  // Descriptions long enough to wrap onto several lines overflow the page: Print warns instead.
  for (let i = 0; i < 15; i++) {
    await page
      .getByLabel(`Item ${i + 1}`, { exact: true })
      .fill(
        `Solid wood dining chair ${i + 1}, hand-carved back, walnut finish, premium fabric seat`,
      );
  }
  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect(overflow).toBeVisible();
  expect(await printed()).toBe(2);
});
