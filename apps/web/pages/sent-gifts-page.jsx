import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { getActiveLocale } from "../i18n/index.js";
import { AppShell } from "../app-shell.jsx";
import { useSentGiftVouchers } from "../hooks/use-gift-vouchers.js";
import {
  formatVoucherDate,
  formatVoucherPrice,
  resolveRedeemUrl,
} from "./gift-voucher-helpers.js";
import styles from "./sent-gifts-page.module.css";

function statusTone(status) {
  switch (status) {
    case "active":
      return "active";
    case "claimed":
      return "claimed";
    case "redeemed":
      return "redeemed";
    case "pending_payment":
      return "pending";
    case "refunded":
    case "disputed":
    case "expired":
      return "muted";
    default:
      return "muted";
  }
}

export function SentGiftsPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const {
    data: vouchers = [],
    isLoading,
    isError,
    refetch,
  } = useSentGiftVouchers();
  const [copiedId, setCopiedId] = useState(null);

  async function handleCopyLink(voucher) {
    const url = resolveRedeemUrl(voucher);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(voucher.voucherId);
      setTimeout(() => {
        setCopiedId(current =>
          current === voucher.voucherId ? null : current
        );
      }, 2200);
    } catch {
      // Fallback: ignore clipboard error if blocked
    }
  }

  return (
    <AppShell>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.heading}>{t("sentGifts.heading")}</h1>
          <p className={styles.subtitle}>{t("sentGifts.subtitle")}</p>
        </div>
        <Link to="/gift" className={styles.primaryCta}>
          {t("sentGifts.buyGiftCta")}
        </Link>
      </div>

      {isLoading && (
        <div className={styles.stateCard} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <p className={styles.stateBody}>{t("sentGifts.loading")}</p>
        </div>
      )}

      {!isLoading && isError && (
        <div className={styles.stateCard} role="alert">
          <h2 className={styles.stateTitle}>{t("sentGifts.errorTitle")}</h2>
          <p className={styles.stateBody}>{t("sentGifts.errorBody")}</p>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => refetch()}
          >
            {t("sentGifts.retry")}
          </button>
        </div>
      )}

      {!isLoading && !isError && vouchers.length === 0 && (
        <div className={styles.emptyCard}>
          <div className={styles.emptyBadge} aria-hidden="true">
            ✦
          </div>
          <h2 className={styles.stateTitle}>{t("sentGifts.emptyTitle")}</h2>
          <p className={styles.stateBody}>{t("sentGifts.emptyBody")}</p>
          <Link to="/gift" className={styles.primaryCta}>
            {t("sentGifts.buyFirstGiftCta")}
          </Link>
        </div>
      )}

      {!isLoading && !isError && vouchers.length > 0 && (
        <ul className={styles.list}>
          {vouchers.map(voucher => {
            const redeemUrl = resolveRedeemUrl(voucher);
            const createdDisplay = formatVoucherDate(voucher.createdAt, locale);
            const priceDisplay = formatVoucherPrice(
              voucher.totalCents,
              voucher.currency,
              locale
            );
            const recipientLabel =
              voucher.recipientName ||
              voucher.recipientEmail ||
              t("sentGifts.noRecipientName");

            return (
              <li key={voucher.voucherId} className={styles.card}>
                <div className={styles.cardMain}>
                  <div className={styles.cardTop}>
                    <span
                      className={styles.statusBadge}
                      data-tone={statusTone(voucher.status)}
                    >
                      {t(`giftVoucherStatus.${voucher.status}`, {
                        defaultValue: voucher.status,
                      })}
                    </span>
                    <span className={styles.price}>{priceDisplay}</span>
                  </div>

                  <h2 className={styles.cardTitle}>
                    {t("sentGifts.giftFor", { recipient: recipientLabel })}
                  </h2>

                  <div className={styles.metaRow}>
                    <span>
                      {t("sentGifts.upToPages", { count: voucher.pageCount })}
                    </span>
                    {voucher.recipientEmail && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{voucher.recipientEmail}</span>
                      </>
                    )}
                    {createdDisplay && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{createdDisplay}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className={styles.cardActions}>
                  {voucher.status === "active" && redeemUrl && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleCopyLink(voucher)}
                    >
                      {copiedId === voucher.voucherId
                        ? t("sentGifts.linkCopied")
                        : t("sentGifts.copyLink")}
                    </button>
                  )}
                  <Link
                    to="/gifts/$voucherId"
                    params={{ voucherId: voucher.voucherId }}
                    className={styles.viewBtn}
                  >
                    {voucher.status === "active"
                      ? t("sentGifts.viewCard")
                      : t("sentGifts.viewDetails")}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
