import React from "react";
import { useTranslation } from "react-i18next";
import { marketingUrl } from "../i18n/index.js";
import { LanguageSwitcher } from "../language-switcher.jsx";
import styles from "./public-shell.module.css";

export function PublicShell({ children }) {
  const { t } = useTranslation();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <a
          href={marketingUrl("/")}
          className={styles.brand}
          aria-label={t("auth.homeAriaLabel")}
        >
          <img src="/images/pictobook-logo.webp" alt="" height="28" />
          pictobook
        </a>
        <div className={styles.headerRight}>
          <LanguageSwitcher />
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
      </footer>
    </div>
  );
}
