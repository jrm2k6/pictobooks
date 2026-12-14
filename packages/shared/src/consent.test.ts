import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_VERSION,
  buildConsentCookieString,
  clearMetaCookies,
  getConsentStatus,
  hasMarketingConsent,
  isGlobalPrivacyControlEnabled,
  isProductionPictobookHostname,
  parseConsentCookieValue,
  readConsentState,
  readMetaAttributionCookies,
  serializeConsentCookieValue,
  shouldShowConsentBanner,
  subscribeConsentChanges,
  writeConsentChoice,
} from "./consent.ts";

describe("consent cookie helper", () => {
  it("parses and serializes valid consent states", () => {
    const state = {
      marketing: true,
      updatedAt: "2026-12-14T21:00:00.000Z",
      version: CONSENT_VERSION,
    };
    const encoded = serializeConsentCookieValue(state);
    assert.deepEqual(parseConsentCookieValue(encoded), state);
    assert.deepEqual(
      readConsentState(`other=1; ${CONSENT_COOKIE_NAME}=${encoded}; foo=bar`),
      state
    );
  });

  it("rejects malformed or incompatible version consent cookies", () => {
    assert.equal(parseConsentCookieValue(""), null);
    assert.equal(parseConsentCookieValue("not-json"), null);
    assert.equal(parseConsentCookieValue("%E0%A4%A"), null);
    assert.equal(
      parseConsentCookieValue(
        encodeURIComponent(
          JSON.stringify({
            marketing: "yes",
            updatedAt: "2026-12-14T00:00:00.000Z",
            version: CONSENT_VERSION,
          })
        )
      ),
      null
    );
    assert.equal(
      parseConsentCookieValue(
        encodeURIComponent(
          JSON.stringify({
            marketing: true,
            updatedAt: "2026-12-14T00:00:00.000Z",
            version: CONSENT_VERSION + 1,
          })
        )
      ),
      null
    );
  });

  it("detects production pictobook.app hostnames accurately", () => {
    assert.equal(isProductionPictobookHostname("pictobook.app"), true);
    assert.equal(isProductionPictobookHostname("studio.pictobook.app"), true);
    assert.equal(isProductionPictobookHostname("WWW.PICTOBOOK.APP"), true);
    assert.equal(isProductionPictobookHostname("localhost"), false);
    assert.equal(isProductionPictobookHostname("127.0.0.1"), false);
    assert.equal(isProductionPictobookHostname("fakepictobook.app"), false);
    assert.equal(isProductionPictobookHostname("pictobook.pages.dev"), false);
  });

  it("scopes cookie to .pictobook.app with Secure on production hosts", () => {
    const state = {
      marketing: true,
      updatedAt: "2026-12-14T21:00:00.000Z",
      version: CONSENT_VERSION,
    };
    const cookie = buildConsentCookieString(state, {
      hostname: "studio.pictobook.app",
      protocol: "https:",
    });
    assert.match(cookie, /^pictobook_consent=/);
    assert.ok(cookie.includes("Path=/"));
    assert.ok(cookie.includes(`Max-Age=${CONSENT_MAX_AGE_SECONDS}`));
    assert.ok(cookie.includes("SameSite=Lax"));
    assert.ok(cookie.includes("Domain=.pictobook.app"));
    assert.ok(cookie.includes("Secure"));
  });

  it("falls back to host-only cookie without Secure on http localhost", () => {
    const state = {
      marketing: false,
      updatedAt: "2026-12-14T21:00:00.000Z",
      version: CONSENT_VERSION,
    };
    const cookie = buildConsentCookieString(state, {
      hostname: "127.0.0.1",
      protocol: "http:",
    });
    assert.ok(cookie.includes("Path=/"));
    assert.ok(cookie.includes("SameSite=Lax"));
    assert.equal(cookie.includes("Domain="), false);
    assert.equal(cookie.includes("Secure"), false);
  });

  it("defaults to unset / marketing false when no cookie is stored", () => {
    assert.equal(getConsentStatus({ cookieString: "", nav: {} }), "unset");
    assert.equal(hasMarketingConsent({ cookieString: "", nav: {} }), false);
    assert.equal(shouldShowConsentBanner({ cookieString: "", nav: {} }), true);
  });

  it("respects Global Privacy Control when user has not explicitly opted in", () => {
    const gpcNav = { globalPrivacyControl: true };
    assert.equal(isGlobalPrivacyControlEnabled(gpcNav), true);
    assert.equal(getConsentStatus({ cookieString: "", nav: gpcNav }), "denied");
    assert.equal(hasMarketingConsent({ cookieString: "", nav: gpcNav }), false);
    assert.equal(
      shouldShowConsentBanner({ cookieString: "", nav: gpcNav }),
      false
    );

    // Explicit opt-in cookie overrides GPC
    const grantedCookie = `${CONSENT_COOKIE_NAME}=${serializeConsentCookieValue(
      {
        marketing: true,
        updatedAt: "2026-12-14T21:00:00.000Z",
        version: CONSENT_VERSION,
      }
    )}`;
    assert.equal(
      getConsentStatus({ cookieString: grantedCookie, nav: gpcNav }),
      "granted"
    );
    assert.equal(
      hasMarketingConsent({ cookieString: grantedCookie, nav: gpcNav }),
      true
    );
  });

  it("writes consent, clears _fbp and _fbc on revoke, and notifies listeners", () => {
    const writes: string[] = [];
    const fakeDoc = {
      get cookie() {
        return writes.join("; ");
      },
      set cookie(value: string) {
        writes.push(value);
      },
    };
    const observed: boolean[] = [];
    const unsubscribe = subscribeConsentChanges(state => {
      observed.push(state.marketing);
    });

    try {
      const accepted = writeConsentChoice(true, {
        doc: fakeDoc,
        hostname: "pictobook.app",
        protocol: "https:",
        now: new Date("2026-12-14T21:00:00.000Z"),
      });
      assert.equal(accepted.marketing, true);
      assert.equal(writes.length, 1);
      assert.ok(writes[0].includes("Domain=.pictobook.app"));

      writes.length = 0;
      const declined = writeConsentChoice(false, {
        doc: fakeDoc,
        hostname: "pictobook.app",
        protocol: "https:",
        now: new Date("2026-12-14T21:05:00.000Z"),
      });
      assert.equal(declined.marketing, false);
      // 1 consent cookie write + 2 host clears (_fbp, _fbc) + 2 .pictobook.app clears (_fbp, _fbc)
      assert.equal(writes.length, 5);
      assert.ok(
        writes.some(entry => entry.startsWith("_fbp=; Path=/; Max-Age=0"))
      );
      assert.ok(
        writes.some(entry =>
          entry.startsWith("_fbp=; Path=/; Domain=.pictobook.app; Max-Age=0")
        )
      );
      assert.ok(
        writes.some(entry => entry.startsWith("_fbc=; Path=/; Max-Age=0"))
      );
      assert.ok(
        writes.some(entry =>
          entry.startsWith("_fbc=; Path=/; Domain=.pictobook.app; Max-Age=0")
        )
      );
      assert.deepEqual(observed, [true, false]);
    } finally {
      unsubscribe();
    }
  });

  it("clears Meta cookies directly via clearMetaCookies (host-only on localhost, plus .pictobook.app on prod)", () => {
    const localWrites: string[] = [];
    const fakeLocalDoc = {
      get cookie() {
        return "";
      },
      set cookie(value: string) {
        localWrites.push(value);
      },
    };
    clearMetaCookies({
      doc: fakeLocalDoc,
      hostname: "localhost",
      protocol: "http:",
    });
    assert.equal(localWrites.length, 2);
    assert.ok(localWrites[0].startsWith("_fbp=; Path=/; Max-Age=0"));
    assert.ok(localWrites[1].startsWith("_fbc=; Path=/; Max-Age=0"));
    assert.equal(
      localWrites.some(entry => entry.includes("Domain=.pictobook.app")),
      false
    );

    const prodWrites: string[] = [];
    const fakeProdDoc = {
      get cookie() {
        return "";
      },
      set cookie(value: string) {
        prodWrites.push(value);
      },
    };
    clearMetaCookies({
      doc: fakeProdDoc,
      hostname: "studio.pictobook.app",
      protocol: "https:",
    });
    assert.equal(prodWrites.length, 4);
    assert.ok(prodWrites[0].startsWith("_fbp=; Path=/; Max-Age=0"));
    assert.ok(prodWrites[1].includes("Domain=.pictobook.app"));
  });

  it("reads sanitized _fbp and _fbc cookies", () => {
    const attrs = readMetaAttributionCookies(
      "_fbp=fb.1.1700000000.123456; _fbc=fb.1.1700000001.AbCdEf"
    );
    assert.deepEqual(attrs, {
      fbp: "fb.1.1700000000.123456",
      fbc: "fb.1.1700000001.AbCdEf",
    });
    assert.deepEqual(readMetaAttributionCookies(""), {});
  });
});
