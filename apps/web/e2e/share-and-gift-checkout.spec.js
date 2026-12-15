import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const specDir = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = resolve(specDir, "../../..");
const pipelineAppDir = resolve(repoRoot, "apps/pipeline-cloudflare");
const devVarsPath = resolve(pipelineAppDir, ".dev.vars");

const LOCAL_API_URL = process.env.LOCAL_API_URL ?? "http://127.0.0.1:8787";
const D1_DATABASE = "pictobook-pipeline-spike-dev";
const D1_PERSIST_DIR = "../../tmp/cloudflare-spike/state";

// Minimal valid 1x1 PNG bytes for synthetic local uploads
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=";

function runWrangler(args) {
  const result = spawnSync(
    "pnpm",
    ["exec", "wrangler", "--config", "wrangler.local.jsonc", ...args],
    { cwd: pipelineAppDir, encoding: "utf8" }
  );
  if (result.status !== 0) {
    throw new Error(
      `Local Wrangler command failed (${args.join(" ")}): ${result.stderr || result.stdout}`
    );
  }
}

function applyLocalMigrations() {
  runWrangler([
    "d1",
    "migrations",
    "apply",
    D1_DATABASE,
    "--local",
    "--persist-to",
    D1_PERSIST_DIR,
  ]);
}

