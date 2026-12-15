import React, { useEffect, useRef, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { currencyForLocale } from "@pictobook/shared/i18n";
import { ApiError } from "../api-client.js";
import { getActiveLocale } from "../i18n/index.js";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  calculateBookPriceCents,
} from "../pricing.js";
import { useCreateGiftVoucherCheckout } from "../hooks/use-gift-vouchers.js";
import { AppShell } from "../app-shell.jsx";
import { PublicShell } from "../components/public-shell.jsx";
import {
  GIFT_EMAIL_MAX,
  GIFT_MESSAGE_MAX,
  GIFT_NAME_MAX,
  GIFT_QUICK_TIERS,
  clampGiftPageCount,
  clearGiftDraft,
  formatVoucherPrice,
  isSafeCheckoutUrl,
  loadGiftDraft,
  saveGiftDraft,
  validateGiftForm,
} from "./gift-voucher-helpers.js";
import styles from "./buy-gift-page.module.css";

function SparkleIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2L13.6 9.4L21 11L13.6 12.6L12 20L10.4 12.6L3 11L10.4 9.4L12 2Z" />
    </svg>
  );
}

export function BuyGiftPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const navigate = useNavigate();
  const { checkout, resume } = useSearch({ strict: false });
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const createCheckout = useCreateGiftVoucherCheckout();

  const defaultCurrency = currencyForLocale(locale).toLowerCase();
  const [pageCount, setPageCount] = useState(10);
  const [currency, setCurrency] = useState(defaultCurrency);
  const [buyerName, setBuyerName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  const [deliveryMode, setDeliveryMode] = useState("self");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [dismissedCancel, setDismissedCancel] = useState(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);

  const idempotencyKeyRef = useRef(null);
  const hydratedDraftRef = useRef(false);

  // Restore draft from sessionStorage on mount (e.g. returning from /sign-in?redirect_url=/gift?resume=1)
  useEffect(() => {
    if (hydratedDraftRef.current) return;
    hydratedDraftRef.current = true;
    const saved = loadGiftDraft();
    if (!saved) return;
    setPageCount(saved.pageCount);
    if (saved.currency) setCurrency(saved.currency);
    if (saved.buyerName) setBuyerName(saved.buyerName);
    if (saved.recipientName) setRecipientName(saved.recipientName);
    if (saved.giftMessage) setGiftMessage(saved.giftMessage);
    setDeliveryMode(saved.deliveryMode);
    if (saved.recipientEmail) setRecipientEmail(saved.recipientEmail);
    if (resume === "1" || resume === 1 || resume === true) {
      setRestoredFromDraft(true);
    }
  }, [resume]);

  // Prefill buyer name from Clerk user if empty after auth loads
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user) return;
    setBuyerName(prev => {
      if (prev.trim()) return prev;
      const candidate = user.fullName?.trim() || user.firstName?.trim() || "";
      return candidate.slice(0, GIFT_NAME_MAX);
    });
  }, [isLoaded, isSignedIn, user]);

  // Reset idempotency key whenever form configuration or locale changes
  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [
    pageCount,
    currency,
    locale,
    buyerName,
    recipientName,
    giftMessage,
    deliveryMode,
    recipientEmail,
  ]);

  const totalCents = calculateBookPriceCents(pageCount);
  const extraPages = Math.max(0, pageCount - BASE_INCLUDED_PAGES);
  const formattedTotal = formatVoucherPrice(totalCents, currency, locale);
  const isReturningFromCancel = checkout === "cancelled" && !dismissedCancel;

  function clearFieldError(name) {
    setFieldErrors(prev => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function handleStepPages(delta) {
    setPageCount(prev => clampGiftPageCount(prev + delta));
    clearFieldError("pageCount");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isLoaded) return;
    setSubmitError(null);

    const formState = {
      pageCount,
      currency,
      buyerName,
      recipientName,
      giftMessage,
      deliveryMode,
      recipientEmail,
    };

    const errors = validateGiftForm(formState);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    if (!isSignedIn) {
      saveGiftDraft(formState);
      navigate({
        to: "/sign-in",
        search: { redirect_url: "/gift?resume=1" },
      });
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const origin = window.location.origin;
    const payload = {
      pageCount,
      currency,
      locale,
      buyerName: buyerName.trim(),
      ...(recipientName.trim() ? { recipientName: recipientName.trim() } : {}),
      ...(deliveryMode === "email" && recipientEmail.trim()
        ? { recipientEmail: recipientEmail.trim() }
        : {}),
      ...(giftMessage.trim() ? { giftMessage: giftMessage.trim() } : {}),
      successUrl: `${origin}/gifts/{VOUCHER_ID}?checkout=success`,
      cancelUrl: `${origin}/gift?checkout=cancelled`,
    };

    try {
      const result = await createCheckout.mutateAsync({
        payload,
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (isSafeCheckoutUrl(result?.checkoutUrl)) {
        clearGiftDraft();
        window.location.assign(result.checkoutUrl);
      } else {
        setSubmitError(t("buyGift.errors.checkoutStartFailed"));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.code === "gift_checkout_rate_limited") {
          setSubmitError(t("buyGift.errors.rateLimited"));
          return;
        }
        if (err.status === 400 && err.code === "invalid_recipient_email") {
          setFieldErrors({
            recipientEmail: "buyGift.validation.recipientEmailInvalid",
          });
          return;
        }
      }
      setSubmitError(t("buyGift.errors.checkoutStartFailed"));
    }
  }

  const Shell = isLoaded && isSignedIn ? AppShell : PublicShell;

  const previewRecipient =
    recipientName.trim() || t("buyGift.preview.defaultRecipient");
  const previewBuyer = buyerName.trim() || t("buyGift.preview.defaultBuyer");
  const previewMessage =
    giftMessage.trim() || t("buyGift.preview.defaultMessage");

  return (
    <Shell>
      {isReturningFromCancel && (
        <div className={styles.noticeBanner} role="status">
          <span>{t("buyGift.cancelBanner")}</span>
          <button
            type="button"
            className={styles.dismissBtn}
            aria-label={t("common.dismiss")}
            onClick={() => setDismissedCancel(true)}
          >
            ×
          </button>
        </div>
      )}

      {restoredFromDraft && isSignedIn && (
        <div className={styles.resumeBanner} role="status">
          <span>{t("buyGift.resumeBanner")}</span>
          <button
            type="button"
            className={styles.dismissBtn}
            aria-label={t("common.dismiss")}
            onClick={() => setRestoredFromDraft(false)}
          >
            ×
          </button>
        </div>
      )}

      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("buyGift.eyebrow")}</span>
        <h1 className={styles.heading}>{t("buyGift.heading")}</h1>
        <p className={styles.lead}>{t("buyGift.lead")}</p>
      </header>

      <div className={styles.layout}>
        <form className={styles.formCard} onSubmit={handleSubmit} noValidate>
          {/* Page count & currency */}
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>
                {t("buyGift.sizeHeading")}
              </h2>
              <div
                className={styles.currencyToggle}
                role="group"
                aria-label={t("buyGift.currencyLabel")}
              >
                <button
                  type="button"
                  className={styles.currencyBtn}
                  data-active={currency === "usd" || undefined}
                  aria-pressed={currency === "usd"}
                  onClick={() => setCurrency("usd")}
                >
                  USD ($)
                </button>
                <button
                  type="button"
                  className={styles.currencyBtn}
                  data-active={currency === "eur" || undefined}
                  aria-pressed={currency === "eur"}
                  onClick={() => setCurrency("eur")}
                >
                  EUR (€)
                </button>
              </div>
            </div>

            <div className={styles.tierGrid}>
              {GIFT_QUICK_TIERS.map(tierPages => {
                const tierCents = calculateBookPriceCents(tierPages);
                const active = pageCount === tierPages;
                return (
                  <button
                    key={tierPages}
                    type="button"
                    className={styles.tierBtn}
                    data-active={active || undefined}
                    aria-pressed={active}
                    onClick={() => {
                      setPageCount(tierPages);
                      clearFieldError("pageCount");
                    }}
                  >
                    <span className={styles.tierPages}>
                      {t("common.pageCount", { count: tierPages })}
                    </span>
                    <span className={styles.tierPrice}>
                      {formatVoucherPrice(tierCents, currency, locale)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.stepperRow}>
              <span className={styles.stepperLabel}>
                {t("buyGift.customPagesLabel", {
                  min: BASE_INCLUDED_PAGES,
                  max: MAX_BOOK_PAGES,
                })}
              </span>
              <div className={styles.stepper}>
                <button
                  type="button"
                  className={styles.stepperBtn}
                  onClick={() => handleStepPages(-1)}
                  disabled={pageCount <= BASE_INCLUDED_PAGES}
                  aria-label={t("buyGift.decreasePages")}
                >
                  −
                </button>
                <span className={styles.stepperValue} aria-live="polite">
                  {t("common.pageCount", { count: pageCount })}
                </span>
                <button
                  type="button"
                  className={styles.stepperBtn}
                  onClick={() => handleStepPages(1)}
                  disabled={pageCount >= MAX_BOOK_PAGES}
                  aria-label={t("buyGift.increasePages")}
                >
                  +
                </button>
              </div>
            </div>
            {fieldErrors.pageCount && (
              <p className={styles.fieldError} role="alert">
                {t(fieldErrors.pageCount)}
              </p>
            )}
          </section>

          {/* Gift personalization */}
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {t("buyGift.personalizeHeading")}
            </h2>

            <div className={styles.twoCol}>
              <div className={styles.field}>
                <label htmlFor="gift-buyer-name" className={styles.fieldLabel}>
                  {t("buyGift.buyerNameLabel")}
                </label>
                <input
                  id="gift-buyer-name"
                  type="text"
                  className={styles.input}
                  maxLength={GIFT_NAME_MAX}
                  value={buyerName}
                  onChange={e => {
                    setBuyerName(e.target.value);
                    clearFieldError("buyerName");
                  }}
                  placeholder={t("buyGift.buyerNamePlaceholder")}
                  aria-invalid={Boolean(fieldErrors.buyerName) || undefined}
                />
                {fieldErrors.buyerName && (
                  <p className={styles.fieldError} role="alert">
                    {t(fieldErrors.buyerName)}
                  </p>
                )}
              </div>

              <div className={styles.field}>
                <label
                  htmlFor="gift-recipient-name"
                  className={styles.fieldLabel}
                >
                  {t("buyGift.recipientNameLabel")}
                </label>
                <input
                  id="gift-recipient-name"
                  type="text"
                  className={styles.input}
                  maxLength={GIFT_NAME_MAX}
                  value={recipientName}
                  onChange={e => {
                    setRecipientName(e.target.value);
                    clearFieldError("recipientName");
                  }}
                  placeholder={t("buyGift.recipientNamePlaceholder")}
                  aria-invalid={Boolean(fieldErrors.recipientName) || undefined}
                />
                {fieldErrors.recipientName && (
                  <p className={styles.fieldError} role="alert">
                    {t(fieldErrors.recipientName)}
                  </p>
                )}
              </div>
            </div>

            <div className={styles.field}>
              <div className={styles.labelRow}>
                <label htmlFor="gift-message" className={styles.fieldLabel}>
                  {t("buyGift.giftMessageLabel")}
                </label>
                <span className={styles.charCount}>
                  {giftMessage.length}/{GIFT_MESSAGE_MAX}
                </span>
              </div>
              <textarea
                id="gift-message"
                rows={3}
                className={styles.textarea}
                maxLength={GIFT_MESSAGE_MAX}
                value={giftMessage}
                onChange={e => {
                  setGiftMessage(e.target.value);
                  clearFieldError("giftMessage");
                }}
                placeholder={t("buyGift.giftMessagePlaceholder")}
                aria-invalid={Boolean(fieldErrors.giftMessage) || undefined}
              />
              {fieldErrors.giftMessage && (
                <p className={styles.fieldError} role="alert">
                  {t(fieldErrors.giftMessage)}
                </p>
              )}
            </div>
          </section>

          {/* Delivery mode */}
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {t("buyGift.deliveryHeading")}
            </h2>

            <div className={styles.deliveryOptions} role="radiogroup">
              <label
                className={styles.deliveryCard}
                data-active={deliveryMode === "self" || undefined}
              >
                <input
                  type="radio"
                  name="deliveryMode"
                  value="self"
                  checked={deliveryMode === "self"}
                  onChange={() => {
                    setDeliveryMode("self");
                    clearFieldError("recipientEmail");
                  }}
                />
                <div>
                  <span className={styles.deliveryTitle}>
                    {t("buyGift.deliverySelfTitle")}
                  </span>
                  <span className={styles.deliveryDesc}>
                    {t("buyGift.deliverySelfDesc")}
                  </span>
                </div>
              </label>

              <label
                className={styles.deliveryCard}
                data-active={deliveryMode === "email" || undefined}
              >
                <input
                  type="radio"
                  name="deliveryMode"
                  value="email"
                  checked={deliveryMode === "email"}
                  onChange={() => setDeliveryMode("email")}
                />
                <div>
                  <span className={styles.deliveryTitle}>
                    {t("buyGift.deliveryEmailTitle")}
                  </span>
                  <span className={styles.deliveryDesc}>
                    {t("buyGift.deliveryEmailDesc")}
                  </span>
                </div>
              </label>
            </div>

            {deliveryMode === "email" && (
              <div className={styles.field}>
                <label
                  htmlFor="gift-recipient-email"
                  className={styles.fieldLabel}
                >
                  {t("buyGift.recipientEmailLabel")}
                </label>
                <input
                  id="gift-recipient-email"
                  type="email"
                  className={styles.input}
                  maxLength={GIFT_EMAIL_MAX}
                  value={recipientEmail}
                  onChange={e => {
                    setRecipientEmail(e.target.value);
                    clearFieldError("recipientEmail");
                  }}
                  placeholder={t("buyGift.recipientEmailPlaceholder")}
                  aria-invalid={
                    Boolean(fieldErrors.recipientEmail) || undefined
                  }
                />
                {fieldErrors.recipientEmail && (
                  <p className={styles.fieldError} role="alert">
                    {t(fieldErrors.recipientEmail)}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Price breakdown & submit */}
          <section className={styles.summarySection}>
            <ul className={styles.priceList}>
              <li className={styles.priceRow}>
                <span>
                  {t("buyGift.baseLineItem", { count: BASE_INCLUDED_PAGES })}
                </span>
                <span>
                  {formatVoucherPrice(BASE_PRICE_CENTS, currency, locale)}
                </span>
              </li>
              {extraPages > 0 && (
                <li className={styles.priceRow}>
                  <span>
                    {t("buyGift.extraPagesLineItem", {
                      count: extraPages,
                      unitPrice: formatVoucherPrice(
                        EXTRA_PAGE_CENTS,
                        currency,
                        locale
                      ),
                    })}
                  </span>
                  <span>
                    {formatVoucherPrice(
                      extraPages * EXTRA_PAGE_CENTS,
                      currency,
                      locale
                    )}
                  </span>
                </li>
              )}
            </ul>

            <div className={styles.priceTotal}>
              <span>{t("buyGift.totalLabel")}</span>
              <span>{formattedTotal}</span>
            </div>

            {submitError && (
              <p className={styles.errorText} role="alert">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={!isLoaded || createCheckout.isPending}
            >
              {createCheckout.isPending
                ? t("buyGift.redirectingCheckout")
                : t("buyGift.continueToPayment", { price: formattedTotal })}
            </button>

            {!isSignedIn && isLoaded && (
              <p className={styles.signInNote}>{t("buyGift.signInNote")}</p>
            )}
            <p className={styles.refundNote}>{t("buyGift.refundNote")}</p>
          </section>
        </form>

        {/* Live Gift Card Preview */}
        <aside
          className={styles.previewColumn}
          aria-label={t("buyGift.preview.ariaLabel")}
        >
          <span className={styles.previewCaption}>
            {t("buyGift.preview.caption")}
          </span>
          <div className={styles.giftCard}>
            <div className={styles.giftCardInner}>
              <div className={styles.giftCardTop}>
                <div className={styles.giftCardBrand}>
                  <img src="/images/pictobook-logo.webp" alt="" height="22" />
                  <span>pictobook</span>
                </div>
                <SparkleIcon className={styles.sparkleIcon} />
              </div>

              <div className={styles.giftCardHeader}>
                <span className={styles.giftCardKicker}>
                  {t("buyGift.preview.kicker")}
                </span>
                <h2 className={styles.giftCardTitle}>
                  {t("buyGift.preview.title")}
                </h2>
                <span className={styles.giftCardBadge}>
                  {t("buyGift.preview.upToPages", { count: pageCount })}
                </span>
              </div>

              <div className={styles.giftCardBody}>
                <p className={styles.giftCardTo}>
                  <span>{t("buyGift.preview.toLabel")}</span>{" "}
                  <strong>{previewRecipient}</strong>
                </p>
                <blockquote className={styles.giftCardMessage}>
                  “{previewMessage}”
                </blockquote>
                <p className={styles.giftCardFrom}>
                  <span>{t("buyGift.preview.fromLabel")}</span>{" "}
                  <strong>{previewBuyer}</strong>
                </p>
              </div>

              <div className={styles.giftCardFooter}>
                <span className={styles.giftCardCodeLabel}>
                  {t("buyGift.preview.codeLabel")}
                </span>
                <code className={styles.giftCardCode}>PICTO-••••-••••</code>
              </div>
            </div>
          </div>

          <ul className={styles.perksList}>
            <li>{t("buyGift.perks.instant")}</li>
            <li>{t("buyGift.perks.printable")}</li>
            <li>{t("buyGift.perks.noExpiry")}</li>
          </ul>
        </aside>
      </div>
    </Shell>
  );
}
