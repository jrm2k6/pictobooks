import { describe, expect, it, vi } from "vitest";
import { createAnalytics, DEFAULT_POSTHOG_HOST } from "./analytics.js";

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
});
