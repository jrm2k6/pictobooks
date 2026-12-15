import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

const helpersDir = fileURLToPath(new URL(".", import.meta.url));
export const repoRoot = resolve(helpersDir, "../../../..");
export const pipelineAppDir = resolve(repoRoot, "apps/pipeline-cloudflare");
export const devVarsPath = resolve(pipelineAppDir, ".dev.vars");

export const LOCAL_API_URL =
  process.env.LOCAL_API_URL ?? "http://127.0.0.1:8787";
export const D1_DATABASE = "pictobook-pipeline-spike-dev";
export const D1_PERSIST_DIR = "../../tmp/cloudflare-spike/state";
const D1_LOCK_PATH = resolve(repoRoot, "tmp/cloudflare-spike/.d1-e2e.lock");

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withD1Lock(fn) {
  mkdirSync(resolve(repoRoot, "tmp/cloudflare-spike"), { recursive: true });
  const deadline = Date.now() + 30_000;
  let fd = null;
  while (fd === null) {
    try {
      fd = openSync(D1_LOCK_PATH, "wx");
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      // Clear stale lock left by a crashed process (> 60s old)
      try {
        const stats = statSync(D1_LOCK_PATH);
        if (Date.now() - stats.mtimeMs > 60_000) {
          unlinkSync(D1_LOCK_PATH);
          continue;
        }
      } catch {
        // Lock was just released
      }
      if (Date.now() >= deadline) {
        throw new Error("Timed out waiting for local D1 lock");
      }
      sleepSync(150);
    }
  }
  try {
    return fn();
  } finally {
    try {
      closeSync(fd);
    } catch {
      // ignore
    }
    try {
      unlinkSync(D1_LOCK_PATH);
    } catch {
      // ignore
    }
  }
}

export const unauthenticatedContextOptions = { locale: "en-US" };

// Minimal valid 1x1 PNG bytes for synthetic local uploads
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=";

/**
 * Generates a unique valid PNG Buffer (with a unique trailing tag so each
 * upload produces a distinct SHA-256).
 */
export function createSamplePngBuffer(tag = randomUUID()) {
  const basePng = Buffer.from(SAMPLE_PNG_BASE64, "base64");
  return Buffer.concat([basePng, Buffer.from(`e2e-photo-${tag}`)]);
}

/**
 * Generates an array of Playwright `setInputFiles`-compatible PNG file payloads.
 */
export function createSamplePngFiles(count) {
  return Array.from({ length: count }, (_, index) => ({
    name: `photo-${index + 1}.png`,
    mimeType: "image/png",
    buffer: createSamplePngBuffer(`${index + 1}-${randomUUID()}`),
  }));
}

export function runWrangler(args) {
  return withD1Lock(() => {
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
  });
}

