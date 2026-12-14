import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  SUPPORTED_CURRENCIES,
  SUPPORTED_LOCALES,
  appendLocaleParam,
  currencyForLocale,
  detectBrowserLocale,
  formatPrice,
  getLocaleFromPath,
  localizePath,
  normalizeLocale,
  persistLocale,
  readPersistedLocale,
  resolveAppLocale,
  stripLocalePrefix,
} from "./i18n.ts";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(
  globalThis,
  "document"
);
const originalNavigator = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator"
);

function restoreGlobals() {
  if (originalWindow) {
    Object.defineProperty(globalThis, "window", originalWindow);
  } else {
    delete (globalThis as Record<string, unknown>).window;
  }

  if (originalDocument) {
    Object.defineProperty(globalThis, "document", originalDocument);
  } else {
    delete (globalThis as Record<string, unknown>).document;
  }

  if (originalNavigator) {
    Object.defineProperty(globalThis, "navigator", originalNavigator);
  } else {
    delete (globalThis as Record<string, unknown>).navigator;
  }
}

function mockBrowserEnv(options: {
  hostname?: string;
  search?: string;
  cookie?: string;
  storage?: Record<string, string>;
  throwOnStorage?: boolean;
  languages?: readonly string[];
  language?: string;
}) {
  const store = new Map<string, string>(Object.entries(options.storage ?? {}));
  const localStorage = {
    getItem(key: string) {
      if (options.throwOnStorage) {
        throw new Error("Storage disabled");
      }
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options.throwOnStorage) {
        throw new Error("Storage disabled");
      }
      store.set(key, value);
    },
  };

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      location: {
        hostname: options.hostname ?? "localhost",
        search: options.search ?? "",
      },
      localStorage,
    },
  });

  const doc = {
    cookie: options.cookie ?? "",
  };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: doc,
  });

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: {
      languages: options.languages,
      language: options.language ?? "",
    },
  });

  return { store, doc };
}

afterEach(() => {
  restoreGlobals();
});

describe("constants", () => {
  it("exposes expected locales, currencies, and storage keys", () => {
    assert.deepEqual(SUPPORTED_LOCALES, ["en", "fr"]);
    assert.equal(DEFAULT_LOCALE, "en");
    assert.deepEqual(SUPPORTED_CURRENCIES, ["USD", "EUR"]);
    assert.equal(LOCALE_COOKIE_NAME, "pictobook_locale");
    assert.equal(LOCALE_STORAGE_KEY, "pictobook_locale");
  });
});

describe("normalizeLocale", () => {
  it("normalizes supported locales and regional variants", () => {
    assert.equal(normalizeLocale("en"), "en");
    assert.equal(normalizeLocale("en-US"), "en");
    assert.equal(normalizeLocale("en-GB"), "en");
    assert.equal(normalizeLocale("EN_US"), "en");
    assert.equal(normalizeLocale("fr"), "fr");
    assert.equal(normalizeLocale("fr-FR"), "fr");
    assert.equal(normalizeLocale("fr-CA"), "fr");
    assert.equal(normalizeLocale("  FR_be  "), "fr");
  });

  it("returns null for empty or unsupported values", () => {
    assert.equal(normalizeLocale(null), null);
    assert.equal(normalizeLocale(undefined), null);
    assert.equal(normalizeLocale(""), null);
    assert.equal(normalizeLocale("   "), null);
    assert.equal(normalizeLocale("es-ES"), null);
    assert.equal(normalizeLocale("de"), null);
    assert.equal(normalizeLocale("french"), null);
  });
});

describe("currencyForLocale", () => {
  it("maps fr to EUR and en to USD", () => {
    assert.equal(currencyForLocale("fr"), "EUR");
    assert.equal(currencyForLocale("en"), "USD");
  });
});

describe("formatPrice", () => {
  it("formats USD and EUR prices consistently", () => {
    assert.equal(formatPrice(499, "USD", "en"), "$4.99");
    assert.equal(formatPrice(499, "EUR", "fr"), "4,99 €");
    assert.equal(formatPrice(499, "EUR", "en"), "€4.99");
    assert.equal(formatPrice(0, "USD", "en"), "$0.00");
    assert.equal(formatPrice(0, "EUR", "fr"), "0,00 €");
    assert.equal(formatPrice(1999, "EUR", "fr"), "19,99 €");
    assert.equal(formatPrice(100000, "USD", "en"), "$1,000.00");
  });

  it("defaults locale based on currency when omitted", () => {
    assert.equal(formatPrice(499, "USD"), "$4.99");
    assert.equal(formatPrice(499, "EUR"), "4,99 €");
  });

  it("does not contain narrow or non-breaking spaces", () => {
    const formatted = formatPrice(123456, "EUR", "fr");
    assert.equal(/[\u00a0\u202f]/.test(formatted), false);
  });
});

