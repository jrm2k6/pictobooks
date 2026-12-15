import React from "react";
import { useClerk, useUser } from "@clerk/react";
import { Link, useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { openCookieSettings } from "./cookie-consent-banner.jsx";
import { LanguageSwitcher } from "./language-switcher.jsx";
import styles from "./app-shell.module.css";

function UserMenu() {
  const { t } = useTranslation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [open, setOpen] = React.useState(false);

  const initials =
    user?.firstName?.[0] ??
    user?.emailAddresses?.[0]?.emailAddress?.[0]?.toUpperCase() ??
    "?";
  const displayName = user?.firstName
    ? t("common.userBooks", { name: user.firstName })
    : t("common.myBooks");

  return (
    <div className={styles.userMenuWrap}>
      <button className={styles.userMenuBtn} onClick={() => setOpen(v => !v)}>
        <span className={styles.userAvatar}>{initials}</span>
        {displayName}
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 4l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <>
          <div
            className={styles.userMenuOverlay}
            onClick={() => setOpen(false)}
          />
          <div className={styles.userMenuDropdown}>
            <button
              className={styles.userMenuAction}
              onClick={() => {
                setOpen(false);
                signOut({ redirectUrl: "/sign-in" });
              }}
            >
              {t("common.signOut")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function AppShell({ children }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <a href="/" className={styles.brand}>
            <img src="/images/pictobook-logo.webp" alt="" height="28" />
            pictobook
          </a>
          <nav className={styles.nav}>
            <Link
              to="/books"
              className={styles.navLink}
              data-active={pathname === "/books" || undefined}
            >
              {t("common.myBooks")}
            </Link>
            <Link
              to="/gifts"
              className={styles.navLink}
              data-active={
                pathname === "/gifts" ||
                pathname.startsWith("/gifts/") ||
                pathname === "/gift" ||
                undefined
              }
            >
              {t("common.myGifts")}
            </Link>
          </nav>
        </div>
        <div className={styles.headerRight}>
          <LanguageSwitcher />
          <UserMenu />
        </div>
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <span>
          {t("common.needHelp")}{" "}
          <a href="mailto:support@pictobook.app" className={styles.supportLink}>
            support@pictobook.app
          </a>
        </span>
        <span aria-hidden="true" className={styles.footerSep}>
          ·
        </span>
        <button
          type="button"
          className={styles.cookieSettingsBtn}
          onClick={openCookieSettings}
        >
          {t("common.cookieSettings")}
        </button>
      </footer>
    </div>
  );
}
