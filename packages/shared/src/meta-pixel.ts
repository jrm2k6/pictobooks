import {
  hasMarketingConsent,
  subscribeConsentChanges,
  type NavigatorLike,
} from "./consent.ts";

export const META_PIXEL_SCRIPT_URL =
  "https://connect.facebook.net/en_US/fbevents.js";

const PURCHASE_DEDUPE_STORAGE_PREFIX = "pictobook_meta_purchase_";

export type MetaFbqFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

export type MetaPixelEnv = {
  VITE_META_PIXEL_ID?: string;
};

export type MetaPixelWindowLike = {
  fbq?: MetaFbqFunction;
  _fbq?: MetaFbqFunction;
  location?: {
    hostname?: string;
    href?: string;
  };
  sessionStorage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
};

export type MetaPixelScriptElement = {
  async: boolean;
  src: string;
  dataset?: Record<string, string | undefined>;
};

export type MetaPixelDocumentLike = {
  cookie?: string;
  head?: {
    appendChild(node: MetaPixelScriptElement): unknown;
  } | null;
  createElement(tagName: string): MetaPixelScriptElement;
  querySelector?(selector: string): unknown;
};

export type InitiateCheckoutParams = {
  value?: number;
  currency?: string;
  numItems?: number;
};

export type PurchaseParams = {
  value: number;
  currency: string;
  eventId: string;
  numItems?: number;
};

function isPagesDevHostname(hostname?: string | null): boolean {
  if (typeof hostname !== "string") return false;
  const normalized = hostname.trim().toLowerCase();
  return normalized === "pages.dev" || normalized.endsWith(".pages.dev");
}

function normalizeCurrency(currency?: string | null): string | undefined {
  if (typeof currency !== "string") return undefined;
  const trimmed = currency.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(trimmed) ? trimmed : undefined;
}

function normalizeAmount(value?: number | null): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.round(value * 100) / 100;
}

function normalizeNumItems(numItems?: number | null): number | undefined {
  if (
    typeof numItems !== "number" ||
    !Number.isInteger(numItems) ||
    numItems <= 0
  ) {
    return undefined;
  }
  return numItems;
}

/**
 * Creates a strictly consent-gated Meta Pixel controller.
 *
 * Guarantees:
 * - Never loads `fbevents.js` or calls `fbq` when `VITE_META_PIXEL_ID` is empty,
 *   on `*.pages.dev` previews, or when marketing consent is not explicitly `true`.
 * - Dynamically loads `fbevents.js` once when consent is granted, initializes
 *   with `pixelId`, and fires `PageView`.
 * - Only exposes standard commerce events (`PageView`, `InitiateCheckout`,
 *   `Purchase`) with sanitized financial fields — never child names, photo
 *   metadata, or book titles.
 */
