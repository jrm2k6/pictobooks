import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  localizePath,
  normalizeLocale,
  persistLocale,
  resolveAppLocale,
} from "@pictobook/shared/i18n";
import { en } from "./en.js";
import { fr } from "./fr.js";

const MARKETING_ORIGIN = "https://pictobook.app";

function readUrlLocaleParam() {
  if (typeof window === "undefined" || !window.location?.search) {
    return null;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeLocale(params.get("lang"));
  } catch {
    return null;
  }
}

function syncDocumentLang(locale) {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = locale;
  }
}

const urlLocale = readUrlLocaleParam();
const initialLocale = resolveAppLocale();

if (urlLocale) {
  persistLocale(urlLocale);
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      fr: { translation: fr },
    },
    lng: initialLocale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    interpolation: {
      escapeValue: false,
    },
  });
}

syncDocumentLang(initialLocale);

i18n.on("languageChanged", lng => {
  const normalized = normalizeLocale(lng) ?? DEFAULT_LOCALE;
  syncDocumentLang(normalized);
});

/**
 * Returns the active normalized locale (`"en"` or `"fr"`).
 */
export function getActiveLocale() {
  return (
    normalizeLocale(i18n.resolvedLanguage ?? i18n.language) ?? DEFAULT_LOCALE
  );
}

/**
 * Switches the app locale, updates `document.documentElement.lang`, and
 * persists the preference in cookie + localStorage.
 *
 * @param {string} nextLocale
 */
export function setAppLocale(nextLocale) {
  const normalized = normalizeLocale(nextLocale);
  if (!normalized) return;
  persistLocale(normalized);
  void i18n.changeLanguage(normalized);
}

/**
 * Builds a marketing site URL (`https://pictobook.app/...`) respecting the
 * active locale (`/fr` prefix in French).
 *
 * @param {string} [path="/"]
 * @param {string} [locale]
 * @returns {string}
 */
export function marketingUrl(path = "/", locale = getActiveLocale()) {
  const activeLocale = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  const localizedPath = localizePath(path, activeLocale);
  return `${MARKETING_ORIGIN}${localizedPath}`;
}

export { i18n };
export default i18n;