function createLocalSession() {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const ownerId = `e2e-owner-${randomUUID()}`;
  const sessionId = `e2e-session-${randomUUID()}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  const sql = `INSERT INTO api_sessions (session_id, token_sha256, user_id, expires_at, revoked_at, created_at) VALUES ('${sessionId}', '${tokenHash}', '${ownerId}', '${expiresAt}', NULL, '${now.toISOString()}');`;
  runWrangler([
    "d1",
    "execute",
    D1_DATABASE,
    "--local",
    "--persist-to",
    D1_PERSIST_DIR,
    "--command",
    sql,
  ]);
  return { token, ownerId };
}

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

  const basePng = Buffer.from(SAMPLE_PNG_BASE64, "base64");
  const sourcePhotos = Array.from({ length: photoCount }, (_, index) => {
    // Append a tiny unique trailer so each photo has a distinct sha256
    const bytes = Buffer.concat([
      basePng,
      Buffer.from(`e2e-photo-${index + 1}-${randomUUID()}`),
    ]);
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

async function isLocalWorkerReachable() {
  try {
    await fetch(LOCAL_API_URL, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

function readDevVar(keyName) {
  if (!existsSync(devVarsPath)) return null;
  const raw = readFileSync(devVarsPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    if (key !== keyName) continue;
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (value) return value;
  }
  return null;
}

function hasStripeTestConfig() {
  return (
    existsSync(devVarsPath) &&
    Boolean(readDevVar("STRIPE_SECRET_KEY")) &&
    Boolean(readDevVar("STRIPE_WEBHOOK_SECRET"))
  );
}

function readStripeWebhookSecret() {
  const value = readDevVar("STRIPE_WEBHOOK_SECRET");
  if (!value) {
    throw new Error(
      "STRIPE_WEBHOOK_SECRET not found in apps/pipeline-cloudflare/.dev.vars"
    );
  }
  return value;
}

function computeStripeWebhookSignature(
  rawBody,
  timestampSeconds,
  webhookSecret
) {
  const digest = createHmac("sha256", webhookSecret)
    .update(`${timestampSeconds}.${rawBody}`)
    .digest("hex");
  return `t=${timestampSeconds},v1=${digest}`;
}

async function assertAllImagesLoaded(locator, expectedCount) {
  await expect(locator).toHaveCount(expectedCount);
  const count = await locator.count();
  for (let i = 0; i < count; i += 1) {
    const img = locator.nth(i);
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(
        () =>
          img.evaluate(el => ({
            complete: el.complete,
            naturalWidth: el.naturalWidth,
          })),
        { timeout: 15_000 }
      )
      .toEqual(
        expect.objectContaining({
          complete: true,
          naturalWidth: expect.any(Number),
        })
      );
    const naturalWidth = await img.evaluate(el => el.naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);
  }
}

async function fillStripeTestCheckout(page) {
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });

  // Extract the Stripe Checkout Session ID from the hosted URL if present
  const stripeUrl = page.url();
  const sessionMatch = stripeUrl.match(/(cs_test_[A-Za-z0-9_]+)/);
  const stripeSessionId = sessionMatch ? sessionMatch[1] : null;

  // Fill guest email
  const emailInput = page.locator("#email, input[name='email']").first();
  await emailInput.waitFor({ state: "visible", timeout: 30_000 });
  await emailInput.fill("grandma@example.com");

  // Stripe Checkout may render card fields directly on the page or inside a
  // Stripe Payment Element iframe (e.g. with Managed Payments).
  const cardSelector = [
    "#cardNumber",
    "#Field-numberInput",
    "input[name='cardNumber']",
    "input[name='cardnumber']",
    "input[name='number']",
    "input[autocomplete='cc-number']",
  ].join(", ");

  // Try clicking the "Pay with card" accordion button if card fields aren't already visible
  const payWithCardBtn = page.getByRole("button", { name: /pay with card/i });
  if (
    !(await page
      .locator(cardSelector)
      .first()
      .isVisible()
      .catch(() => false))
  ) {
    if ((await payWithCardBtn.count()) > 0) {
      await payWithCardBtn.first().dispatchEvent("click");
    } else {
      await page
        .getByText("Card", { exact: true })
        .first()
        .click({ force: true, timeout: 5_000 })
        .catch(() => {});
    }
  }

  let cardScope = page;
  const cardDeadline = Date.now() + 20_000;
  let foundCard = false;
  while (Date.now() < cardDeadline) {
    const scopes = [page, ...page.frames()];
    for (const scope of scopes) {
      if (
        await scope
          .locator(cardSelector)
          .first()
          .isVisible()
          .catch(() => false)
      ) {
        cardScope = scope;
        foundCard = true;
        break;
      }
    }
    if (foundCard) break;

    if ((await payWithCardBtn.count()) > 0) {
      await payWithCardBtn
        .first()
        .dispatchEvent("click")
        .catch(() => {});
    }
    await page.waitForTimeout(400);
  }

  if (!foundCard) {
    const bodyText = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    throw new Error(
      `Stripe card input not found. Frames=${page.frames().length}, Body=${JSON.stringify(bodyText.slice(0, 600))}`
    );
  }

  const cardNumberInput = cardScope.locator(cardSelector).first();
  await cardNumberInput.fill("4242 4242 4242 4242");

  const expiryInput = cardScope
    .locator(
      "#cardExpiry, #Field-expiryInput, input[name='cardExpiry'], input[name='expiry'], input[name='exp-date'], input[autocomplete='cc-exp']"
    )
    .first();
  await expiryInput.fill("12 / 34");

  const cvcInput = cardScope
    .locator(
      "#cardCvc, #Field-cvcInput, input[name='cardCvc'], input[name='cvc'], input[autocomplete='cc-csc']"
    )
    .first();
  await cvcInput.fill("424");

  // Fill cardholder name and billing address fields in whichever scope renders them
  const scopesToFill = cardScope === page ? [page] : [cardScope, page];
  for (const scope of scopesToFill) {
    const nameInput = scope
      .locator(
        "#billingName, #Field-nameInput, input[name='billingName'], input[name='name']"
      )
      .first();
    if (await nameInput.isVisible().catch(() => false)) {
      await nameInput.fill("Grandma Marie");
    }

    const countrySelect = scope
      .locator(
        "#billingCountry, #Field-countryInput, select[name='billingCountry'], select[name='country']"
      )
      .first();
    if (await countrySelect.isVisible().catch(() => false)) {
      await countrySelect.selectOption("US").catch(() => {});
    }

    const addressLine1 = scope
      .locator(
        "#billingAddressLine1, #Field-addressLine1Input, input[name='billingAddressLine1'], input[name='line1']"
      )
      .first();
    if (await addressLine1.isVisible().catch(() => false)) {
      await addressLine1.fill("123 Maple Street");
    }

    const cityInput = scope
      .locator(
        "#billingLocality, #Field-localityInput, input[name='billingLocality'], input[name='city']"
      )
      .first();
    if (await cityInput.isVisible().catch(() => false)) {
      await cityInput.fill("San Francisco");
    }

    const stateSelect = scope
      .locator(
        "#billingAdministrativeArea, #Field-administrativeAreaInput, select[name='billingAdministrativeArea'], select[name='state']"
      )
      .first();
    if (await stateSelect.isVisible().catch(() => false)) {
      await stateSelect.selectOption("CA").catch(() => {});
    }

    const postalInput = scope
      .locator(
        "#billingPostalCode, #Field-postalCodeInput, input[name='billingPostalCode'], input[name='postalCode']"
      )
      .first();
    if (await postalInput.isVisible().catch(() => false)) {
      await postalInput.fill("94107");
    }

    // Uncheck "Save my information with Link" so guest checkout does not require a phone number
    const saveWithLink = scope
      .locator(
        "#enableStripePass, input[name='enableStripePass'], input[type='checkbox']"
      )
      .first();
    if (
      (await saveWithLink.isVisible().catch(() => false)) &&
      (await saveWithLink.isChecked().catch(() => false))
    ) {
      await saveWithLink.uncheck();
    }
  }

  const submitButton = page
    .locator(
      "button[data-testid='hosted-payment-submit-button'], button[type='submit']"
    )
    .first();
  // Allow Managed Payments tax calculation to settle after billing address entry
  await page.waitForTimeout(800);
  await expect(submitButton).toBeEnabled({ timeout: 15_000 });
  await submitButton.click();

  // Retry click once if Stripe swallowed the first click while recalculating tax
  await page.waitForTimeout(1500);
  if (
    page.url().startsWith("https://checkout.stripe.com/") &&
    (await submitButton.isVisible().catch(() => false)) &&
    (await submitButton.isEnabled().catch(() => false))
  ) {
    await submitButton.click();
  }

  return { stripeSessionId };
}

function unauthenticatedContextOptions() {
  const videoDir = process.env.PLAYWRIGHT_RECORD_VIDEO_DIR;
  if (!videoDir) {
    return { locale: "en-US" };
  }
  return {
    locale: "en-US",
    viewport: { width: 1280, height: 800 },
    recordVideo: {
      dir: videoDir,
      size: { width: 1280, height: 800 },
    },
  };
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
    const context = await browser.newContext(unauthenticatedContextOptions());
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

    // Create a read-only share link before payment to verify it auto-expires once paid
    const prePayShare = await apiRequest(
      token,
      "POST",
      `/v1/books/${bookId}/share`,
      { body: {} }
    );
    const prePayShareToken = prePayShare.share?.shareToken;
    expect(prePayShareToken).toBeTruthy();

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
    const context = await browser.newContext(unauthenticatedContextOptions());
    const page = await context.newPage();

    try {
      // Open in a completely unauthenticated browser context (no Clerk session)
      await page.goto(`/b/${prePayShareToken}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Maya's Sea Voyage" })
      ).toBeVisible({ timeout: 15_000 });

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
      const { stripeSessionId } = await fillStripeTestCheckout(page);

      // Wait for Stripe to redirect back to /g/<checkoutToken>?checkout=success
      await page.waitForURL(
        new RegExp(
          `^http://127\\.0\\.0\\.1:4176/g/${checkoutToken}\\?checkout=success`
        ),
        { timeout: 60_000 }
      );

      // Deliver signed checkout.session.completed webhook to local Worker
      const webhookSecret = readStripeWebhookSecret();
      const webhookPayload = JSON.stringify({
        id: `evt_e2e_${randomUUID()}`,
        type: "checkout.session.completed",
        data: {
          object: {
            ...(stripeSessionId ? { id: stripeSessionId } : {}),
            payment_status: "paid",
            payment_intent: `pi_e2e_${randomUUID()}`,
            metadata: { orderId },
            customer_details: {
              email: "grandma@example.com",
              name: "Grandma Marie",
            },
          },
        },
      });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = computeStripeWebhookSignature(
        webhookPayload,
        timestamp,
        webhookSecret
      );

      const webhookResponse = await fetch(
        new URL("/v1/webhooks/stripe", LOCAL_API_URL),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "stripe-signature": signature,
          },
          body: webhookPayload,
        }
      );
      expect(webhookResponse.status).toBe(200);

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

      // Verify the pre-payment /b/<shareToken> link automatically expired on payment
      await page.goto(`/b/${prePayShareToken}`);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /This preview link is no longer available/i,
        })
      ).toBeVisible({ timeout: 15_000 });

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
