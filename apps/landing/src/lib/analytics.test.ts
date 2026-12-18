import { describe, expect, it, vi } from "vitest";
import {
  appendAnalyticsHandoff,
  createAnalytics,
  isPagesDevHostname,
  type AnalyticsClient,
} from "./analytics";

function createMockClient(
  overrides: Partial<AnalyticsClient> = {}
): AnalyticsClient {
  return {
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    get_distinct_id: vi.fn(() => "anon_landing_123"),
    get_session_id: vi.fn(() => "session_landing_456"),
    ...overrides,
  } as unknown as AnalyticsClient;
}

describe("landing analytics hostname guard", () => {
  it("detects pages.dev hostnames", () => {
    expect(isPagesDevHostname("pictobooks.pages.dev")).toBe(true);
    expect(isPagesDevHostname("453c5604.pictobooks.pages.dev")).toBe(true);
    expect(isPagesDevHostname("pictobook.app")).toBe(false);
    expect(isPagesDevHostname("localhost")).toBe(false);
    expect(isPagesDevHostname(undefined)).toBe(false);
  });

  it("skips PostHog initialization on *.pages.dev hostnames", () => {
    for (const hostname of [
      "pictobooks.pages.dev",
      "453c5604.pictobooks.pages.dev",
    ]) {
      const client = createMockClient();
      const analytics = createAnalytics({
        client,
        env: { VITE_POSTHOG_KEY: "phc_test_key" },
        hostname,
      });

      expect(analytics.initAnalytics()).toBe(false);
      analytics.capturePageview(`https://${hostname}/`);
      expect(client.init).not.toHaveBeenCalled();
      expect(client.capture).not.toHaveBeenCalled();
    }
  });

  it("initializes normally on pictobook.app", () => {
    const client = createMockClient();
    const analytics = createAnalytics({
      client,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hostname: "pictobook.app",
    });

    expect(analytics.initAnalytics()).toBe(true);
    expect(client.init).toHaveBeenCalledTimes(1);
  });
});

describe("landing-to-studio analytics handoff", () => {
  it("returns distinctId and sessionId only after PostHog is initialized", () => {
    const client = createMockClient();
    const analytics = createAnalytics({
      client,
      env: { VITE_POSTHOG_KEY: "phc_test_key" },
      hostname: "pictobook.app",
    });

    expect(analytics.getHandoffParams()).toEqual({});

    analytics.initAnalytics();
    expect(analytics.getHandoffParams()).toEqual({
      distinctId: "anon_landing_123",
      sessionId: "session_landing_456",
    });
  });

  it("appends ph_distinct_id and ph_session_id to the URL hash fragment", () => {
    const result = appendAnalyticsHandoff(
      "https://studio.pictobook.app/?lang=fr&utm_source=meta",
      { distinctId: "anon_landing_123", sessionId: "session_landing_456" }
    );
    const parsed = new URL(result);
    expect(parsed.origin).toBe("https://studio.pictobook.app");
    expect(parsed.searchParams.get("lang")).toBe("fr");
    expect(parsed.searchParams.get("utm_source")).toBe("meta");
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
    expect(hashParams.get("ph_distinct_id")).toBe("anon_landing_123");
    expect(hashParams.get("ph_session_id")).toBe("session_landing_456");
  });

  it("returns URL unchanged when handoff IDs are missing or invalid, or when a plain anchor exists", () => {
    expect(appendAnalyticsHandoff("https://studio.pictobook.app", {})).toBe(
      "https://studio.pictobook.app"
    );
    expect(
      appendAnalyticsHandoff("https://studio.pictobook.app", {
        distinctId: "bad id with spaces!",
      })
    ).toBe("https://studio.pictobook.app");
    expect(
      appendAnalyticsHandoff("https://studio.pictobook.app/#pricing", {
        distinctId: "anon_landing_123",
      })
    ).toBe("https://studio.pictobook.app/#pricing");
  });
});
