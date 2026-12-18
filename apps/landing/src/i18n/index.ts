import { useEffect, useState } from "react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LOCALE,
  getLocaleFromPath,
  appendLocaleParam,
  type Locale,
} from "@pictobook/shared/i18n";
import { appendAnalyticsHandoff } from "../lib/analytics";
import enCommon from "./locales/en/common";
import enHome from "./locales/en/home";
import enLegal from "./locales/en/legal";
import frCommon from "./locales/fr/common";
import frHome from "./locales/fr/home";
import frLegal from "./locales/fr/legal";

export const resources = {
  en: {
    common: enCommon,
    home: enHome,
    legal: enLegal,
  },
  fr: {
    common: frCommon,
    home: frHome,
    legal: frLegal,
  },
} as const;

const initialLocale: Locale =
  typeof window !== "undefined"
    ? getLocaleFromPath(window.location.pathname)
    : DEFAULT_LOCALE;

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLocale,
    fallbackLng: DEFAULT_LOCALE,
    defaultNS: "home",
    ns: ["common", "home", "legal"],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

if (typeof document !== "undefined") {
  document.documentElement.lang = initialLocale;
}

const DEFAULT_STUDIO_URL = "https://studio.pictobook.app";

export const UTM_PARAM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

const MAX_UTM_VALUE_LENGTH = 128;

export function appendUtmParams(url: string, search?: string): string {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  if (!rawSearch) return url;

  const incoming = new URLSearchParams(rawSearch);
  const utmEntries: Array<[string, string]> = [];
  for (const key of UTM_PARAM_KEYS) {
    const value = incoming.get(key)?.trim();
    if (value) {
      utmEntries.push([key, value.slice(0, MAX_UTM_VALUE_LENGTH)]);
    }
  }
  if (utmEntries.length === 0) return url;

  try {
    const parsed = new URL(url);
    for (const [key, value] of utmEntries) {
      if (!parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, value);
      }
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export function getStudioUrl(
  locale: Locale,
  options: { includeUtms?: boolean; search?: string } = {}
): string {
  const baseUrl =
    import.meta.env.VITE_APP_URL?.trim().replace(/\/$/, "") ||
    DEFAULT_STUDIO_URL;
  const localized =
    locale === "fr" ? appendLocaleParam(baseUrl, "fr") : baseUrl;
  return options.includeUtms === false
    ? localized
    : appendUtmParams(localized, options.search);
}

export function getGiftUrl(
  locale: Locale,
  options: { includeUtms?: boolean; search?: string } = {}
): string {
  const baseUrl =
    import.meta.env.VITE_APP_URL?.trim().replace(/\/$/, "") ||
    DEFAULT_STUDIO_URL;
  const giftUrl = `${baseUrl}/gift`;
  const localized =
    locale === "fr" ? appendLocaleParam(giftUrl, "fr") : giftUrl;
  return options.includeUtms === false
    ? localized
    : appendUtmParams(localized, options.search);
}

export function useStudioUrls(locale: Locale): {
  studioUrl: string;
  giftUrl: string;
} {
  const baseStudioUrl = getStudioUrl(locale);
  const baseGiftUrl = getGiftUrl(locale);
  const [studioUrl, setStudioUrl] = useState(baseStudioUrl);
  const [giftUrl, setGiftUrl] = useState(baseGiftUrl);

  useEffect(() => {
    setStudioUrl(appendAnalyticsHandoff(baseStudioUrl));
    setGiftUrl(appendAnalyticsHandoff(baseGiftUrl));
  }, [baseStudioUrl, baseGiftUrl]);

  return { studioUrl, giftUrl };
}

export default i18n;
