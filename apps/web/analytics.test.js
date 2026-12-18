import { describe, expect, it, vi } from "vitest";
import {
  createAnalytics,
  DEFAULT_POSTHOG_HOST,
  extractAnalyticsHandoff,
  extractClerkPersonProperties,
  extractUtmParams,
  isPagesDevHostname,
  stripAnalyticsHandoffFromUrl,
} from "./analytics.js";

function createMockClient() {
  return {
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
  };
}

describe("analytics (unconfigured)", () => {
  it("no-ops cleanly when VITE_POSTHOG_KEY is missing or blank", () => {
    for (const env of [
      {},
      { VITE_POSTHOG_KEY: "" },
      { VITE_POSTHOG_KEY: "   " },
    ]) {
      const client = createMockClient();
      const analytics = createAnalytics({ client, env });

      expect(analytics.initAnalytics()).toBe(false);
      analytics.captureEvent("book_created", { bookId: "book_1" });
      analytics.capturePageview("https://studio.pictobook.app/books");
      analytics.identifyUser("user_123");
      analytics.resetAnalytics();

      expect(client.init).not.toHaveBeenCalled();
      expect(client.capture).not.toHaveBeenCalled();
      expect(client.identify).not.toHaveBeenCalled();
      expect(client.reset).not.toHaveBeenCalled();
    }
  });
});

