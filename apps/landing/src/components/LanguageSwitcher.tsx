import {
  SUPPORTED_LOCALES,
  getLocaleFromPath,
  persistLocale,
  type Locale,
} from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { resolveLocalizedRoute } from "@/localizedRoutes";

interface LanguageSwitcherProps {
  className?: string;
}

export default function LanguageSwitcher({
  className = "",
}: LanguageSwitcherProps) {
  const [location, setLocation] = useLocation();
  const { t } = useTranslation("common");
  const currentLocale = getLocaleFromPath(location);

  const handleSelect = (nextLocale: Locale) => {
    persistLocale(nextLocale);
    if (nextLocale !== currentLocale) {
      setLocation(resolveLocalizedRoute(location, nextLocale));
    }
  };

  return (
    <div
      role="group"
      aria-label={t("nav.languageSelector")}
      className={`inline-flex items-center rounded-full border border-[oklch(0.22_0.04_255)/15] bg-white/80 p-0.5 text-xs font-bold ${className}`}
      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
    >
      {SUPPORTED_LOCALES.map(locale => {
        const isActive = locale === currentLocale;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={isActive}
            onClick={() => handleSelect(locale)}
            className={`rounded-full px-2.5 py-1 uppercase tracking-wide transition-colors ${
              isActive
                ? "bg-[oklch(0.22_0.04_255)] text-white shadow-xs"
                : "text-[oklch(0.35_0.03_255)] hover:text-[oklch(0.65_0.18_30)]"
            }`}
          >
            {locale}
          </button>
        );
      })}
    </div>
  );
}
