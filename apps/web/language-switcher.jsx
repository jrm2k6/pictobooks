import React from "react";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LOCALES } from "@pictobook/shared/i18n";
import { getActiveLocale, setAppLocale } from "./i18n/index.js";
import styles from "./language-switcher.module.css";

export function LanguageSwitcher({ className = "" }) {
  const { t } = useTranslation();
  const activeLocale = getActiveLocale();

  return (
    <div
      className={`${styles.switcher} ${className}`.trim()}
      role="group"
      aria-label={t("languageSwitcher.label")}
    >
      {SUPPORTED_LOCALES.map((code, index) => {
        const isActive = activeLocale === code;
        return (
          <React.Fragment key={code}>
            {index > 0 && (
              <span className={styles.divider} aria-hidden="true">
                |
              </span>
            )}
            <button
              type="button"
              className={`${styles.btn} ${isActive ? styles.btnActive : ""}`}
              aria-pressed={isActive}
              aria-label={t(`languageSwitcher.${code}`)}
              onClick={() => setAppLocale(code)}
            >
              {code.toUpperCase()}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