describe("analytics (configured)", () => {
  it("initializes PostHog with privacy-safe defaults and custom host", () => {
    const client = createMockClient();
    const analytics = createAnalytics({
      client,
      env: { VITE_POSTHOG_KEY: " phc_test_key " },
    });

    expect(analytics.initAnalytics()).toBe(true);
    // Idempotent on repeat calls
    expect(analytics.initAnalytics()).toBe(true);
    expect(client.init).toHaveBeenCalledTimes(1);
    expect(client.init).toHaveBeenCalledWith("phc_test_key", {
      api_host: DEFAULT_POSTHOG_HOST,
      persistence: "memory",
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: false,
      disable_session_recording: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      person_profiles: "identified_only",
    });

    const customClient = createMockClient();
    const customAnalytics = createAnalytics({
      client: customClient,
      env: {
        VITE_POSTHOG_KEY: "phc_eu_key",
        VITE_POSTHOG_HOST: "https://eu.i.posthog.com",
      },
    });
    expect(customAnalytics.initAnalytics()).toBe(true);
    expect(customClient.init).toHaveBeenCalledWith(
      "phc_eu_key",
      expect.objectContaining({ api_host: "https://eu.i.posthog.com" })
    );
  });

  it("captures events, pageviews, user identity, and resets", () => {
    const client = createMockClient();
    const analytics = createAnalytics({
      client,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
    });

    analytics.initAnalytics();

    analytics.captureEvent("book_created", {
      bookId: "book_1",
      stylePackVersion: "v1",
    });
    expect(client.capture).toHaveBeenCalledWith("book_created", {
      bookId: "book_1",
      stylePackVersion: "v1",
    });

    analytics.captureEvent("simple_event");
    expect(client.capture).toHaveBeenCalledWith("simple_event");

    analytics.capturePageview("https://studio.pictobook.app/books");
    expect(client.capture).toHaveBeenCalledWith("$pageview", {
      $current_url: "https://studio.pictobook.app/books",
    });

    analytics.identifyUser("user_123");
    analytics.identifyUser("user_123");
    expect(client.identify).toHaveBeenCalledTimes(1);
    expect(client.identify).toHaveBeenCalledWith("user_123");

    analytics.resetAnalytics();
    expect(client.reset).toHaveBeenCalledTimes(1);

    // Can re-identify after reset
    analytics.identifyUser("user_123");
    expect(client.identify).toHaveBeenCalledTimes(2);
  });

  it("passes sanitized person properties on identify and updates when they arrive", () => {
    const client = createMockClient();
    const analytics = createAnalytics({
      client,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
    });

    analytics.initAnalytics();

    analytics.identifyUser("user_123");
    expect(client.identify).toHaveBeenLastCalledWith("user_123");

    // Re-calling with person properties updates the profile
    analytics.identifyUser("user_123", {
      email: "  ada@example.com  ",
      name: "Ada Lovelace",
      empty: "   ",
      missing: undefined,
    });
    expect(client.identify).toHaveBeenCalledTimes(2);
    expect(client.identify).toHaveBeenLastCalledWith("user_123", {
      email: "ada@example.com",
      name: "Ada Lovelace",
    });

    // Identical repeat call is deduplicated regardless of key order
    analytics.identifyUser("user_123", {
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
    expect(client.identify).toHaveBeenCalledTimes(2);
  });
});

describe("extractClerkPersonProperties", () => {
  it("extracts primary email and full name from a Clerk user", () => {
    expect(
      extractClerkPersonProperties({
        primaryEmailAddress: { emailAddress: "parent@example.com" },
        fullName: "Jane Doe",
      })
    ).toEqual({
      email: "parent@example.com",
      name: "Jane Doe",
    });
  });

  it("falls back to emailAddresses[0] and firstName/lastName", () => {
    expect(
      extractClerkPersonProperties({
        emailAddresses: [{ emailAddress: "fallback@example.com" }],
        firstName: "Jean",
        lastName: "Dupont",
      })
    ).toEqual({
      email: "fallback@example.com",
      name: "Jean Dupont",
    });
  });

  it("returns undefined when no usable identity fields are present", () => {
    expect(extractClerkPersonProperties(null)).toBeUndefined();
    expect(extractClerkPersonProperties({})).toBeUndefined();
  });
});

describe("analytics hostname guard", () => {
  it("skips PostHog initialization on *.pages.dev hostnames", () => {
    expect(isPagesDevHostname("pictobook-app.pages.dev")).toBe(true);
    expect(isPagesDevHostname("f3feee6d.pictobook-app.pages.dev")).toBe(true);
    expect(isPagesDevHostname("studio.pictobook.app")).toBe(false);

    for (const hostname of [
      "pictobook-app.pages.dev",
      "f3feee6d.pictobook-app.pages.dev",
    ]) {
      const client = createMockClient();
      const analytics = createAnalytics({
        client,
        env: { VITE_POSTHOG_KEY: "phc_test_key" },
        hostname,
      });

      expect(analytics.initAnalytics()).toBe(false);
      analytics.capturePageview(`https://${hostname}/books`);
      expect(client.init).not.toHaveBeenCalled();
      expect(client.capture).not.toHaveBeenCalled();
    }
  });
});

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

describe("UTM persistence and checkout_completed deduplication", () => {
  it("extracts only allowlisted utm_* params from search strings or URLs", () => {
    expect(
      extractUtmParams(
        "?utm_source=meta&utm_medium=paid&utm_campaign=christmas_2026&utm_content=christmas_gift&fbclid=dropme"
      )
    ).toEqual({
      utm_source: "meta",
      utm_medium: "paid",
      utm_campaign: "christmas_2026",
      utm_content: "christmas_gift",
    });

    expect(
      extractUtmParams(
        "https://studio.pictobook.app/?lang=fr&utm_source=meta&utm_campaign=christmas_2026_fr"
      )
    ).toEqual({
      utm_source: "meta",
      utm_campaign: "christmas_2026_fr",
    });
  });

  it("persists UTMs in tab sessionStorage across redirects and attaches them to funnel events", () => {
    const storage = createMemoryStorage();

    // First visit arrives from landing with UTMs
    const firstClient = createMockClient();
    const firstVisit = createAnalytics({
      client: firstClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      search:
        "?utm_source=meta&utm_medium=paid&utm_campaign=christmas_2026&utm_content=christmas_gift",
      storage,
    });
    firstVisit.initAnalytics();
    firstVisit.captureEvent("book_created", { bookId: "book_1" });
    expect(firstClient.capture).toHaveBeenCalledWith("book_created", {
      utm_source: "meta",
      utm_medium: "paid",
      utm_campaign: "christmas_2026",
      utm_content: "christmas_gift",
      bookId: "book_1",
    });

    // Return from Stripe Checkout (no UTM params in URL) still carries tab UTMs
    const returnClient = createMockClient();
    const afterStripe = createAnalytics({
      client: returnClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      search: "?bookId=book_1&runId=run_1&checkout=success",
      storage,
    });
    afterStripe.initAnalytics();

    expect(
      afterStripe.captureCheckoutCompleted({
        bookId: "book_1",
        runId: "run_1",
        orderId: "order_123",
        mode: "full_book",
        pageCount: 13,
        priceCents: 1099,
        currency: "eur",
        locale: "fr",
      })
    ).toBe(true);

    expect(returnClient.capture).toHaveBeenCalledWith("checkout_completed", {
      utm_source: "meta",
      utm_medium: "paid",
      utm_campaign: "christmas_2026",
      utm_content: "christmas_gift",
      bookId: "book_1",
      runId: "run_1",
      orderId: "order_123",
      mode: "full_book",
      pageCount: 13,
      priceCents: 1099,
      currency: "eur",
      locale: "fr",
    });

    // Deduplicates repeated confirmation for the same orderId (StrictMode / reload)
    expect(
      afterStripe.captureCheckoutCompleted({
        bookId: "book_1",
        orderId: "order_123",
      })
    ).toBe(false);
    expect(returnClient.capture).toHaveBeenCalledTimes(1);
  });
});

describe("landing-to-studio identity handoff", () => {
  it("extracts and strips ph_distinct_id and ph_session_id from URL hash fragments", () => {
    const url =
      "https://studio.pictobook.app/?lang=fr&utm_source=meta#ph_distinct_id=anon_123&ph_session_id=sess_456&keep=1";
    expect(extractAnalyticsHandoff(url)).toEqual({
      distinctId: "anon_123",
      sessionId: "sess_456",
    });
    expect(stripAnalyticsHandoffFromUrl(url)).toBe(
      "https://studio.pictobook.app/?lang=fr&utm_source=meta#keep=1"
    );
    expect(
      stripAnalyticsHandoffFromUrl(
        "https://studio.pictobook.app/?lang=fr#ph_distinct_id=anon_123&ph_session_id=sess_456"
      )
    ).toBe("https://studio.pictobook.app/?lang=fr");
    expect(extractAnalyticsHandoff("#ph_distinct_id=bad value!")).toEqual({});
  });

  it("bootstraps PostHog from landing hash, preserves across OAuth reload, and clears on reset", () => {
    const storage = createMemoryStorage();

    // 1. User arrives from landing with hash handoff
    const firstClient = createMockClient();
    const fromLanding = createAnalytics({
      client: firstClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hash: "#ph_distinct_id=anon_landing_123&ph_session_id=sess_landing_456",
      storage,
    });
    fromLanding.initAnalytics();
    expect(firstClient.init).toHaveBeenCalledWith(
      "phc_test_key",
      expect.objectContaining({
        persistence: "memory",
        bootstrap: {
          distinctID: "anon_landing_123",
          isIdentifiedID: false,
          sessionID: "sess_landing_456",
        },
      })
    );

    // 2. Full-page OAuth redirect returns without hash — still bootstraps the same landing ID
    const oauthClient = createMockClient();
    const afterOAuth = createAnalytics({
      client: oauthClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hash: "",
      storage,
    });
    afterOAuth.initAnalytics();
    expect(oauthClient.init).toHaveBeenCalledWith(
      "phc_test_key",
      expect.objectContaining({
        bootstrap: {
          distinctID: "anon_landing_123",
          isIdentifiedID: false,
          sessionID: "sess_landing_456",
        },
      })
    );

    // 3. Sign out clears stored handoff so the next user starts fresh
    afterOAuth.resetAnalytics();
    const nextUserClient = createMockClient();
    const nextUser = createAnalytics({
      client: nextUserClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hash: "",
      storage,
    });
    nextUser.initAnalytics();
    expect(nextUserClient.init).toHaveBeenCalledWith(
      "phc_test_key",
      expect.not.objectContaining({ bootstrap: expect.anything() })
    );
  });

  it("persists studio-generated anonymous ID across OAuth redirects for direct visitors", () => {
    const storage = createMemoryStorage();
    const directClient = {
      ...createMockClient(),
      get_distinct_id: vi.fn(() => "anon_direct_789"),
      get_session_id: vi.fn(() => "sess_direct_012"),
    };
    const directVisit = createAnalytics({
      client: directClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hash: "",
      storage,
    });
    directVisit.initAnalytics();

    const afterOAuthClient = createMockClient();
    const afterOAuth = createAnalytics({
      client: afterOAuthClient,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hash: "",
      storage,
    });
    afterOAuth.initAnalytics();
    expect(afterOAuthClient.init).toHaveBeenCalledWith(
      "phc_test_key",
      expect.objectContaining({
        bootstrap: {
          distinctID: "anon_direct_789",
          isIdentifiedID: false,
          sessionID: "sess_direct_012",
        },
      })
    );
  });
});
