import React, { useEffect, useState } from "react";
import { Link, useParams, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "../api-client.js";
import { getActiveLocale } from "../i18n/index.js";
import { AppShell } from "../app-shell.jsx";
import {
  useResendGiftVoucherEmail,
  useSentGiftVoucher,
} from "../hooks/use-gift-vouchers.js";
import {
  GIFT_RESEND_MAX,
  formatVoucherDate,
  formatVoucherPrice,
  resolveRedeemUrl,
} from "./gift-voucher-helpers.js";
import styles from "./gift-confirmation-page.module.css";

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 60_000;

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
    default:
      return "muted";
  }
}

export function GiftConfirmationPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const { voucherId } = useParams({ strict: false });
  const { checkout } = useSearch({ strict: false });

  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);
  const [copiedField, setCopiedField] = useState(null);
  const [resendFeedback, setResendFeedback] = useState(null);

  const voucherQuery = useSentGiftVoucher(voucherId, {
    refetchInterval: query => {
      if (pollTimedOut) return false;
      const current = query.state.data;
      return current?.status === "pending_payment" ? POLL_INTERVAL_MS : false;
    },
  });
  const resendMutation = useResendGiftVoucherEmail(voucherId);

  const voucher = voucherQuery.data;
  const isPendingPayment = voucher?.status === "pending_payment";

  useEffect(() => {
    if (!isPendingPayment) {
      setPollTimedOut(false);
      return;
    }
    setPollTimedOut(false);
    const timer = setTimeout(() => {
      setPollTimedOut(true);
    }, POLL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isPendingPayment, pollAttempt]);

  function handleManualRefresh() {
    setPollTimedOut(false);
    setPollAttempt(count => count + 1);
    void voucherQuery.refetch();
  }

  async function handleCopy(field, text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField(current => (current === field ? null : current));
      }, 2200);
    } catch {
      // Ignore clipboard failures
    }
  }

  async function handleResendEmail() {
    setResendFeedback(null);
    try {
      await resendMutation.mutateAsync();
      setResendFeedback({
        tone: "success",
        message: t("giftConfirmation.resendSuccess"),
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.code === "resend_cooldown_active") {
          setResendFeedback({
            tone: "warning",
            message: t("giftConfirmation.resendCooldown"),
          });
          return;
        }
        if (err.status === 429 && err.code === "resend_limit_reached") {
          setResendFeedback({
            tone: "warning",
            message: t("giftConfirmation.resendLimitReached", {
              max: GIFT_RESEND_MAX,
            }),
          });
          return;
        }
        if (err.status === 409 && err.code === "voucher_not_resendable") {
          setResendFeedback({
            tone: "warning",
            message: t("giftConfirmation.resendNotAvailable"),
          });
          void voucherQuery.refetch();
          return;
        }
      }
      setResendFeedback({
        tone: "error",
        message: t("giftConfirmation.resendFailed"),
      });
    }
  }

  function handlePrint() {
    window.print();
  }

  if (voucherQuery.isLoading) {
    return (
      <AppShell>
        <div className={styles.stateCard} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <p className={styles.stateBody}>{t("giftConfirmation.loading")}</p>
        </div>
      </AppShell>
    );
  }

  if (voucherQuery.isError || !voucher) {
    return (
      <AppShell>
        <div className={styles.stateCard} role="alert">
          <h1 className={styles.stateTitle}>
            {t("giftConfirmation.notFoundTitle")}
          </h1>
          <p className={styles.stateBody}>
            {t("giftConfirmation.notFoundBody")}
          </p>
          <Link to="/gifts" className={styles.secondaryLink}>
            {t("giftConfirmation.backToGifts")}
          </Link>
        </div>
      </AppShell>
    );
  }

  if (isPendingPayment) {
    return (
      <AppShell>
        <div className={styles.stateCard} role="status" aria-live="polite">
          {!pollTimedOut && (
            <span className={styles.spinner} aria-hidden="true" />
          )}
          <h1 className={styles.stateTitle}>
            {pollTimedOut
              ? t("giftConfirmation.pendingTimeoutTitle")
              : t("giftConfirmation.pendingTitle")}
          </h1>
          <p className={styles.stateBody}>
            {pollTimedOut
              ? t("giftConfirmation.pendingTimeoutBody")
              : t("giftConfirmation.pendingBody")}
          </p>
          {pollTimedOut && (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={handleManualRefresh}
            >
              {t("giftConfirmation.refreshStatus")}
            </button>
          )}
          <Link to="/gifts" className={styles.secondaryLink}>
            {t("giftConfirmation.backToGifts")}
          </Link>
        </div>
      </AppShell>
    );
  }

  const isActive = voucher.status === "active";
  const redeemUrl = isActive ? resolveRedeemUrl(voucher) : null;
  const redeemBaseDisplay = `${window.location.origin.replace(/^https?:\/\//, "")}/redeem`;
  const priceDisplay = formatVoucherPrice(
    voucher.totalCents,
    voucher.currency,
    locale
  );
  const paidDateDisplay = formatVoucherDate(
    voucher.paidAt || voucher.createdAt,
    locale
  );
  const claimedDateDisplay = formatVoucherDate(voucher.claimedAt, locale);
  const redeemedDateDisplay = formatVoucherDate(voucher.redeemedAt, locale);
  const emailSentDisplay = formatVoucherDate(
    voucher.recipientEmailSentAt,
    locale,
    { includeTime: true }
  );
  const resendCount = Number(voucher.recipientEmailResendCount ?? 0);
  const canResend =
    isActive &&
    Boolean(voucher.recipientEmail) &&
    resendCount < GIFT_RESEND_MAX;

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.noPrint}>
          <div className={styles.topBar}>
            <Link to="/gifts" className={styles.backLink}>
              ← {t("giftConfirmation.backToGifts")}
            </Link>
          </div>

          <header className={styles.header}>
            <h1 className={styles.heading}>
              {voucher.recipientName
                ? t("giftConfirmation.headingForRecipient", {
                    name: voucher.recipientName,
                  })
                : t("giftConfirmation.heading")}
            </h1>
            <p className={styles.metaLine}>
              <span
                className={styles.statusInline}
                data-tone={statusTone(voucher.status)}
              >
                <span className={styles.statusDot} aria-hidden="true" />
                {checkout === "success" && isActive
                  ? t("giftConfirmation.successBannerTitle")
                  : t(`giftVoucherStatus.${voucher.status}`, {
                      defaultValue: voucher.status,
                    })}
              </span>
              <span className={styles.metaSep} aria-hidden="true">
                ·
              </span>
              <span>
                {t("sentGifts.upToPages", { count: voucher.pageCount })}
              </span>
              <span className={styles.metaSep} aria-hidden="true">
                ·
              </span>
              <span>{priceDisplay}</span>
              {paidDateDisplay && (
                <>
                  <span className={styles.metaSep} aria-hidden="true">
                    ·
                  </span>
                  <span>{paidDateDisplay}</span>
                </>
              )}
            </p>
          </header>

          {!isActive && (
            <section className={styles.statusNoticeBox} role="status">
              <h2 className={styles.panelTitle}>
                {t(`giftConfirmation.statusNotice.${voucher.status}.title`, {
                  defaultValue: t(
                    "giftConfirmation.statusNotice.default.title"
                  ),
                })}
              </h2>
              <p className={styles.panelDesc}>
                {t(`giftConfirmation.statusNotice.${voucher.status}.body`, {
                  date: redeemedDateDisplay || claimedDateDisplay || "",
                  defaultValue: t("giftConfirmation.statusNotice.default.body"),
                })}
              </p>
            </section>
          )}

          {/* Shareable link, code, and email delivery — single stacked box */}
          {((isActive && (redeemUrl || voucher.voucherCode)) ||
            voucher.recipientEmail) && (
            <section className={styles.controlsCard}>
              {isActive && redeemUrl && (
                <div className={styles.controlSection}>
                  <label
                    htmlFor="gift-redeem-link"
                    className={styles.fieldLabel}
                  >
                    {t("giftConfirmation.shareLinkHeading")}
                  </label>
                  <div className={styles.copyRow}>
                    <input
                      id="gift-redeem-link"
                      type="text"
                      readOnly
                      value={redeemUrl}
                      aria-label={t("giftConfirmation.shareLinkHeading")}
                      className={styles.copyInput}
                      onFocus={e => e.target.select()}
                    />
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => handleCopy("link", redeemUrl)}
                    >
                      {copiedField === "link"
                        ? t("giftConfirmation.copied")
                        : t("giftConfirmation.copyLink")}
                    </button>
                  </div>
                </div>
              )}

              {isActive && voucher.voucherCode && (
                <div className={styles.controlSection}>
                  <span className={styles.fieldLabel}>
                    {t("giftConfirmation.codeHeading")}
                  </span>
                  <div className={styles.copyRow}>
                    <code className={styles.codeBox}>
                      {voucher.voucherCode}
                    </code>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleCopy("code", voucher.voucherCode)}
                    >
                      {copiedField === "code"
                        ? t("giftConfirmation.copied")
                        : t("giftConfirmation.copyCode")}
                    </button>
                  </div>
                </div>
              )}

              {voucher.recipientEmail && (
                <div className={styles.controlSection}>
                  <div className={styles.emailHeader}>
                    <div>
                      <span className={styles.fieldLabel}>
                        {t("giftConfirmation.emailHeading")}
                      </span>
                      <p className={styles.panelDesc}>
                        {t("giftConfirmation.emailRecipient", {
                          email: voucher.recipientEmail,
                        })}
                        {" · "}
                        {emailSentDisplay
                          ? t("giftConfirmation.emailSentAt", {
                              date: emailSentDisplay,
                            })
                          : t("giftConfirmation.emailPending")}
                        {resendCount > 0
                          ? ` (${t("giftConfirmation.resendCount", {
                              count: resendCount,
                              max: GIFT_RESEND_MAX,
                            })})`
                          : ""}
                      </p>
                    </div>

                    {isActive && (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={!canResend || resendMutation.isPending}
                        onClick={handleResendEmail}
                      >
                        {resendMutation.isPending
                          ? t("giftConfirmation.resending")
                          : t("giftConfirmation.resendEmail")}
                      </button>
                    )}
                  </div>

                  {resendFeedback && (
                    <p
                      className={styles.feedbackText}
                      data-tone={resendFeedback.tone}
                      role={
                        resendFeedback.tone === "error" ? "alert" : "status"
                      }
                    >
                      {resendFeedback.message}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {isActive && (
            <div className={styles.cardSectionHeader}>
              <h2 className={styles.sectionTitle}>
                {t("giftConfirmation.printableHeading")}
              </h2>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={handlePrint}
              >
                {t("giftConfirmation.printCard")}
              </button>
            </div>
          )}
        </div>

        {/* Printable Gift Card (only shown when voucher is active) */}
        {isActive && (
          <section
            className={styles.printableWrap}
            aria-label={t("giftConfirmation.printableHeading")}
          >
            <div className={styles.printableCard}>
              <div className={styles.printableInner}>
                <div className={styles.printableTop}>
                  <div className={styles.printableBrand}>
                    <img src="/images/pictobook-logo.webp" alt="" height="28" />
                    <span>pictobook</span>
                  </div>
                  <span className={styles.printableBadge}>
                    {t("buyGift.preview.upToPages", {
                      count: voucher.pageCount,
                    })}
                  </span>
                </div>

                <div className={styles.printableHero}>
                  <span className={styles.printableKicker}>
                    {t("buyGift.preview.kicker")}
                  </span>
                  <h2 className={styles.printableTitle}>
                    {t("buyGift.preview.title")}
                  </h2>
                  <p className={styles.printableSub}>
                    {t("giftConfirmation.cardTagline")}
                  </p>
                </div>

                <div className={styles.printableNote}>
                  {voucher.recipientName && (
                    <p className={styles.printableTo}>
                      <span>{t("buyGift.preview.toLabel")}</span>{" "}
                      <strong>{voucher.recipientName}</strong>
                    </p>
                  )}
                  {voucher.giftMessage && (
                    <blockquote className={styles.printableMessage}>
                      “{voucher.giftMessage}”
                    </blockquote>
                  )}
                  {voucher.buyerName && (
                    <p className={styles.printableFrom}>
                      <span>{t("buyGift.preview.fromLabel")}</span>{" "}
                      <strong>{voucher.buyerName}</strong>
                    </p>
                  )}
                </div>

                <div className={styles.printableRedeem}>
                  <div className={styles.printableInstructions}>
                    <span className={styles.printableStepTitle}>
                      {t("giftConfirmation.howToRedeem")}
                    </span>
                    <span className={styles.printableUrl}>
                      {t("giftConfirmation.visitToRedeem", {
                        url: redeemBaseDisplay,
                      })}
                    </span>
                  </div>
                  {voucher.voucherCode && (
                    <div className={styles.printableCodeWrap}>
                      <span className={styles.printableCodeLabel}>
                        {t("buyGift.preview.codeLabel")}
                      </span>
                      <code className={styles.printableCode}>
                        {voucher.voucherCode}
                      </code>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
