import posthog from "posthog-js";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export const UTM_PARAM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
];

const UTM_SESSION_STORAGE_KEY = "pictobook:utm_params";
const CHECKOUT_COMPLETED_STORAGE_KEY = "pictobook:checkout_completed_orders";
const MAX_UTM_VALUE_LENGTH = 128;
const MAX_TRACKED_ORDER_IDS = 25;

export function extractUtmParams(searchOrUrl) {
  if (typeof searchOrUrl !== "string" || !searchOrUrl.trim()) return {};
  let search = searchOrUrl;
  if (/^https?:\/\//i.test(searchOrUrl)) {
    try {
      search = new URL(searchOrUrl).search;
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(search);
  const result = {};
  for (const key of UTM_PARAM_KEYS) {
    const value = params.get(key)?.trim();
    if (value) {
      result[key] = value.slice(0, MAX_UTM_VALUE_LENGTH);
    }
  }
  return result;
}

function readSessionJson(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionJson(storage, key, value) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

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
  search,
  storage,
} = {}) {
  let initialized = false;
  let identifiedSignature = null;
  let activeUtms = {};
  const trackedCheckoutOrderIds = new Set();

  function getSessionStorage() {
    if (storage !== undefined) return storage;
    try {
      return typeof window !== "undefined" ? window.sessionStorage : null;
    } catch {
      return null;
    }
  }

  function hydrateUtms(searchOrUrl) {
    const session = getSessionStorage();
    const incoming = extractUtmParams(
      searchOrUrl ??
        search ??
        (typeof window !== "undefined" ? window.location?.search : undefined)
    );
    if (Object.keys(incoming).length > 0) {
      activeUtms = incoming;
      writeSessionJson(session, UTM_SESSION_STORAGE_KEY, incoming);
      return;
    }
    if (Object.keys(activeUtms).length === 0) {
      const stored = readSessionJson(session, UTM_SESSION_STORAGE_KEY);
      if (stored && typeof stored === "object") {
        const sanitized = {};
        for (const key of UTM_PARAM_KEYS) {
          if (typeof stored[key] === "string" && stored[key].trim()) {
            sanitized[key] = stored[key].trim().slice(0, MAX_UTM_VALUE_LENGTH);
          }
        }
        activeUtms = sanitized;
      }
    }
  }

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

    hydrateUtms();
    initialized = true;
    return true;
  }

  function mergeUtms(props) {
    const hasUtms = Object.keys(activeUtms).length > 0;
    const hasProps = Boolean(props && Object.keys(props).length > 0);
    if (!hasUtms && !hasProps) return undefined;
    if (!hasUtms) return props;
    if (!hasProps) return { ...activeUtms };
    return { ...activeUtms, ...props };
  }

  function captureEvent(name, props) {
    if (!initialized || !name) return;
    const merged = mergeUtms(props);
    if (merged) {
      client.capture(name, merged);
    } else {
      client.capture(name);
    }
  }

  function captureCheckoutCompleted(props) {
    if (!initialized) return false;
    const orderId =
      typeof props?.orderId === "string" ? props.orderId.trim() : "";
    if (orderId) {
      if (trackedCheckoutOrderIds.has(orderId)) return false;
      const session = getSessionStorage();
      const storedIds = readSessionJson(
        session,
        CHECKOUT_COMPLETED_STORAGE_KEY
      );
      if (Array.isArray(storedIds) && storedIds.includes(orderId)) {
        trackedCheckoutOrderIds.add(orderId);
        return false;
      }
      trackedCheckoutOrderIds.add(orderId);
      const nextIds = Array.isArray(storedIds)
        ? [...storedIds.filter(id => typeof id === "string"), orderId].slice(
            -MAX_TRACKED_ORDER_IDS
          )
        : [orderId];
      writeSessionJson(session, CHECKOUT_COMPLETED_STORAGE_KEY, nextIds);
    }
    captureEvent("checkout_completed", props);
    return true;
  }

  function capturePageview(url) {
    if (!initialized) return;
    const currentUrl =
      url ?? (typeof window !== "undefined" ? window.location.href : undefined);
    if (currentUrl) {
      hydrateUtms(currentUrl);
    }
    const merged = mergeUtms(
      currentUrl ? { $current_url: currentUrl } : undefined
    );
    if (merged) {
      client.capture("$pageview", merged);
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
    captureCheckoutCompleted,
    capturePageview,
    identifyUser,
    resetAnalytics,
  };
}

const defaultAnalytics = createAnalytics();

export const initAnalytics = defaultAnalytics.initAnalytics;
export const captureEvent = defaultAnalytics.captureEvent;
export const captureCheckoutCompleted =
  defaultAnalytics.captureCheckoutCompleted;
export const capturePageview = defaultAnalytics.capturePageview;
export const identifyUser = defaultAnalytics.identifyUser;
export const resetAnalytics = defaultAnalytics.resetAnalytics;
