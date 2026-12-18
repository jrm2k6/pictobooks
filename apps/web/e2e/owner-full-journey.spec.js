import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  LOCAL_API_URL,
  applyLocalMigrations,
  assertAllImagesLoaded,
  createEphemeralClerkTestUser,
  createSamplePngFiles,
  deleteClerkTestUser,
  deliverSignedStripeCheckoutWebhook,
  fillStripeTestCheckout,
  hasStripeTestConfig,
  isLocalWorkerReachable,
} from "./helpers/e2e-helpers.js";

const configuredTestEmail = (process.env.TEST_USER_EMAIL ?? "").trim();
const hasRealConfiguredTestEmail =
  Boolean(configuredTestEmail) &&
  configuredTestEmail !== "your-test-account@example.com";
const canUseClerkAuth =
  Boolean(process.env.CLERK_SECRET_KEY) &&
  (hasRealConfiguredTestEmail ||
    (process.env.CLERK_SECRET_KEY ?? "").startsWith("sk_test_"));

test.describe("authenticated owner full journey", () => {
  test.use({ locale: "en-US" });

  let workerAvailable = false;

  test.beforeAll(async () => {
    workerAvailable = await isLocalWorkerReachable();
    if (workerAvailable) {
      applyLocalMigrations();
    }
  });

  test("creates book, uploads & reorders 5 photos, approves pages, pays via live Stripe Test Mode, and downloads printable PDF", async ({
    page,
  }) => {
    test.skip(
      !canUseClerkAuth,
      "Set CLERK_SECRET_KEY (sk_test_*) and/or TEST_USER_EMAIL to run authenticated owner journey E2E"
    );
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run live Stripe checkout E2E"
    );
    test.setTimeout(180_000);

    // Local wrangler.local.jsonc sets PRINTABLE_PDF_ENABLED="true" for mock smoke
    // scripts, which bypasses the preview paywall in BookPreviewPage. Override
    // printablePdfEnabled to false on config + run GET responses so this E2E
    // exercises the real Stripe paywall -> webhook -> polling -> PDF unlock flow.
    await page.route(`${LOCAL_API_URL}/v1/pipeline-config`, async route => {
      const response = await route.fetch();
      const json = await response.json();
      await route.fulfill({
        response,
        json: { ...json, printablePdfEnabled: false },
      });
    });
    await page.route(
      new RegExp(
        `^${LOCAL_API_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/v1/books/[^/]+/runs/[^/?]+$`
      ),
      async route => {
        if (route.request().method() !== "GET") {
          await route.continue();
          return;
        }
        const response = await route.fetch();
        const json = await response.json();
        await route.fulfill({
          response,
          json: { ...json, printablePdfEnabled: false },
        });
      }
    );

    let ephemeralUser = null;
    const ownerEmail = hasRealConfiguredTestEmail
      ? configuredTestEmail
      : (ephemeralUser = await createEphemeralClerkTestUser()).emailAddress;

    await setupClerkTestingToken({ page });
    await page.goto("/");
    await clerk.signIn({
      page,
      emailAddress: ownerEmail,
    });

    try {
      // 1. Open bookshelf and start a new book
      await page.goto("/books");
      const newBookCta = page
        .getByRole("link", { name: /Create a book|Start a book/i })
        .first();
      await expect(newBookCta).toBeVisible({ timeout: 20_000 });
      const declineCookies = page
        .getByRole("dialog", { name: /Cookie preferences/i })
        .getByRole("button", { name: /Decline/i });
      if (await declineCookies.isVisible()) {
        await declineCookies.click();
      }
      await newBookCta.click();

      // 2. Step 1 — Book details (/books/new/details)
      await page.waitForURL(/\/books\/new\/details/, { timeout: 15_000 });
      await page.locator("#child-name").fill("Sam");
      await page.locator("#book-title").fill("Sunny Park Day");
      await page.getByRole("button", { name: /Choose photos/i }).click();

      // 3. Step 2 — Photo selection (/books/new/photos)
      await page.waitForURL(/\/books\/new\/photos/, { timeout: 15_000 });
      await page
        .locator("#photo-picker")
        .setInputFiles(createSamplePngFiles(5));
      await expect(page.getByText(/5 photos selected/i)).toBeVisible();
      const arrangeBtn = page.getByRole("button", { name: /Arrange pages/i });
      await expect(arrangeBtn).toBeEnabled();
      await arrangeBtn.click();

      // 4. Step 3 — Order pages (/books/new/order)
      await page.waitForURL(/\/books\/new\/order/, { timeout: 30_000 });
      const moveDownBtn = page
        .getByRole("button", { name: /Move .* down/i })
        .first();
      await expect(moveDownBtn).toBeVisible({ timeout: 15_000 });
      await moveDownBtn.click();

      const generateBtn = page.getByRole("button", {
        name: /Generate 5-page book/i,
      });
      await expect(generateBtn).toBeEnabled();
      await generateBtn.click();

      // 5. Step 4 — Processing (/books/new/creating) -> auto-redirects to /books/new/pages
      await page.waitForURL(/\/books\/new\/(creating|pages)/, {
        timeout: 20_000,
      });
      await page.waitForURL(/\/books\/new\/pages/, { timeout: 90_000 });

      // 6. Step 5 — Page review (/books/new/pages): verify 5 images load & bulk-approve all 5
      const reviewImages = page.locator('div[aria-label="Book pages"] img');
      await assertAllImagesLoaded(reviewImages, 5);

      await page
        .getByRole("button", { name: /Select pages to approve/i })
        .click();
      const selectableCards = page.locator(
        'div[aria-label="Select pages to approve"] button'
      );
      await expect(selectableCards).toHaveCount(5);
      for (let i = 0; i < 5; i += 1) {
        await selectableCards.nth(i).click();
      }
      await page
        .getByRole("button", { name: /Approve selected \(5\)/i })
        .click();

      const continueBtn = page.getByRole("button", { name: /^Continue/i });
      await expect(continueBtn).toBeEnabled({ timeout: 20_000 });
      await continueBtn.click();

      // 7. Step 6 — Book preview (/books/new/preview): edit dedication & unlock via Stripe
      await page.waitForURL(/\/books\/new\/preview/, { timeout: 15_000 });
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /Take a look through the book/i,
        })
      ).toBeVisible({ timeout: 15_000 });

      await page
        .locator("#preview-dedication-note")
        .fill("Made with love for Sam!");
      await page.locator("#preview-dedication-from").fill("Mom & Dad");
      const saveBtn = page.getByRole("button", { name: /Save cover & note/i });
      await saveBtn.click();
      await expect(page.getByText(/^Saved$/)).toBeVisible({ timeout: 15_000 });

      // Start direct checkout ($4.99) and capture orderId from POST /v1/books/:id/checkout
      let orderId = null;
      await page.route(
        new RegExp(
          `^${LOCAL_API_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/v1/books/[^/]+/checkout$`
        ),
        async route => {
          if (route.request().method() !== "POST") {
            await route.continue();
            return;
          }
          const response = await route.fetch();
          const json = await response.json();
          if (response.ok() && json?.orderId) {
            orderId = json.orderId;
          }
          await route.fulfill({ response, json });
        }
      );

      const unlockBtn = page.getByRole("button", {
        name: /Unlock & download 5-page PDF/i,
      });
      await expect(unlockBtn).toBeEnabled({ timeout: 15_000 });
      await unlockBtn.click();

      // Complete real Stripe Test Mode Checkout
      const { stripeSessionId } = await fillStripeTestCheckout(page, {
        email: ownerEmail,
        name: "Sam's Parent",
      });
      expect(orderId).toBeTruthy();

      // Wait for Stripe redirect back to /books/new/preview?...&checkout=success
      await page.waitForURL(
        /^http:\/\/127\.0\.0\.1:4176\/books\/new\/preview\?.*checkout=success/,
        { timeout: 60_000 }
      );

      // Deliver signed checkout.session.completed webhook to local Worker
      await deliverSignedStripeCheckoutWebhook({
        orderId,
        stripeSessionId,
        customerEmail: ownerEmail,
        customerName: "Sam's Parent",
      });

      // Wait for live polling to unlock "Download printable PDF"
      const downloadBtn = page.getByRole("button", {
        name: /Download printable PDF/i,
      });
      await expect(downloadBtn).toBeVisible({ timeout: 25_000 });
      await expect(downloadBtn).toBeEnabled({ timeout: 15_000 });

      // Click Download printable PDF and verify the downloaded PDF bytes
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 30_000 }),
        downloadBtn.click(),
      ]);
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      const pdfBytes = readFileSync(downloadPath);
      expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdfBytes.byteLength).toBeGreaterThan(1024);
    } finally {
      await clerk.signOut({ page }).catch(() => {});
      if (ephemeralUser) {
        await deleteClerkTestUser(ephemeralUser.userId);
      }
    }
  });
});