export function applyLocalMigrations() {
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

export function createLocalSession() {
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

export async function isLocalWorkerReachable() {
  try {
    await fetch(LOCAL_API_URL, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

export function readDevVar(keyName) {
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

export function hasStripeTestConfig() {
  return (
    existsSync(devVarsPath) &&
    Boolean(readDevVar("STRIPE_SECRET_KEY")) &&
    Boolean(readDevVar("STRIPE_WEBHOOK_SECRET"))
  );
}

export async function createEphemeralClerkTestUser() {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!secretKey.startsWith("sk_test_")) {
    throw new Error(
      "createEphemeralClerkTestUser requires a Clerk test secret key (sk_test_*)"
    );
  }
  const emailAddress = `e2e-owner-${randomUUID().slice(0, 8)}+clerk_test@example.com`;
  const response = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email_address: [emailAddress],
      first_name: "E2E",
      last_name: "Parent",
      skip_password_requirement: true,
    }),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Failed to create ephemeral Clerk test user (${response.status}): ${details.slice(0, 300)}`
    );
  }
  const user = await response.json();
  return { userId: user.id, emailAddress };
}

export async function deleteClerkTestUser(userId) {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!userId || !secretKey.startsWith("sk_test_")) return;
  await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  }).catch(() => {});
}

export function readStripeWebhookSecret() {
  const value = readDevVar("STRIPE_WEBHOOK_SECRET");
  if (!value) {
    throw new Error(
      "STRIPE_WEBHOOK_SECRET not found in apps/pipeline-cloudflare/.dev.vars"
    );
  }
  return value;
}

export function computeStripeWebhookSignature(
  rawBody,
  timestampSeconds,
  webhookSecret
) {
  const digest = createHmac("sha256", webhookSecret)
    .update(`${timestampSeconds}.${rawBody}`)
    .digest("hex");
  return `t=${timestampSeconds},v1=${digest}`;
}

export async function deliverSignedStripeCheckoutWebhook({
  orderId,
  stripeSessionId,
  customerEmail,
  customerName,
}) {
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
          email: customerEmail,
          name: customerName,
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

  const response = await fetch(new URL("/v1/webhooks/stripe", LOCAL_API_URL), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": signature,
    },
    body: webhookPayload,
  });
  expect(response.status).toBe(200);
}

export async function deliverSignedStripeGiftVoucherWebhook({
  voucherId,
  stripeSessionId,
  paymentIntentId = `pi_e2e_${randomUUID()}`,
  customerEmail,
  customerName,
}) {
  const webhookSecret = readStripeWebhookSecret();
  const webhookPayload = JSON.stringify({
    id: `evt_e2e_${randomUUID()}`,
    type: "checkout.session.completed",
    data: {
      object: {
        ...(stripeSessionId ? { id: stripeSessionId } : {}),
        payment_status: "paid",
        payment_intent: paymentIntentId,
        metadata: {
          checkoutKind: "gift_voucher",
          voucherId,
        },
        customer_details: {
          email: customerEmail,
          name: customerName,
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

  const response = await fetch(new URL("/v1/webhooks/stripe", LOCAL_API_URL), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": signature,
    },
    body: webhookPayload,
  });
  expect(response.status).toBe(200);
  return { paymentIntentId };
}

export async function deliverSignedStripeRefundWebhook({ paymentIntentId }) {
  const webhookSecret = readStripeWebhookSecret();
  const webhookPayload = JSON.stringify({
    id: `evt_e2e_${randomUUID()}`,
    type: "charge.refunded",
    data: {
      object: {
        id: `ch_e2e_${randomUUID()}`,
        refunded: true,
        payment_intent: paymentIntentId,
      },
    },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = computeStripeWebhookSignature(
    webhookPayload,
    timestamp,
    webhookSecret
  );

  const response = await fetch(new URL("/v1/webhooks/stripe", LOCAL_API_URL), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": signature,
    },
    body: webhookPayload,
  });
  expect(response.status).toBe(200);
}

export async function assertAllImagesLoaded(locator, expectedCount) {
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

export async function fillStripeTestCheckout(
  page,
  { email = "grandma@example.com", name = "Grandma Marie" } = {}
) {
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });

  // Extract the Stripe Checkout Session ID from the hosted URL if present
  const stripeUrl = page.url();
  const sessionMatch = stripeUrl.match(/(cs_test_[A-Za-z0-9_]+)/);
  const stripeSessionId = sessionMatch ? sessionMatch[1] : null;

  // Fill email if not already pre-populated (owner checkout may pre-fill it)
  const emailInput = page.locator("#email, input[name='email']").first();
  await emailInput
    .waitFor({ state: "visible", timeout: 20_000 })
    .catch(() => {});
  if (await emailInput.isVisible().catch(() => false)) {
    const isEditable = await emailInput
      .isEditable({ timeout: 5_000 })
      .catch(() => false);
    const currentEmail = await emailInput
      .inputValue({ timeout: 5_000 })
      .catch(() => "");
    if (isEditable && !currentEmail.trim()) {
      await emailInput.fill(email, { timeout: 10_000 });
    }
  }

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
      await payWithCardBtn
        .first()
        .dispatchEvent("click", undefined, { timeout: 5_000 })
        .catch(() => {});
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
        .dispatchEvent("click", undefined, { timeout: 2_000 })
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
      await nameInput.fill(name);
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
      (await saveWithLink.isChecked({ timeout: 3_000 }).catch(() => false))
    ) {
      await saveWithLink.uncheck({ timeout: 5_000 }).catch(() => {});
    }
  }

  // Wait briefly for Stripe Tax / Link checkbox state to settle, then ensure Link is unchecked
  await page.waitForTimeout(600);
  for (const scope of scopesToFill) {
    const saveWithLink = scope
      .locator(
        "#enableStripePass, input[name='enableStripePass'], input[type='checkbox']"
      )
      .first();
    if (
      (await saveWithLink.isVisible().catch(() => false)) &&
      (await saveWithLink.isChecked({ timeout: 2_000 }).catch(() => false))
    ) {
      await saveWithLink.uncheck({ timeout: 5_000 }).catch(() => {});
    }
  }

  const submitButton = page
    .locator(
      "button[data-testid='hosted-payment-submit-button'], button[type='submit']"
    )
    .first();
  await expect(submitButton).toBeEnabled({ timeout: 15_000 });
  await submitButton.click();

  return { stripeSessionId };
}