describe("path helpers", () => {
  it("getLocaleFromPath detects /fr prefix without false positives", () => {
    assert.equal(getLocaleFromPath("/"), "en");
    assert.equal(getLocaleFromPath("/legal/privacy-policy"), "en");
    assert.equal(getLocaleFromPath("/friends"), "en");
    assert.equal(getLocaleFromPath("/frame/1"), "en");
    assert.equal(getLocaleFromPath("/fr"), "fr");
    assert.equal(getLocaleFromPath("/fr/"), "fr");
    assert.equal(getLocaleFromPath("/fr/legal/privacy-policy"), "fr");
    assert.equal(getLocaleFromPath("/fr?utm_source=test"), "fr");
  });

  it("stripLocalePrefix removes /fr cleanly", () => {
    assert.equal(stripLocalePrefix("/fr"), "/");
    assert.equal(stripLocalePrefix("/fr/"), "/");
    assert.equal(
      stripLocalePrefix("/fr/legal/privacy-policy"),
      "/legal/privacy-policy"
    );
    assert.equal(stripLocalePrefix("/privacy"), "/privacy");
    assert.equal(stripLocalePrefix("/friends"), "/friends");
    assert.equal(stripLocalePrefix("/"), "/");
    assert.equal(stripLocalePrefix(""), "/");
    assert.equal(stripLocalePrefix("/fr?a=1#top"), "/?a=1#top");
  });

  it("localizePath produces canonical EN and FR paths", () => {
    assert.equal(localizePath("/", "fr"), "/fr");
    assert.equal(localizePath("/fr", "fr"), "/fr");
    assert.equal(
      localizePath("/legal/privacy-policy", "fr"),
      "/fr/legal/privacy-policy"
    );
    assert.equal(
      localizePath("/fr/legal/privacy-policy", "fr"),
      "/fr/legal/privacy-policy"
    );
    assert.equal(
      localizePath("/fr/legal/privacy-policy", "en"),
      "/legal/privacy-policy"
    );
    assert.equal(localizePath("/fr", "en"), "/");
    assert.equal(localizePath("/", "en"), "/");
    assert.equal(localizePath("/friends", "fr"), "/fr/friends");
    assert.equal(localizePath("/friends", "en"), "/friends");
    assert.equal(localizePath("/?a=1#pricing", "fr"), "/fr?a=1#pricing");
    assert.equal(localizePath("/fr?a=1#pricing", "en"), "/?a=1#pricing");
  });
});

describe("SSR safety", () => {
  it("safely handles missing window, document, and navigator", () => {
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).document;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    assert.equal(readPersistedLocale(), null);
    assert.doesNotThrow(() => persistLocale("fr"));
    assert.equal(detectBrowserLocale(), "en");
    assert.equal(resolveAppLocale(), "en");
  });
});

describe("browser locale persistence and resolution", () => {
  it("prioritizes URL ?lang= over cookie and localStorage", () => {
    mockBrowserEnv({
      search: "?lang=fr",
      cookie: "pictobook_locale=en",
      storage: { pictobook_locale: "en" },
    });
    assert.equal(readPersistedLocale(), "fr");
    assert.equal(resolveAppLocale(), "fr");
  });

  it("falls back from cookie to localStorage when URL param is absent or invalid", () => {
    mockBrowserEnv({
      search: "?lang=es",
      cookie: "other=1; pictobook_locale=fr; foo=bar",
      storage: { pictobook_locale: "en" },
    });
    assert.equal(readPersistedLocale(), "fr");

    mockBrowserEnv({
      search: "",
      cookie: "other=1",
      storage: { pictobook_locale: "fr-CA" },
    });
    assert.equal(readPersistedLocale(), "fr");
  });

  it("handles localStorage errors gracefully", () => {
    mockBrowserEnv({
      throwOnStorage: true,
      languages: ["fr-FR"],
    });
    assert.equal(readPersistedLocale(), null);
    assert.doesNotThrow(() => persistLocale("fr"));
    assert.equal(resolveAppLocale(), "fr");
  });

  it("persists to localStorage and sets cookie without domain on localhost", () => {
    const { store, doc } = mockBrowserEnv({ hostname: "localhost" });
    persistLocale("fr");
    assert.equal(store.get(LOCALE_STORAGE_KEY), "fr");
    assert.equal(
      doc.cookie,
      "pictobook_locale=fr; path=/; max-age=31536000; SameSite=Lax"
    );
  });

  it("adds shared .pictobook.app cookie domain only on pictobook.app hosts", () => {
    const root = mockBrowserEnv({ hostname: "pictobook.app" });
    persistLocale("fr");
    assert.equal(
      root.doc.cookie,
      "pictobook_locale=fr; path=/; max-age=31536000; SameSite=Lax; domain=.pictobook.app"
    );

    const sub = mockBrowserEnv({ hostname: "studio.pictobook.app" });
    persistLocale("en");
    assert.equal(
      sub.doc.cookie,
      "pictobook_locale=en; path=/; max-age=31536000; SameSite=Lax; domain=.pictobook.app"
    );

    const lookalike = mockBrowserEnv({ hostname: "notpictobook.app" });
    persistLocale("fr");
    assert.equal(
      lookalike.doc.cookie,
      "pictobook_locale=fr; path=/; max-age=31536000; SameSite=Lax"
    );
  });

  it("detects browser locale from navigator.languages and navigator.language", () => {
    mockBrowserEnv({ languages: ["es-ES", "fr-CA", "en-US"] });
    assert.equal(detectBrowserLocale(), "fr");

    mockBrowserEnv({ languages: ["en-GB", "fr-FR"] });
    assert.equal(detectBrowserLocale(), "en");

    mockBrowserEnv({ languages: [], language: "fr-FR" });
    assert.equal(detectBrowserLocale(), "fr");

    mockBrowserEnv({ languages: ["de-DE"], language: "de-DE" });
    assert.equal(detectBrowserLocale(), "en");
  });
});

describe("appendLocaleParam", () => {
  it("adds or updates lang param while preserving query params and hash", () => {
    assert.equal(
      appendLocaleParam("https://studio.pictobook.app/books", "fr"),
      "https://studio.pictobook.app/books?lang=fr"
    );
    assert.equal(
      appendLocaleParam(
        "https://studio.pictobook.app/books?page=2&lang=en#top",
        "fr"
      ),
      "https://studio.pictobook.app/books?page=2&lang=fr#top"
    );
    assert.equal(
      appendLocaleParam("/books?foo=bar#section", "en"),
      "/books?foo=bar&lang=en#section"
    );
  });
});
