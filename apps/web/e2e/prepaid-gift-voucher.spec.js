import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  LOCAL_API_URL,
  applyLocalMigrations,
  assertAllImagesLoaded,
  createEphemeralClerkTestUser,
  createLocalSession,
  createSamplePngBuffer,
  createSamplePngFiles,
  deleteClerkTestUser,
  deliverSignedStripeGiftVoucherWebhook,
  deliverSignedStripeRefundWebhook,
  fillStripeTestCheckout,
  hasStripeTestConfig,
  isLocalWorkerReachable,
  unauthenticatedContextOptions,
} from "./helpers/e2e-helpers.js";

const canCreateEphemeralClerkUsers = (
  process.env.CLERK_SECRET_KEY ?? ""
).startsWith("sk_test_");

async function apiRequest(
  token,
  method,
  path,
  { body, bytes, idempotencyKey, expectStatus } = {}
) {
  const headers = { Authorization: `Bearer ${token}` };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bytes) headers["Content-Type"] = "image/png";

  const response = await fetch(new URL(path, LOCAL_API_URL), {
    method,
    headers,
    body: body === undefined ? bytes : JSON.stringify(body),
  });
  const contentType = response.headers.get("content-type") ?? "";
  const parsed =
    response.status === 204
      ? null
      : contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : await response.text().catch(() => "");

  if (expectStatus !== undefined) {
    expect(response.status).toBe(expectStatus);
    return { status: response.status, body: parsed };
  }

  if (!response.ok) {
    throw new Error(
      `${method} ${path} returned ${response.status}: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`
    );
  }
  return parsed;
}

async function seedApprovedBook({ token, title, childName, photoCount }) {
  const book = await apiRequest(token, "POST", "/v1/books", {
    body: { title, childName },
    idempotencyKey: `e2e-gift-book-${randomUUID()}`,
  });
  const bookId = book.bookId;

  const sourcePhotos = Array.from({ length: photoCount }, (_, index) => {
    const bytes = createSamplePngBuffer(`${index + 1}-${randomUUID()}`);
    return {
      bytes,
      metadata: {
        contentType: "image/png",
        byteSize: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      },
    };
  });

  const run = await apiRequest(token, "POST", `/v1/books/${bookId}/runs`, {
    body: { photos: sourcePhotos.map(p => p.metadata) },
    idempotencyKey: `e2e-gift-run-${randomUUID()}`,
  });

  for (let index = 0; index < run.uploads.length; index += 1) {
    const upload = run.uploads[index];
    await apiRequest(token, "PUT", upload.uploadUrl, {
      bytes: sourcePhotos[index].bytes,
    });
  }

  await apiRequest(
    token,
    "POST",
    `/v1/books/${bookId}/runs/${run.runId}/start`,
    {
      body: {},
      idempotencyKey: `e2e-gift-start-${randomUUID()}`,
    }
  );

  let detail = null;
  let status = null;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    detail = await apiRequest(
      token,
      "GET",
      `/v1/books/${bookId}/runs/${run.runId}`
    );
    status = detail.run?.status ?? detail.status;
    if (["completed", "partially_completed", "failed"].includes(status)) break;
    await new Promise(r => setTimeout(r, 500));
  }
  if (status !== "completed") {
    throw new Error(
      `Local book run did not complete (status: ${status ?? "unknown"})`
    );
  }

  for (const page of detail.pages ?? []) {
    const candidateId =
      page.approvedCandidateId ?? page.candidates?.[0]?.candidateId;
    if (!candidateId) {
      throw new Error(`Page ${page.pageId} has no candidate to approve`);
    }
    await apiRequest(
      token,
      "POST",
      `/v1/books/${bookId}/pages/${page.pageId}/reviews`,
      {
        body: { candidateId, decision: "approved" },
        idempotencyKey: `e2e-gift-approve-${page.pageId}-${randomUUID()}`,
      }
    );
  }

  return { bookId, runId: run.runId };
}

async function disableLocalPdfBypass(page) {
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
}

