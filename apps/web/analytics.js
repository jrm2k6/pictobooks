import posthog from "posthog-js";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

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
} = {}) {
  let initialized = false;
  let identifiedUserId = null;

  function initAnalytics() {
    if (initialized) return true;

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

  function identifyUser(userId) {
    if (!initialized || !userId) return;
    if (identifiedUserId === userId) return;
    client.identify(userId);
    identifiedUserId = userId;
  }

  function resetAnalytics() {
    if (!initialized) return;
    client.reset();
    identifiedUserId = null;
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
