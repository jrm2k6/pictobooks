import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LOCALE,
  getLocaleFromPath,
  appendLocaleParam,
  type Locale,
} from "@pictobook/shared/i18n";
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

export function getStudioUrl(locale: Locale): string {
  const baseUrl =
    import.meta.env.VITE_APP_URL?.trim().replace(/\/$/, "") ||
    DEFAULT_STUDIO_URL;
  return locale === "fr" ? appendLocaleParam(baseUrl, "fr") : baseUrl;
}

export function getGiftUrl(locale: Locale): string {
  const baseUrl =
    import.meta.env.VITE_APP_URL?.trim().replace(/\/$/, "") ||
    DEFAULT_STUDIO_URL;
  const giftUrl = `${baseUrl}/gift`;
  return locale === "fr" ? appendLocaleParam(giftUrl, "fr") : giftUrl;
}

export default i18n;
