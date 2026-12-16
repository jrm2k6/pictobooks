import { useCallback, useEffect, useRef, useState } from "react";
import {
  getConsentStatus,
  shouldShowConsentBanner,
  subscribeConsentChanges,
  writeConsentChoice,
  type ConsentStatus,
} from "@pictobook/shared/consent";
import { getLocaleFromPath, localizePath } from "@pictobook/shared/i18n";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";

const OPEN_COOKIE_SETTINGS_EVENT = "pictobook:open-cookie-settings";

export function openCookieSettings(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
  }
}

export default function CookieConsentBanner() {
  const [location] = useLocation();
  const locale = getLocaleFromPath(location);
  const { t } = useTranslation("common");

  const [status, setStatus] = useState<ConsentStatus>("unset");
  const [visible, setVisible] = useState<boolean>(false);
  const [reopened, setReopened] = useState<boolean>(false);

  const dialogRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setStatus(getConsentStatus());
    setVisible(shouldShowConsentBanner());
  }, []);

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

    const handleKeyDown = (event: KeyboardEvent) => {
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

  function handleChoice(marketing: boolean) {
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
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 rounded-2xl border border-[oklch(0.9_0.01_80)] bg-white p-5 shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[oklch(0.65_0.18_30)]"
      style={{ fontFamily: "Plus Jakarta Sans, sans-serif" }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          className="text-base font-bold leading-snug"
          style={{
            fontFamily: "Fraunces, serif",
            color: "oklch(0.22 0.04 255)",
          }}
        >
          {t("cookieBanner.title")}
        </h2>
        {reopened && (
          <button
            type="button"
            onClick={closeBanner}
            className="text-xs font-medium text-[oklch(0.45_0.02_255)] hover:text-[oklch(0.22_0.04_255)] transition-colors rounded px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(0.65_0.18_30)]"
          >
            {t("cookieBanner.close")}
          </button>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[oklch(0.35_0.03_255)]">
        {t("cookieBanner.description")}{" "}
        <Link
          href={localizePath("/legal/cookies", locale)}
          className="font-semibold underline underline-offset-2 text-[oklch(0.22_0.04_255)] hover:text-[oklch(0.65_0.18_30)] transition-colors"
        >
          {t("cookieBanner.policyLink")}
        </Link>
        .
      </p>

      {reopened && status !== "unset" && (
        <p className="mt-2 text-xs font-medium text-[oklch(0.45_0.02_255)]">
          {status === "granted"
            ? t("cookieBanner.statusGranted")
            : t("cookieBanner.statusDenied")}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => handleChoice(false)}
          className="btn-navy w-full rounded-full px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(0.65_0.18_30)]"
        >
          {t("cookieBanner.decline")}
        </button>
        <button
          type="button"
          onClick={() => handleChoice(true)}
          className="btn-navy w-full rounded-full px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(0.65_0.18_30)]"
        >
          {t("cookieBanner.accept")}
        </button>
      </div>
    </aside>
  );
}
