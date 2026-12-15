import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  LOCAL_API_URL,
  applyLocalMigrations,
  assertAllImagesLoaded,
  createLocalSession,
  createSamplePngBuffer,
  deliverSignedStripeCheckoutWebhook,
  fillStripeTestCheckout,
  hasStripeTestConfig,
  isLocalWorkerReachable,
  unauthenticatedContextOptions,
} from "./helpers/e2e-helpers.js";

async function apiRequest(
  token,
  method,
  path,
  { body, bytes, idempotencyKey } = {}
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
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `${method} ${path} returned ${response.status}: ${details}`
    );
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json") ? response.json() : response;
}

async function seedApprovedBook({
  token,
  title,
  childName,
  dedicationNote,
  dedicationFrom,
  photoCount,
}) {
  const book = await apiRequest(token, "POST", "/v1/books", {
    body: { title, childName },
    idempotencyKey: `e2e-create-book-${randomUUID()}`,
  });
  const bookId = book.bookId;

  if (dedicationNote || dedicationFrom) {
    await apiRequest(token, "PATCH", `/v1/books/${bookId}`, {
      body: {
        ...(dedicationNote ? { dedicationNote } : {}),
        ...(dedicationFrom ? { dedicationFrom } : {}),
      },
      idempotencyKey: `e2e-update-book-${randomUUID()}`,
    });
  }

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
    idempotencyKey: `e2e-create-run-${randomUUID()}`,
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
      idempotencyKey: `e2e-start-run-${randomUUID()}`,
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

  const pages = detail.pages ?? [];
  for (const page of pages) {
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
        idempotencyKey: `e2e-approve-${page.pageId}-${randomUUID()}`,
      }
    );
  }

  return { bookId, runId: run.runId, pages };
}

