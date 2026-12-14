import { describe, expect, it, vi } from "vitest";
import {
  createAnalytics,
  isPagesDevHostname,
  type AnalyticsClient,
} from "./analytics";

function createMockClient(): AnalyticsClient {
  return {
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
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
