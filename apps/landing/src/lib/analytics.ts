import posthog from "posthog-js";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";
export const HANDOFF_DISTINCT_ID_PARAM = "ph_distinct_id";
export const HANDOFF_SESSION_ID_PARAM = "ph_session_id";
const MAX_HANDOFF_ID_LENGTH = 128;
const SAFE_HANDOFF_ID_RE = /^[A-Za-z0-9._-]+$/;

export function isPagesDevHostname(hostname?: string | null): boolean {
  if (typeof hostname !== "string") return false;
  const normalized = hostname.trim().toLowerCase();
  return normalized === "pages.dev" || normalized.endsWith(".pages.dev");
}

function sanitizeHandoffId(value?: string | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_HANDOFF_ID_LENGTH ||
    !SAFE_HANDOFF_ID_RE.test(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}

export type AnalyticsHandoff = {
  distinctId?: string;
  sessionId?: string;
};

export type AnalyticsClient = Pick<
  typeof posthog,
  "init" | "capture" | "identify" | "reset"
> &
  Partial<Pick<typeof posthog, "get_distinct_id" | "get_session_id">>;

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

  function getHandoffParams(): AnalyticsHandoff {
    if (!initialized) return {};
    const distinctId = sanitizeHandoffId(client.get_distinct_id?.());
    const sessionId = sanitizeHandoffId(client.get_session_id?.());
    const result: AnalyticsHandoff = {};
    if (distinctId) result.distinctId = distinctId;
    if (sessionId) result.sessionId = sessionId;
    return result;
  }

  return {
    initAnalytics,
    captureEvent,
    capturePageview,
    getHandoffParams,
  };
}

const defaultAnalytics = createAnalytics();

export const initAnalytics = defaultAnalytics.initAnalytics;
export const captureEvent = defaultAnalytics.captureEvent;
export const capturePageview = defaultAnalytics.capturePageview;
export const getHandoffParams = defaultAnalytics.getHandoffParams;

/**
 * Append the current PostHog anonymous distinct_id and session_id to an
 * outbound Studio URL using the URL hash fragment so cross-subdomain
 * navigation reconciles the landing session with the studio user without
 * setting cookies or leaking IDs in server logs / Referer headers.
 */
export function appendAnalyticsHandoff(
  url: string,
  handoff?: AnalyticsHandoff
): string {
  const source = handoff ?? getHandoffParams();
  const distinctId = sanitizeHandoffId(source.distinctId);
  const sessionId = sanitizeHandoffId(source.sessionId);
  if (!distinctId && !sessionId) return url;

  try {
    const parsed = new URL(url);
    const existingHash = parsed.hash.replace(/^#/, "");
    // Preserve plain anchor fragments (e.g. #pricing) untouched.
    if (existingHash && !existingHash.includes("=")) {
      return url;
    }
    const hashParams = new URLSearchParams(existingHash);
    if (distinctId && !hashParams.has(HANDOFF_DISTINCT_ID_PARAM)) {
      hashParams.set(HANDOFF_DISTINCT_ID_PARAM, distinctId);
    }
    if (sessionId && !hashParams.has(HANDOFF_SESSION_ID_PARAM)) {
      hashParams.set(HANDOFF_SESSION_ID_PARAM, sessionId);
    }
    parsed.hash = hashParams.toString();
    return parsed.toString();
  } catch {
    return url;
  }
}
