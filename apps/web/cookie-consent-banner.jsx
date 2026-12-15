import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  getConsentStatus,
  shouldShowConsentBanner,
  subscribeConsentChanges,
  writeConsentChoice,
} from "@pictobook/shared/consent";
import { useTranslation } from "react-i18next";
import { getActiveLocale, marketingUrl } from "./i18n/index.js";
import styles from "./cookie-consent-banner.module.css";

const OPEN_COOKIE_SETTINGS_EVENT = "pictobook:open-cookie-settings";

export function openCookieSettings() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
  }
}

export function CookieConsentBanner() {
  const { t } = useTranslation();
  const locale = getActiveLocale();

  const [status, setStatus] = useState(() => getConsentStatus());
  const [visible, setVisible] = useState(() => shouldShowConsentBanner());
  const [reopened, setReopened] = useState(false);

  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const closeBanner = useCallback(() => {
    setVisible(false);
    setReopened(false);
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && typeof prev.focus === "function") {
      prev.focus();
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeConsentChanges(state => {
      setStatus(state.marketing ? "granted" : "denied");
    });

    const handleOpenSettings = () => {
      if (document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      setStatus(getConsentStatus());
      setReopened(true);
      setVisible(true);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
    return () => {
      unsubscribe();
      window.removeEventListener(
        OPEN_COOKIE_SETTINGS_EVENT,
        handleOpenSettings
      );
    };
  }, []);

  useEffect(() => {
    if (!visible || !reopened) return;
    dialogRef.current?.focus();

    const handleKeyDown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeBanner();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [visible, reopened, closeBanner]);

  if (!visible) {
    return null;
  }

  function handleChoice(marketing) {
    writeConsentChoice(marketing);
    setStatus(marketing ? "granted" : "denied");
    closeBanner();
  }

  return (
    <aside
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-label={t("cookieBanner.regionLabel")}
      className={styles.banner}
    >
      <div className={styles.header}>
        <h2 className={styles.title}>{t("cookieBanner.title")}</h2>
        {reopened && (
          <button
            type="button"
            className={styles.closeBtn}
            onClick={closeBanner}
          >
            {t("cookieBanner.close")}
          </button>
        )}
      </div>

      <p className={styles.description}>
        {t("cookieBanner.description")}{" "}
        <a
          href={marketingUrl("/legal/cookies", locale)}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.policyLink}
        >
          {t("cookieBanner.policyLink")}
        </a>
        .
      </p>

      {reopened && status !== "unset" && (
        <p className={styles.status}>
          {status === "granted"
            ? t("cookieBanner.statusGranted")
            : t("cookieBanner.statusDenied")}
        </p>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.choiceBtn}
          onClick={() => handleChoice(false)}
        >
          {t("cookieBanner.decline")}
        </button>
        <button
          type="button"
          className={styles.choiceBtn}
          onClick={() => handleChoice(true)}
        >
          {t("cookieBanner.accept")}
        </button>
      </div>
    </aside>
  );
}
