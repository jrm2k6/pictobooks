import React from "react";
import { Link } from "@tanstack/react-router";
import styles from "./admin-nav.module.css";

const ADMIN_TABS = [
  { to: "/admin", label: "Costs & invites" },
  { to: "/admin/book-limits", label: "Book limits" },
  { to: "/admin/gift-vouchers", label: "Gift vouchers" },
];

export function AdminNav() {
  return (
    <nav className={styles.nav} aria-label="Admin sections">
      {ADMIN_TABS.map(tab => (
        <Link
          key={tab.to}
          to={tab.to}
          activeOptions={{ exact: true }}
          className={styles.link}
          activeProps={{ className: `${styles.link} ${styles.linkActive}` }}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
