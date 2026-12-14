import posthog from "posthog-js";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export function isPagesDevHostname(hostname?: string | null): boolean {
  if (typeof hostname !== "string") return false;
  const normalized = hostname.trim().toLowerCase();
  return normalized === "pages.dev" || normalized.endsWith(".pages.dev");
}

export type AnalyticsClient = Pick<
  typeof posthog,
  "init" | "capture" | "identify" | "reset"
>;

export type AnalyticsEnv = {
  VITE_POSTHOG_KEY?: string;
  VITE_POSTHOG_HOST?: string;
};

/**
 * Create a privacy-safe PostHog analytics wrapper for the marketing site.
 * When `VITE_POSTHOG_KEY` is missing or empty, all methods cleanly no-op
 * without initializing PostHog or making network requests.
 */
export function createAnalytics({
  client = posthog,
  env = import.meta.env as AnalyticsEnv,
  hostname,
}: {
  client?: AnalyticsClient;
  env?: AnalyticsEnv;
  hostname?: string;
} = {}) {
  let initialized = false;

  function initAnalytics(): boolean {
    if (initialized) return true;

    const currentHostname =
      hostname ??
      (typeof window !== "undefined" ? window.location?.hostname : undefined);
    if (isPagesDevHostname(currentHostname)) return false;

    const apiKey =
      typeof env.VITE_POSTHOG_KEY === "string"
        ? env.VITE_POSTHOG_KEY.trim()
        : "";
    if (!apiKey) return false;

    const rawHost =
      typeof env.VITE_POSTHOG_HOST === "string"
        ? env.VITE_POSTHOG_HOST.trim()
        : "";
    const host = rawHost || DEFAULT_POSTHOG_HOST;

    client.init(apiKey, {
      api_host: host,
      persistence: "memory",
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: false,
      disable_session_recording: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      person_profiles: "identified_only",
    });

    initialized = true;
    return true;
  }

  function captureEvent(
    name: string,
    props?: Record<string, string | number | boolean | null | undefined>
  ): void {
    if (!initialized || !name) return;
    if (props && Object.keys(props).length > 0) {
      client.capture(name, props);
    } else {
      client.capture(name);
    }
  }

  function capturePageview(url?: string): void {
    if (!initialized) return;
    const currentUrl =
      url ?? (typeof window !== "undefined" ? window.location.href : undefined);
    if (currentUrl) {
      client.capture("$pageview", { $current_url: currentUrl });
    } else {
      client.capture("$pageview");
    }
  }

  return {
    initAnalytics,
    captureEvent,
    capturePageview,
  };
}

const defaultAnalytics = createAnalytics();

export const initAnalytics = defaultAnalytics.initAnalytics;
export const captureEvent = defaultAnalytics.captureEvent;
export const capturePageview = defaultAnalytics.capturePageview;
