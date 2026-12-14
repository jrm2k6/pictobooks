import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_VERSION,
  serializeConsentCookieValue,
} from "./consent.ts";
import {
  META_PIXEL_SCRIPT_URL,
  createMetaPixel,
  type MetaPixelDocumentLike,
  type MetaPixelScriptElement,
  type MetaPixelWindowLike,
} from "./meta-pixel.ts";

function makeConsentCookie(marketing: boolean): string {
  return `${CONSENT_COOKIE_NAME}=${serializeConsentCookieValue({
    marketing,
    updatedAt: "2026-12-14T21:00:00.000Z",
    version: CONSENT_VERSION,
  })}`;
}

function createFakeDom(initialCookie = "", hostname = "pictobook.app") {
  const appendedScripts: MetaPixelScriptElement[] = [];
  const storage = new Map<string, string>();

  const win: MetaPixelWindowLike = {
    location: {
      hostname,
      href: `https://${hostname}/`,
    },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => {
        storage.set(key, value);
      },
    },
  };

  const doc: MetaPixelDocumentLike = {
    cookie: initialCookie,
    head: {
      appendChild(node) {
        appendedScripts.push(node);
        return node;
      },
    },
    createElement() {
      return { async: false, src: "" };
    },
    querySelector(selector) {
      if (selector === `script[src="${META_PIXEL_SCRIPT_URL}"]`) {
        return (
          appendedScripts.find(s => s.src === META_PIXEL_SCRIPT_URL) ?? null
        );
      }
      return null;
    },
  };

  return { win, doc, appendedScripts, storage };
}

describe("Meta Pixel consent gating", () => {
  it("never loads script or calls fbq when consent is unset or declined", () => {
    const { win, doc, appendedScripts } = createFakeDom("");
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    assert.equal(pixel.syncConsent(), false);
    assert.equal(pixel.trackPageView("https://pictobook.app/"), false);
    assert.equal(
      pixel.trackInitiateCheckout({ value: 19.99, currency: "USD" }),
      false
    );
    assert.equal(
      pixel.trackPurchase({
        value: 19.99,
        currency: "USD",
        eventId: "order-1",
      }),
      false
    );
    assert.equal(appendedScripts.length, 0);
    assert.equal(win.fbq, undefined);
    assert.equal(pixel.isInitialized(), false);
  });

  it("never loads script when VITE_META_PIXEL_ID is empty even with consent", () => {
    const { win, doc, appendedScripts } = createFakeDom(
      makeConsentCookie(true)
    );
    const pixel = createMetaPixel({
      env: { VITE_META_PIXEL_ID: "   " },
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    assert.equal(pixel.syncConsent(), false);
    assert.equal(appendedScripts.length, 0);
    assert.equal(win.fbq, undefined);
  });

  it("never loads script on *.pages.dev preview hosts", () => {
    const { win, doc, appendedScripts } = createFakeDom(
      makeConsentCookie(true),
      "preview.pictobook.pages.dev"
    );
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    assert.equal(pixel.syncConsent(), false);
    assert.equal(appendedScripts.length, 0);
    assert.equal(win.fbq, undefined);
  });

  it("loads fbevents.js once, initializes, and fires PageView after consent is granted", () => {
    const { win, doc, appendedScripts } = createFakeDom(
      makeConsentCookie(true)
    );
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    assert.equal(pixel.trackPageView("https://pictobook.app/"), true);
    assert.equal(appendedScripts.length, 1);
    assert.equal(appendedScripts[0].src, META_PIXEL_SCRIPT_URL);
    assert.equal(appendedScripts[0].async, true);
    assert.equal(pixel.isInitialized(), true);

    assert.deepEqual(win.fbq?.queue, [
      ["init", "1234567890"],
      ["track", "PageView"],
    ]);

    // Consecutive identical URL should not double-fire PageView
    assert.equal(pixel.trackPageView("https://pictobook.app/"), true);
    assert.equal(win.fbq?.queue?.length, 2);

    // Navigating to a new URL fires PageView again without reloading script
    assert.equal(pixel.trackPageView("https://pictobook.app/fr"), true);
    assert.equal(appendedScripts.length, 1);
    assert.deepEqual(win.fbq?.queue?.[2], ["track", "PageView"]);
  });

  it("tracks InitiateCheckout and deduplicates Purchase by eventID", () => {
    const { win, doc } = createFakeDom(
      makeConsentCookie(true),
      "studio.pictobook.app"
    );
    const pixel = createMetaPixel({
      pixelId: "999888777",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    assert.equal(
      pixel.trackInitiateCheckout({
        value: 24.5,
        currency: "eur",
        numItems: 1,
      }),
      true
    );
    assert.equal(
      pixel.trackPurchase({
        value: 24.5,
        currency: "eur",
        eventId: "order-abc",
        numItems: 1,
      }),
      true
    );
    // Duplicate Purchase with same eventId is suppressed
    assert.equal(
      pixel.trackPurchase({
        value: 24.5,
        currency: "eur",
        eventId: "order-abc",
        numItems: 1,
      }),
      false
    );

    assert.deepEqual(win.fbq?.queue, [
      ["init", "999888777"],
      [
        "track",
        "InitiateCheckout",
        { value: 24.5, currency: "EUR", num_items: 1 },
      ],
      [
        "track",
        "Purchase",
        { value: 24.5, currency: "EUR", num_items: 1 },
        { eventID: "order-abc" },
      ],
    ]);
  });

  it("revokes fbq consent when user opts out after previously granting", () => {
    const { win, doc } = createFakeDom(makeConsentCookie(true));
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    pixel.trackPageView("https://pictobook.app/");
    doc.cookie = makeConsentCookie(false);
    assert.equal(pixel.syncConsent(), false);
    assert.deepEqual(win.fbq?.queue, [
      ["init", "1234567890"],
      ["track", "PageView"],
      ["consent", "revoke"],
    ]);

    // Subsequent events are blocked
    assert.equal(
      pixel.trackInitiateCheckout({ value: 19.99, currency: "USD" }),
      false
    );
    assert.equal(win.fbq?.queue?.length, 3);
  });

  it("supports Accept -> Revoke -> Re-Accept in the same session with fbq consent grant and PageView", () => {
    const { win, doc, appendedScripts } = createFakeDom(
      makeConsentCookie(true)
    );
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: {},
      autoSubscribe: false,
    });

    // Accept
    assert.equal(pixel.trackPageView("https://pictobook.app/"), true);
    // Revoke
    doc.cookie = makeConsentCookie(false);
    assert.equal(pixel.syncConsent("https://pictobook.app/"), false);
    // Re-Accept
    doc.cookie = makeConsentCookie(true);
    assert.equal(pixel.syncConsent("https://pictobook.app/"), true);

    assert.equal(appendedScripts.length, 1);
    assert.deepEqual(win.fbq?.queue, [
      ["init", "1234567890"],
      ["track", "PageView"],
      ["consent", "revoke"],
      ["consent", "grant"],
      ["track", "PageView"],
    ]);
  });

  it("respects Global Privacy Control when cookie is unset", () => {
    const { win, doc, appendedScripts } = createFakeDom("");
    const pixel = createMetaPixel({
      pixelId: "1234567890",
      win,
      doc,
      nav: { globalPrivacyControl: true },
      autoSubscribe: false,
    });

    assert.equal(pixel.syncConsent(), false);
    assert.equal(appendedScripts.length, 0);
    assert.equal(win.fbq, undefined);
  });
});