export function createMetaPixel({
  env,
  pixelId: explicitPixelId,
  hostname,
  win,
  doc,
  nav,
  hasConsent,
  autoSubscribe = true,
}: {
  env?: MetaPixelEnv;
  pixelId?: string;
  hostname?: string;
  win?: MetaPixelWindowLike | null;
  doc?: MetaPixelDocumentLike | null;
  nav?: NavigatorLike | null;
  hasConsent?: () => boolean;
  autoSubscribe?: boolean;
} = {}) {
  let initialized = false;
  let revokedInTab = false;
  let lastPageViewUrl: string | null = null;
  const trackedPurchaseEventIds = new Set<string>();

  function getWindow(): MetaPixelWindowLike | null {
    if (win !== undefined) return win;
    return typeof window !== "undefined"
      ? (window as unknown as MetaPixelWindowLike)
      : null;
  }

  function getDocument(): MetaPixelDocumentLike | null {
    if (doc !== undefined) return doc;
    return typeof document !== "undefined"
      ? (document as unknown as MetaPixelDocumentLike)
      : null;
  }

  function resolvePixelId(): string {
    const raw = explicitPixelId ?? env?.VITE_META_PIXEL_ID ?? "";
    return typeof raw === "string" ? raw.trim() : "";
  }

  function isHostAllowed(): boolean {
    const currentHostname = hostname ?? getWindow()?.location?.hostname;
    return !isPagesDevHostname(currentHostname);
  }

  function isConsentGranted(): boolean {
    if (hasConsent) {
      return hasConsent();
    }
    const targetDoc = getDocument();
    return hasMarketingConsent({
      cookieString: targetDoc?.cookie,
      nav,
    });
  }

  function ensureScriptAndInit(): MetaFbqFunction | null {
    const targetWin = getWindow();
    const targetDoc = getDocument();
    const pixelId = resolvePixelId();
    if (!targetWin || !targetDoc || !pixelId || !isHostAllowed()) {
      return null;
    }

    if (!targetWin.fbq) {
      const fbqStub: MetaFbqFunction = function (...args: unknown[]) {
        if (fbqStub.callMethod) {
          fbqStub.callMethod(...args);
        } else {
          fbqStub.queue?.push(args);
        }
      };
      fbqStub.push = fbqStub;
      fbqStub.loaded = true;
      fbqStub.version = "2.0";
      fbqStub.queue = [];
      targetWin.fbq = fbqStub;
      if (!targetWin._fbq) {
        targetWin._fbq = fbqStub;
      }
    }

    const existingScript = targetDoc.querySelector?.(
      `script[src="${META_PIXEL_SCRIPT_URL}"]`
    );
    if (!existingScript && targetDoc.head) {
      const script = targetDoc.createElement("script");
      script.async = true;
      script.src = META_PIXEL_SCRIPT_URL;
      targetDoc.head.appendChild(script);
    }

    if (!initialized) {
      targetWin.fbq("init", pixelId);
      initialized = true;
    } else if (revokedInTab) {
      targetWin.fbq("consent", "grant");
      revokedInTab = false;
    }

    return targetWin.fbq;
  }

  function getCurrentUrl(url?: string): string {
    return url ?? getWindow()?.location?.href ?? "";
  }

  function syncConsent(url?: string): boolean {
    if (!resolvePixelId() || !isHostAllowed()) {
      return false;
    }

    if (!isConsentGranted()) {
      const targetWin = getWindow();
      if (initialized && !revokedInTab && targetWin?.fbq) {
        targetWin.fbq("consent", "revoke");
        revokedInTab = true;
      }
      lastPageViewUrl = null;
      return false;
    }

    const fbq = ensureScriptAndInit();
    if (!fbq) return false;

    const currentUrl = getCurrentUrl(url);
    if (lastPageViewUrl !== currentUrl) {
      fbq("track", "PageView");
      lastPageViewUrl = currentUrl;
    }
    return true;
  }

  function trackPageView(url?: string): boolean {
    return syncConsent(url);
  }

  function trackInitiateCheckout(params?: InitiateCheckoutParams): boolean {
    if (!isConsentGranted()) return false;
    const fbq = ensureScriptAndInit();
    if (!fbq) return false;

    const payload: Record<string, string | number> = {};
    const value = normalizeAmount(params?.value);
    const currency = normalizeCurrency(params?.currency);
    const numItems = normalizeNumItems(params?.numItems);
    if (value !== undefined) payload.value = value;
    if (currency !== undefined) payload.currency = currency;
    if (numItems !== undefined) payload.num_items = numItems;

    if (Object.keys(payload).length > 0) {
      fbq("track", "InitiateCheckout", payload);
    } else {
      fbq("track", "InitiateCheckout");
    }
    return true;
  }

  function hasTrackedPurchase(eventId: string): boolean {
    if (trackedPurchaseEventIds.has(eventId)) {
      return true;
    }
    const targetWin = getWindow();
    try {
      return (
        targetWin?.sessionStorage?.getItem(
          `${PURCHASE_DEDUPE_STORAGE_PREFIX}${eventId}`
        ) === "1"
      );
    } catch {
      return false;
    }
  }

  function markPurchaseTracked(eventId: string): void {
    trackedPurchaseEventIds.add(eventId);
    const targetWin = getWindow();
    try {
      targetWin?.sessionStorage?.setItem(
        `${PURCHASE_DEDUPE_STORAGE_PREFIX}${eventId}`,
        "1"
      );
    } catch {
      // Ignore storage errors (private mode, restricted iframe, etc.)
    }
  }

  function trackPurchase(params: PurchaseParams): boolean {
    if (!isConsentGranted()) return false;
    const eventId =
      typeof params?.eventId === "string" ? params.eventId.trim() : "";
    if (!eventId || hasTrackedPurchase(eventId)) {
      return false;
    }
    const value = normalizeAmount(params?.value);
    const currency = normalizeCurrency(params?.currency);
    if (value === undefined || !currency) {
      return false;
    }

    const fbq = ensureScriptAndInit();
    if (!fbq) return false;

    const payload: Record<string, string | number> = {
      value,
      currency,
    };
    const numItems = normalizeNumItems(params?.numItems);
    if (numItems !== undefined) {
      payload.num_items = numItems;
    }

    fbq("track", "Purchase", payload, { eventID: eventId });
    markPurchaseTracked(eventId);
    return true;
  }

  const unsubscribe = autoSubscribe
    ? subscribeConsentChanges(() => {
        syncConsent();
      })
    : () => {};

  return {
    syncConsent,
    trackPageView,
    trackInitiateCheckout,
    trackPurchase,
    isInitialized: () => initialized,
    unsubscribe,
  };
}
