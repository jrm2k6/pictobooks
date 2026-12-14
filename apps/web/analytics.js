import posthog from "posthog-js";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export function isPagesDevHostname(hostname) {
  if (typeof hostname !== "string") return false;
  const normalized = hostname.trim().toLowerCase();
  return normalized === "pages.dev" || normalized.endsWith(".pages.dev");
}

function sanitizePersonProperties(properties) {
  if (!properties || typeof properties !== "object") return undefined;
  const cleaned = {};
  for (const key of Object.keys(properties).sort()) {
    const value = properties[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) cleaned[key] = trimmed;
    } else if (typeof value === "number" || typeof value === "boolean") {
      cleaned[key] = value;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Extract safe, non-empty PostHog person properties from a Clerk user object.
 * Only includes account-level identity fields (email, name) — never child
 * names, book titles, or photo data.
 */
export function extractClerkPersonProperties(user) {
  if (!user || typeof user !== "object") return undefined;
  const email =
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses?.[0]?.emailAddress;
  const name =
    user.fullName ||
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    undefined;
  return sanitizePersonProperties({ email, name });
}

/**
 * Create a privacy-safe PostHog analytics wrapper.
 * When `VITE_POSTHOG_KEY` is missing or empty, all methods cleanly no-op
 * without initializing PostHog or making network requests.
 *
 * @param {object} [deps]
 * @param {{ init: Function, capture: Function, identify: Function, reset: Function }} [deps.client]
 * @param {Record<string, string | undefined>} [deps.env]
 */
export function createAnalytics({
  client = posthog,
  env = import.meta.env ?? {},
  hostname,
} = {}) {
  let initialized = false;
  let identifiedSignature = null;

  function initAnalytics() {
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

  function captureEvent(name, props) {
    if (!initialized || !name) return;
    if (props && Object.keys(props).length > 0) {
      client.capture(name, props);
    } else {
      client.capture(name);
    }
  }

  function capturePageview(url) {
    if (!initialized) return;
    const currentUrl =
      url ?? (typeof window !== "undefined" ? window.location.href : undefined);
    if (currentUrl) {
      client.capture("$pageview", { $current_url: currentUrl });
    } else {
      client.capture("$pageview");
    }
  }

  function identifyUser(userId, properties) {
    if (!initialized || !userId) return;
    const cleanProps = sanitizePersonProperties(properties);
    const signature = JSON.stringify([userId, cleanProps ?? null]);
    if (identifiedSignature === signature) return;
    if (cleanProps) {
      client.identify(userId, cleanProps);
    } else {
      client.identify(userId);
    }
    identifiedSignature = signature;
  }

  function resetAnalytics() {
    if (!initialized) return;
    client.reset();
    identifiedSignature = null;
  }

  return {
    initAnalytics,
    captureEvent,
    capturePageview,
    identifyUser,
    resetAnalytics,
  };
}

const defaultAnalytics = createAnalytics();

export const initAnalytics = defaultAnalytics.initAnalytics;
export const captureEvent = defaultAnalytics.captureEvent;
export const capturePageview = defaultAnalytics.capturePageview;
export const identifyUser = defaultAnalytics.identifyUser;
export const resetAnalytics = defaultAnalytics.resetAnalytics;