test.describe("prepaid gift vouchers end-to-end", () => {
  test.describe.configure({ mode: "serial" });

  let workerAvailable = false;

  test.beforeAll(async () => {
    workerAvailable = await isLocalWorkerReachable();
    if (workerAvailable) {
      applyLocalMigrations();
    }
  });

  test("buyer buys 5-page gift, recipient claims & builds book, redeems for $0, downloads PDF, and buyer sees redeemed status", async ({
    browser,
  }) => {
    test.skip(
      !canCreateEphemeralClerkUsers,
      "Set CLERK_SECRET_KEY (sk_test_*) to run prepaid gift voucher E2E"
    );
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run prepaid gift voucher E2E"
    );
    test.setTimeout(240_000);

    const buyerUser = await createEphemeralClerkTestUser();
    const recipientUser = await createEphemeralClerkTestUser();
    const buyerContext = await browser.newContext({ locale: "en-US" });
    const recipientContext = await browser.newContext({ locale: "en-US" });
    const buyerPage = await buyerContext.newPage();
    const recipientPage = await recipientContext.newPage();

    try {
      // ── 1. Buyer signs in & buys a 5-page gift voucher ────────────────
      await setupClerkTestingToken({ page: buyerPage });
      await buyerPage.goto("/");
      await clerk.signIn({
        page: buyerPage,
        emailAddress: buyerUser.emailAddress,
      });

      await buyerPage.goto("/gift");
      await expect(
        buyerPage.getByRole("heading", {
          level: 1,
          name: /Give a personalized coloring book/i,
        })
      ).toBeVisible({ timeout: 15_000 });

      // Select 5-page tier
      await buyerPage.getByRole("button", { name: /^5 pages\b/i }).click();
      await buyerPage.locator("#gift-buyer-name").fill("Grandma Marie");
      await buyerPage.locator("#gift-recipient-name").fill("Leo");
      await buyerPage.locator("#gift-message").fill("Happy 5th birthday, Leo!");

      let voucherId = null;
      await buyerPage.route(
        `${LOCAL_API_URL}/v1/gift-vouchers/checkout`,
        async route => {
          if (route.request().method() !== "POST") {
            await route.continue();
            return;
          }
          const response = await route.fetch();
          const json = await response.json();
          if (response.ok() && json?.voucherId) {
            voucherId = json.voucherId;
          }
          await route.fulfill({ response, json });
        }
      );

      await buyerPage
        .getByRole("button", { name: /Continue to payment/i })
        .click();

      const { stripeSessionId } = await fillStripeTestCheckout(buyerPage, {
        email: buyerUser.emailAddress,
        name: "Grandma Marie",
      });
      expect(voucherId).toBeTruthy();

      await buyerPage
        .waitForURL(
          new RegExp(
            `^http://127\\.0\\.0\\.1:4176/gifts/${voucherId}\\?checkout=success`
          ),
          { timeout: 60_000 }
        )
        .catch(async err => {
          const url = buyerPage.url();
          const text = await buyerPage
            .locator("body")
            .innerText()
            .catch(() => "");
          throw new Error(
            `${err.message}\nCurrent URL: ${url}\nFrames: ${buyerPage
              .frames()
              .map(f => f.url())
              .join(", ")}\nBody snippet: ${text.slice(0, 500)}`
          );
        });

      // Deliver signed checkout.session.completed webhook for gift_voucher
      await deliverSignedStripeGiftVoucherWebhook({
        voucherId,
        stripeSessionId,
        customerEmail: buyerUser.emailAddress,
        customerName: "Grandma Marie",
      });

      // Verify /gifts/$voucherId shows active voucher, shareable link, code, and printable card
      const shareLinkInput = buyerPage.getByLabel(/Shareable redemption link/i);
      await expect(shareLinkInput).toBeVisible({ timeout: 20_000 });
      const redeemUrl = await shareLinkInput.inputValue();
      expect(redeemUrl).toContain("/redeem/");

      const codeText = await buyerPage.locator("code").first().innerText();
      expect(codeText).toMatch(/^PICTO-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

      await expect(
        buyerPage.getByRole("heading", { name: /Printable gift card/i })
      ).toBeVisible();
      await expect(
        buyerPage.getByText(/Happy 5th birthday, Leo!/i)
      ).toBeVisible();

      // Verify /gifts shows the active voucher
      await buyerPage.goto("/gifts");
      await expect(
        buyerPage.getByRole("heading", {
          level: 1,
          name: /Gifts you've sent/i,
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(buyerPage.getByText(/Gift for Leo/i)).toBeVisible();
      await expect(buyerPage.getByText(/Ready to claim/i)).toBeVisible();

      // ── 2. Recipient opens /redeem/<token> publicly, then signs in & claims ──
      const redeemPath = new URL(redeemUrl).pathname;
      await recipientPage.goto(redeemPath);
      await expect(
        recipientPage.getByRole("heading", {
          level: 1,
          name: /A custom coloring book for Leo!/i,
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        recipientPage.getByText(/Up to 5 coloring pages/i)
      ).toBeVisible();
      await expect(
        recipientPage.getByText(/Happy 5th birthday, Leo!/i)
      ).toBeVisible();
      await expect(
        recipientPage.getByRole("link", { name: /Sign in to claim your gift/i })
      ).toBeVisible();

      // Sign in as recipient and claim
      await setupClerkTestingToken({ page: recipientPage });
      await clerk.signIn({
        page: recipientPage,
        emailAddress: recipientUser.emailAddress,
      });

      await recipientPage.goto(redeemPath);
      const claimBtn = recipientPage.getByRole("button", {
        name: /Claim gift & start book/i,
      });
      await expect(claimBtn).toBeVisible({ timeout: 15_000 });
      await claimBtn.click();

      await expect(
        recipientPage.getByRole("heading", {
          level: 1,
          name: /Your gift is in your account/i,
        })
      ).toBeVisible({ timeout: 15_000 });

      // Check claimed-gift banner on /books
      await recipientPage.goto("/books");
      await expect(
        recipientPage.getByText(
          /You have a 5-page gift from Grandma Marie ready to use/i
        )
      ).toBeVisible({ timeout: 15_000 });

      // ── 3. Recipient builds 5-page book & redeems gift for $0 ─────────
      await disableLocalPdfBypass(recipientPage);

      await recipientPage
        .getByRole("link", { name: /Start your gifted book/i })
        .click();

      await recipientPage.waitForURL(/\/books\/new\/details\?.*voucherId=/, {
        timeout: 15_000,
      });
      await recipientPage.locator("#child-name").fill("Leo");
      await recipientPage.locator("#book-title").fill("Leo's Birthday Book");
      await recipientPage
        .getByRole("button", { name: /Choose photos/i })
        .click();

      // Photo selection shows gift cap badge (up to 5 pages)
      await recipientPage.waitForURL(/\/books\/new\/photos\?.*voucherId=/, {
        timeout: 15_000,
      });
      await expect(
        recipientPage.getByText(
          /Included in Grandma Marie's gift: up to 5 pages/i
        )
      ).toBeVisible({ timeout: 15_000 });

      await recipientPage
        .locator("#photo-picker")
        .setInputFiles(createSamplePngFiles(5));
      await expect(recipientPage.getByText(/5 photos selected/i)).toBeVisible();
      await recipientPage
        .getByRole("button", { name: /Arrange pages/i })
        .click();

      await recipientPage.waitForURL(/\/books\/new\/order/, {
        timeout: 30_000,
      });
      await recipientPage
        .getByRole("button", { name: /Generate 5-page book/i })
        .click();

      await recipientPage.waitForURL(/\/books\/new\/pages/, {
        timeout: 90_000,
      });

      const reviewImages = recipientPage.locator(
        'div[aria-label="Book pages"] img'
      );
      await assertAllImagesLoaded(reviewImages, 5);

      await recipientPage
        .getByRole("button", { name: /Select pages to approve/i })
        .click();
      const selectableCards = recipientPage.locator(
        'div[aria-label="Select pages to approve"] button'
      );
      await expect(selectableCards).toHaveCount(5);
      for (let i = 0; i < 5; i += 1) {
        await selectableCards.nth(i).click();
      }
      await recipientPage
        .getByRole("button", { name: /Approve selected \(5\)/i })
        .click();

      const continueBtn = recipientPage.getByRole("button", {
        name: /^Continue/i,
      });
      await expect(continueBtn).toBeEnabled({ timeout: 20_000 });
      await continueBtn.click();

      // Book preview: redeem for $0 -> PDF download unlocks
      await recipientPage.waitForURL(/\/books\/new\/preview/, {
        timeout: 15_000,
      });
      const redeemBtn = recipientPage.getByRole("button", {
        name: /Unlock with Grandma Marie's gift — Free \(\$0\.00\)/i,
      });
      await expect(redeemBtn).toBeVisible({ timeout: 15_000 });
      await redeemBtn.click();

      const downloadBtn = recipientPage.getByRole("button", {
        name: /Download printable PDF/i,
      });
      await expect(downloadBtn).toBeVisible({ timeout: 20_000 });
      await expect(downloadBtn).toBeEnabled({ timeout: 15_000 });

      const [download] = await Promise.all([
        recipientPage.waitForEvent("download", { timeout: 30_000 }),
        downloadBtn.click(),
      ]);
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      const pdfBytes = readFileSync(downloadPath);
      expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdfBytes.byteLength).toBeGreaterThan(1024);

      // Buyer's /gifts now shows Redeemed
      await buyerPage.goto("/gifts");
      await expect(buyerPage.getByText(/^Redeemed$/i)).toBeVisible({
        timeout: 15_000,
      });
    } finally {
      await buyerContext.close();
      await recipientContext.close();
      await deleteClerkTestUser(buyerUser.userId);
      await deleteClerkTestUser(recipientUser.userId);
    }
  });

  test("hard-cap enforcement: book exceeding voucher pageCount shows trim-pages notice and API returns 409 gift_page_limit_exceeded", async ({
    browser,
  }) => {
    test.skip(
      !canCreateEphemeralClerkUsers,
      "Set CLERK_SECRET_KEY (sk_test_*) to run hard-cap E2E"
    );
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run hard-cap E2E"
    );
    test.setTimeout(150_000);

    // Buyer creates & activates a 5-page gift voucher via local API session
    const { token: buyerToken } = createLocalSession();
    const checkoutRes = await apiRequest(
      buyerToken,
      "POST",
      "/v1/gift-vouchers/checkout",
      {
        body: {
          pageCount: 5,
          currency: "usd",
          locale: "en",
          buyerName: "Uncle Sam",
          recipientName: "Maya",
          successUrl:
            "http://127.0.0.1:4176/gifts/{VOUCHER_ID}?checkout=success",
          cancelUrl: "http://127.0.0.1:4176/gift?checkout=cancelled",
        },
        idempotencyKey: `e2e-cap-voucher-${randomUUID()}`,
      }
    );
    await deliverSignedStripeGiftVoucherWebhook({
      voucherId: checkoutRes.voucherId,
      customerEmail: "uncle@example.com",
      customerName: "Uncle Sam",
    });
    const sentVoucher = await apiRequest(
      buyerToken,
      "GET",
      `/v1/gift-vouchers/sent/${checkoutRes.voucherId}`
    );

    // Recipient signs in via Clerk, claims voucher, and creates a 7-page book
    const recipientUser = await createEphemeralClerkTestUser();
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();

    try {
      await disableLocalPdfBypass(page);
      await setupClerkTestingToken({ page });
      await page.goto("/");
      await clerk.signIn({
        page,
        emailAddress: recipientUser.emailAddress,
      });

      const recipientToken = await page.evaluate(async () => {
        return window.Clerk?.session?.getToken();
      });
      expect(recipientToken).toBeTruthy();

      // Claim the 5-page voucher as the recipient
      const claimed = await apiRequest(
        recipientToken,
        "POST",
        `/v1/gift-vouchers/${encodeURIComponent(sentVoucher.voucherToken)}/claim`
      );
      expect(claimed.status).toBe("claimed");

      // Seed a 7-page approved book (5 preview + 2 queued)
      const { bookId, runId } = await seedApprovedBook({
        token: recipientToken,
        title: "Maya's 7-Page Trip",
        childName: "Maya",
        photoCount: 7,
      });

      // API hard-cap enforcement: full_book (7 pages) > 5-page voucher -> 409 gift_page_limit_exceeded
      const redeemAttempt = await apiRequest(
        recipientToken,
        "POST",
        `/v1/books/${bookId}/redeem-gift`,
        {
          body: {
            voucherId: claimed.voucherId,
            mode: "full_book",
            runId,
          },
          idempotencyKey: `e2e-cap-redeem-${randomUUID()}`,
          expectStatus: 409,
        }
      );
      expect(redeemAttempt.body?.code).toBe("gift_page_limit_exceeded");

      // UI on Book Preview shows over-limit notice with preview-only gift fallback and normal Stripe checkout below
      await page.goto(
        `/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(runId)}`
      );
      await expect(
        page.getByText(/Your gift covers up to 5 pages/i).first()
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(
          /while this full book has 7\. You can unlock the 5 preview pages for free with your gift, or pay normally below for the full book\./i
        )
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: /Unlock 5 preview pages with gift — Free \(\$0\.00\)/i,
        })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Unlock full 7-page book/i })
      ).toBeVisible();
    } finally {
      await context.close();
      await deleteClerkTestUser(recipientUser.userId);
    }
  });

  test("autoClaim=1 after sign-in and full_book remainder-run redemption unlocks all 7 pages and downloads PDF", async ({
    browser,
  }) => {
    test.skip(
      !canCreateEphemeralClerkUsers,
      "Set CLERK_SECRET_KEY (sk_test_*) to run full_book remainder-run E2E"
    );
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run full_book remainder-run E2E"
    );
    test.setTimeout(180_000);

    // Buyer creates & activates a 7-page gift voucher
    const { token: buyerToken } = createLocalSession();
    const checkoutRes = await apiRequest(
      buyerToken,
      "POST",
      "/v1/gift-vouchers/checkout",
      {
        body: {
          pageCount: 7,
          currency: "usd",
          locale: "en",
          buyerName: "Auntie Jo",
          recipientName: "Sam",
          successUrl:
            "http://127.0.0.1:4176/gifts/{VOUCHER_ID}?checkout=success",
          cancelUrl: "http://127.0.0.1:4176/gift?checkout=cancelled",
        },
        idempotencyKey: `e2e-fullbook-voucher-${randomUUID()}`,
      }
    );
    await deliverSignedStripeGiftVoucherWebhook({
      voucherId: checkoutRes.voucherId,
      customerEmail: "auntie.jo@example.com",
      customerName: "Auntie Jo",
    });
    const sentVoucher = await apiRequest(
      buyerToken,
      "GET",
      `/v1/gift-vouchers/sent/${checkoutRes.voucherId}`
    );

    const recipientUser = await createEphemeralClerkTestUser();
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();

    try {
      await disableLocalPdfBypass(page);
      await setupClerkTestingToken({ page });
      await page.goto("/");
      await clerk.signIn({
        page,
        emailAddress: recipientUser.emailAddress,
      });

      // Navigate with ?autoClaim=1 -> should auto-claim without clicking Claim button
      await page.goto(
        `/redeem/${encodeURIComponent(sentVoucher.voucherToken)}?autoClaim=1`
      );
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /Your gift is in your account/i,
        })
      ).toBeVisible({ timeout: 15_000 });

      const recipientToken = await page.evaluate(async () => {
        return window.Clerk?.session?.getToken();
      });
      expect(recipientToken).toBeTruthy();

      // Seed a 7-page approved preview book (5 preview + 2 queued photos)
      const { bookId, runId } = await seedApprovedBook({
        token: recipientToken,
        title: "Sam's 7-Page Adventure",
        childName: "Sam",
        photoCount: 7,
      });

      // Navigate to Book Preview and redeem in full_book mode -> launches remainder run
      await page.goto(
        `/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(runId)}`
      );
      const unlockBtn = page.getByRole("button", {
        name: /Unlock with Auntie Jo's gift — Free \(\$0\.00\)/i,
      });
      await expect(unlockBtn).toBeVisible({ timeout: 15_000 });
      await unlockBtn.click();

      // Should redirect to /books/new/creating for the remainder run, then auto-redirect to /books/new/pages
      await page.waitForURL(/\/books\/new\/(creating|pages)/, {
        timeout: 20_000,
      });
      await page.waitForURL(/\/books\/new\/pages/, { timeout: 90_000 });

      // Approve the 2 newly generated remainder pages
      await page
        .getByRole("button", { name: /Select pages to approve/i })
        .click();
      const selectableCards = page.locator(
        'div[aria-label="Select pages to approve"] button:not([disabled])'
      );
      await expect(selectableCards).toHaveCount(2, { timeout: 15_000 });
      for (let i = 0; i < 2; i += 1) {
        await selectableCards.nth(i).click();
      }
      await page
        .getByRole("button", { name: /Approve selected \(2\)/i })
        .click();

      const continueBtn = page.getByRole("button", { name: /^Continue/i });
      await expect(continueBtn).toBeEnabled({ timeout: 20_000 });
      await continueBtn.click();

      // Back on Book Preview -> full PDF download is unlocked
      await page.waitForURL(/\/books\/new\/preview/, { timeout: 15_000 });
      const downloadBtn = page.getByRole("button", {
        name: /Download printable PDF/i,
      });
      await expect(downloadBtn).toBeVisible({ timeout: 20_000 });
      await expect(downloadBtn).toBeEnabled({ timeout: 15_000 });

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
      await context.close();
      await deleteClerkTestUser(recipientUser.userId);
    }
  });

  test("refund revocation: charge.refunded revokes an unredeemed voucher and /redeem/<token> shows unavailable", async ({
    browser,
  }) => {
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run refund revocation E2E"
    );
    test.setTimeout(90_000);

    const { token: buyerToken } = createLocalSession();
    const checkoutRes = await apiRequest(
      buyerToken,
      "POST",
      "/v1/gift-vouchers/checkout",
      {
        body: {
          pageCount: 10,
          currency: "usd",
          locale: "en",
          buyerName: "Aunt Clara",
          recipientName: "Noah",
          giftMessage: "Enjoy!",
          successUrl:
            "http://127.0.0.1:4176/gifts/{VOUCHER_ID}?checkout=success",
          cancelUrl: "http://127.0.0.1:4176/gift?checkout=cancelled",
        },
        idempotencyKey: `e2e-refund-voucher-${randomUUID()}`,
      }
    );

    const { paymentIntentId } = await deliverSignedStripeGiftVoucherWebhook({
      voucherId: checkoutRes.voucherId,
      customerEmail: "clara@example.com",
      customerName: "Aunt Clara",
    });

    const sentVoucher = await apiRequest(
      buyerToken,
      "GET",
      `/v1/gift-vouchers/sent/${checkoutRes.voucherId}`
    );

    const context = await browser.newContext(unauthenticatedContextOptions);
    const page = await context.newPage();

    try {
      // Test /redeem code entry screen -> navigates to /redeem/<code> and displays active gift
      await page.goto("/redeem");
      await page.locator("#gift-code-input").fill(sentVoucher.voucherCode);
      await page.getByRole("button", { name: /Open gift/i }).click();

      await page.waitForURL(new RegExp(`/redeem/${sentVoucher.voucherCode}`), {
        timeout: 15_000,
      });
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /A custom coloring book for Noah!/i,
        })
      ).toBeVisible({ timeout: 15_000 });

      // Deliver signed charge.refunded webhook
      await deliverSignedStripeRefundWebhook({ paymentIntentId });

      // Visiting /redeem/<token> now shows the voucher is no longer available
      await page.goto(`/redeem/${sentVoucher.voucherToken}`);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /This gift is no longer available/i,
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(/This gift voucher has been refunded/i)
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