test.describe("share preview and forwardable gift checkout", () => {
  test.describe.configure({ mode: "serial" });

  let workerAvailable = false;

  test.beforeAll(async () => {
    workerAvailable = await isLocalWorkerReachable();
    if (workerAvailable) {
      applyLocalMigrations();
    }
  });

  test("unauthenticated read-only share preview renders book, hides private actions, and handles revocation", async ({
    browser,
  }) => {
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.setTimeout(90_000);

    const { token, ownerId } = createLocalSession();
    const { bookId } = await seedApprovedBook({
      token,
      title: "Leo's Garden Adventure",
      childName: "Leo",
      dedicationNote: "With love from Paris",
      dedicationFrom: "Mom & Dad",
      photoCount: 3,
    });

    const shareRes = await apiRequest(
      token,
      "POST",
      `/v1/books/${bookId}/share`,
      { body: {} }
    );
    const shareToken = shareRes.share?.shareToken;
    expect(shareToken).toBeTruthy();

    // Open in a completely unauthenticated browser context (no Clerk session)
    const context = await browser.newContext(unauthenticatedContextOptions);
    const page = await context.newPage();

    try {
      await page.goto(`/b/${shareToken}`);

      await expect(
        page.getByRole("heading", { level: 1, name: "Leo's Garden Adventure" })
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText(/For Leo/i).first()).toBeVisible();
      await expect(page.getByText("With love from Paris")).toBeVisible();
      await expect(page.getByText(/Mom & Dad/)).toBeVisible();
      await expect(page.getByText("Read-only preview")).toBeVisible();

      // Verify all 3 coloring page images load with naturalWidth > 0
      const pageImages = page.locator(
        'section[aria-labelledby="shared-pages-heading"] img'
      );
      await assertAllImagesLoaded(pageImages, 3);

      // Zero edit controls
      await expect(page.locator("input, textarea, select")).toHaveCount(0);
      await expect(
        page.getByRole("button", {
          name: /edit|save|delete|regenerate|replace/i,
        })
      ).toHaveCount(0);

      // Zero order/checkout buttons
      await expect(
        page.getByRole("button", {
          name: /pay|checkout|unlock|order|stripe|gift/i,
        })
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", {
          name: /pay|checkout|unlock|order|stripe|gift/i,
        })
      ).toHaveCount(0);

      // Zero PDF download controls
      await expect(
        page.getByRole("button", { name: /pdf|download|print/i })
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: /pdf|download|print/i })
      ).toHaveCount(0);

      // Zero owner PII (only the public support footer address is permitted)
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toContain(ownerId);
      const emailsFound =
        bodyText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
      expect(
        emailsFound.filter(e => e.toLowerCase() !== "support@pictobook.app")
      ).toEqual([]);

      // Revoke the share link and reload -> clean unavailable state
      await apiRequest(token, "DELETE", `/v1/books/${bookId}/share`);
      await page.reload();

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /This preview link is no longer available/i,
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByText("Leo's Garden Adventure")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("forwardable gift checkout handles version drift, live Stripe test card payment, polling, and post-payment PII isolation", async ({
    browser,
  }) => {
    test.skip(!workerAvailable, `Local Worker not running at ${LOCAL_API_URL}`);
    test.skip(
      !hasStripeTestConfig(),
      "Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in apps/pipeline-cloudflare/.dev.vars to run live Stripe gift checkout E2E"
    );
    test.setTimeout(150_000);

    const { token, ownerId } = createLocalSession();
    // 7 photos => 5 preview pages approved + 2 queued photos for full_book Option A framing
    const { bookId, runId } = await seedApprovedBook({
      token,
      title: "Maya's Sea Voyage",
      childName: "Maya",
      photoCount: 7,
    });

    const draftOrder = await apiRequest(
      token,
      "POST",
      `/v1/books/${bookId}/draft-orders`,
      {
        body: {
          runId,
          mode: "full_book",
          currency: "usd",
          locale: "en",
        },
        idempotencyKey: `e2e-draft-order-${randomUUID()}`,
      }
    );
    const { orderId, checkoutToken } = draftOrder;
    expect(orderId).toBeTruthy();
    expect(checkoutToken).toBeTruthy();

    // Open in a completely unauthenticated browser context (no Clerk session)
    const context = await browser.newContext(unauthenticatedContextOptions);
    const page = await context.newPage();

    try {
      await page.goto(`/g/${checkoutToken}`);

      // Verify Option A framing: sample pages + queued pages notice + itemized pricing
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /Sponsor the full 7-page coloring book/i,
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(
          /5 sample pages shown · 2 more pages will be generated as soon as you unlock it/i
        )
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: /Sample coloring pages \(5\)/i })
      ).toBeVisible();

      // Verify all 5 preview images load
      const sampleImages = page.locator("section button img");
      await assertAllImagesLoaded(sampleImages, 5);

      // Verify itemized price ($4.99 base + 2 * $0.75 = $6.49)
      await expect(
        page.getByText(/Coloring book \(first 5 pages\)/i)
      ).toBeVisible();
      await expect(page.getByText(/\$4\.99/)).toBeVisible();
      await expect(page.getByText(/2 extra pages/i)).toBeVisible();
      await expect(page.getByText(/\$1\.50/)).toBeVisible();
      await expect(page.getByText(/\$6\.49/).first()).toBeVisible();

      // Simulate X editing the book (title + dedication) -> triggers version drift
      await apiRequest(token, "PATCH", `/v1/books/${bookId}`, {
        body: {
          title: "Maya's Updated Ocean Voyage",
          dedicationNote: "Happy 5th Birthday, Maya!",
        },
        idempotencyKey: `e2e-drift-edit-${randomUUID()}`,
      });

      await page.reload();

      await expect(
        page.getByRole("heading", {
          level: 2,
          name: "Maya's Updated Ocean Voyage",
        })
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(/This book was updated since the link was shared/i)
      ).toBeVisible();

      // Pay button must be disabled until Y checks the confirmation checkbox
      const payButton = page.getByRole("button", {
        name: /Pay .* with Stripe/i,
      });
      await expect(payButton).toBeDisabled();

      // Fill optional payer name and gift message
      await page.locator("#gift-payer-name").fill("Grandma Marie");
      await page.locator("#gift-message").fill("Happy birthday!");

      // Confirm updated version -> Pay button becomes enabled
      await page
        .getByLabel(/I've reviewed the updated book and total/i)
        .check();
      await expect(payButton).toBeEnabled();

      // Click Pay with Stripe -> redirects to Stripe Checkout
      await payButton.click();
      const { stripeSessionId } = await fillStripeTestCheckout(page, {
        email: "grandma@example.com",
        name: "Grandma Marie",
      });

      // Wait for Stripe to redirect back to /g/<checkoutToken>?checkout=success
      await page.waitForURL(
        new RegExp(
          `^http://127\\.0\\.0\\.1:4176/g/${checkoutToken}\\?checkout=success`
        ),
        { timeout: 60_000 }
      );

      // Deliver signed checkout.session.completed webhook to local Worker
      await deliverSignedStripeCheckoutWebhook({
        orderId,
        stripeSessionId,
        customerEmail: "grandma@example.com",
        customerName: "Grandma Marie",
      });

      // Assert GiftCheckoutPage's live polling transitions to the Paid thank-you card
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /Thank you! This coloring book is unlocked\./i,
        })
      ).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText("Maya's Updated Ocean Voyage")).toBeVisible();
      await expect(page.getByText(/\$6\.49/)).toBeVisible();

      // Post-payment PII isolation on /g/<checkoutToken>
      const paidBodyText = await page.locator("body").innerText();
      expect(paidBodyText).not.toContain("grandma@example.com");
      expect(paidBodyText).not.toContain(ownerId);
      const paidEmailsFound =
        paidBodyText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? [];
      expect(
        paidEmailsFound.filter(e => e.toLowerCase() !== "support@pictobook.app")
      ).toEqual([]);
      await expect(
        page.getByRole("button", { name: /pdf|download/i })
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: /pdf|download/i })
      ).toHaveCount(0);

      // Owner-authenticated GET /v1/books/{bookId}/orders DOES see full gift metadata
      const ordersRes = await apiRequest(
        token,
        "GET",
        `/v1/books/${bookId}/orders`
      );
      const paidOrder = ordersRes.orders?.find(o => o.orderId === orderId);
      expect(paidOrder).toBeDefined();
      expect(paidOrder.status).toBe("paid");
      expect(paidOrder.isGift).toBe(true);
      expect(paidOrder.payerName).toBe("Grandma Marie");
      expect(paidOrder.payerEmail).toBe("grandma@example.com");
      expect(paidOrder.giftMessage).toBe("Happy birthday!");
    } finally {
      await context.close();
    }
  });
});
