import React, { useEffect, useState } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  getCoverTemplate,
  resolveCoverColorMode,
} from "@pictobook/shared/covers";
import { formatPrice } from "@pictobook/shared/i18n";
import { ApiError, resolvePublicAssetUrl } from "../api-client.js";
import { getActiveLocale } from "../i18n/index.js";
import { useGiftOrder, useStartGiftCheckout } from "../hooks/use-gift-order.js";
import { PublicShell } from "../components/public-shell.jsx";
import { FrontCoverPreview } from "../components/book-preview-spreads.jsx";
import { getDefaultCoverTitle } from "./book-cover-note.js";
import styles from "./gift-checkout-page.module.css";

const CHECKOUT_POLL_INTERVAL_MS = 1500;
const CHECKOUT_POLL_TIMEOUT_MS = 30_000;
const PAYER_NAME_MAX = 80;
const GIFT_MESSAGE_MAX = 240;

function formatCurrencyAmount(cents, currency, locale) {
  const code = (currency || "usd").toUpperCase();
  return formatPrice(cents, code, locale);
}

function formatDateDisplay(isoString, locale) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function GiftCheckoutPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const { checkoutToken } = useParams({ strict: false });
  const { checkout } = useSearch({ strict: false });

  const [payerName, setPayerName] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  const [acceptedUpdate, setAcceptedUpdate] = useState(false);
  const [dismissedCancel, setDismissedCancel] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);
  const [activePageIndex, setActivePageIndex] = useState(null);

  const isReturningFromSuccess = checkout === "success";
  const isReturningFromCancel = checkout === "cancelled" && !dismissedCancel;

  const giftQuery = useGiftOrder(checkoutToken, {
    refetchInterval: query => {
      if (!isReturningFromSuccess || pollTimedOut) return false;
      const current = query.state.data;
      return current?.status === "pending" ? CHECKOUT_POLL_INTERVAL_MS : false;
    },
  });
  const startGiftCheckout = useStartGiftCheckout(checkoutToken);

  const data = giftQuery.data;
  const isConfirmingPayment =
    isReturningFromSuccess && data?.status === "pending" && !giftQuery.isError;

  useEffect(() => {
    if (!isConfirmingPayment) {
      setPollTimedOut(false);
      return;
    }
    setPollTimedOut(false);
    const timer = setTimeout(() => {
      setPollTimedOut(true);
    }, CHECKOUT_POLL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isConfirmingPayment, pollAttempt]);

  // Reset version confirmation whenever the live book version changes
  const currentVersionHash = data?.versionStatus?.currentVersionHash ?? null;
  useEffect(() => {
    setAcceptedUpdate(false);
  }, [currentVersionHash]);

  useEffect(() => {
    if (activePageIndex === null) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setActivePageIndex(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePageIndex]);

  function handleManualRefresh() {
    setPollTimedOut(false);
    setPollAttempt(count => count + 1);
    void giftQuery.refetch();
  }

  async function handlePayWithStripe(e) {
    e.preventDefault();
    if (!data || data.status !== "pending" || !data.readyForCheckout) return;
    setSubmitError(null);

    const origin = window.location.origin;
    const encodedToken = encodeURIComponent(checkoutToken);
    try {
      const result = await startGiftCheckout.mutateAsync({
        expectedVersionHash: data.versionStatus.currentVersionHash,
        ...(data.versionStatus.hasChanged
          ? { acceptUpdatedVersion: acceptedUpdate }
          : {}),
        ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
        ...(giftMessage.trim() ? { giftMessage: giftMessage.trim() } : {}),
        locale,
        successUrl: `${origin}/g/${encodedToken}?checkout=success`,
        cancelUrl: `${origin}/g/${encodedToken}?checkout=cancelled`,
      });
      if (result?.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
      } else {
        setSubmitError(t("giftCheckout.checkoutStartError"));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === "book_version_changed") {
          setAcceptedUpdate(false);
          setSubmitError(t("giftCheckout.versionConflictReloaded"));
          void giftQuery.refetch();
          return;
        }
        if (
          err.status === 409 &&
          (err.code === "already_paid" || err.code === "preview_not_approved")
        ) {
          void giftQuery.refetch();
          return;
        }
        if (err.status === 410 && err.code === "gift_order_expired") {
          void giftQuery.refetch();
          return;
        }
      }
      setSubmitError(t("giftCheckout.checkoutStartError"));
    }
  }

  if (giftQuery.isLoading) {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <p className={styles.statusBody}>{t("giftCheckout.loading")}</p>
        </div>
      </PublicShell>
    );
  }

  if (isConfirmingPayment) {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="status" aria-live="polite">
          {!pollTimedOut && (
            <span className={styles.spinner} aria-hidden="true" />
          )}
          <h1 className={styles.statusTitle}>
            {pollTimedOut
              ? t("giftCheckout.confirmingTimeoutTitle")
              : t("giftCheckout.confirmingTitle")}
          </h1>
          <p className={styles.statusBody}>
            {pollTimedOut
              ? t("giftCheckout.confirmingTimeoutBody")
              : t("giftCheckout.confirmingBody")}
          </p>
          {pollTimedOut && (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={handleManualRefresh}
            >
              {t("bookPreview.checkPaymentStatus")}
            </button>
          )}
        </div>
      </PublicShell>
    );
  }

  if (giftQuery.isError || !data) {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="alert">
          <h1 className={styles.statusTitle}>
            {t("giftCheckout.notFoundTitle")}
          </h1>
          <p className={styles.statusBody}>{t("giftCheckout.notFoundBody")}</p>
        </div>
      </PublicShell>
    );
  }

  if (data.status === "paid") {
    const formattedPaidAt = formatDateDisplay(data.paidAt, locale);
    return (
      <PublicShell>
        <div className={styles.statusCard} role="status">
          <div className={styles.paidIcon} aria-hidden="true">
            ✓
          </div>
          <h1 className={styles.statusTitle}>{t("giftCheckout.paidTitle")}</h1>
          <p className={styles.statusBody}>{t("giftCheckout.paidBody")}</p>
          <div className={styles.receiptSummary}>
            {data.bookTitle && (
              <div className={styles.receiptRow}>
                <span>{t("giftCheckout.receiptBookLabel")}</span>
                <strong>{data.bookTitle}</strong>
              </div>
            )}
            <div className={styles.receiptRow}>
              <span>{t("giftCheckout.receiptAmountLabel")}</span>
              <strong>
                {formatCurrencyAmount(data.totalCents, data.currency, locale)}
              </strong>
            </div>
            {formattedPaidAt && (
              <div className={styles.receiptRow}>
                <span>{t("giftCheckout.receiptDateLabel")}</span>
                <strong>{formattedPaidAt}</strong>
              </div>
            )}
          </div>
        </div>
      </PublicShell>
    );
  }

  if (data.status === "expired") {
    return (
      <PublicShell>
        <div className={styles.statusCard} role="status">
          <h1 className={styles.statusTitle}>
            {t("giftCheckout.expiredTitle")}
          </h1>
          <p className={styles.statusBody}>
            {data.bookTitle
              ? t("giftCheckout.expiredBodyWithTitle", {
                  title: data.bookTitle,
                })
              : t("giftCheckout.expiredBody")}
          </p>
        </div>
      </PublicShell>
    );
  }

  // Pending state
  const book = data.book;
  const pricing = data.pricing;
  const versionStatus = data.versionStatus;
  const currency = pricing.currency ?? data.currency ?? "usd";
  const template = getCoverTemplate(book.coverTemplate);
  const colorMode = resolveCoverColorMode(book.coverColorMode);
  const displayTitle = (book.title ?? "").trim() || getDefaultCoverTitle(t);
  const trimmedChild = (book.childName ?? "").trim();
  const isFullBookSponsor =
    data.mode === "full_book" && book.queuedPhotoCount > 0;
  const extraPages = Math.max(
    0,
    pricing.paidPageCount - pricing.baseIncludedPages
  );
  const pages = book.pages ?? [];
  const activePage =
    activePageIndex !== null ? (pages[activePageIndex] ?? null) : null;
  const expiresDisplay = formatDateDisplay(data.expiresAt, locale);

  const canSubmit =
    data.readyForCheckout &&
    (!versionStatus.hasChanged || acceptedUpdate) &&
    !startGiftCheckout.isPending;

  return (
    <PublicShell>
      {isReturningFromCancel && (
        <div className={styles.cancelBanner} role="status">
          <span>{t("giftCheckout.cancelBanner")}</span>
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

      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("giftCheckout.eyebrow")}</span>
        <h1 className={styles.heading}>
          {isFullBookSponsor
            ? t("giftCheckout.headingSponsorFull", {
                count: pricing.paidPageCount,
              })
            : t("giftCheckout.headingUnlock", {
                count: pricing.paidPageCount,
              })}
        </h1>
        <p className={styles.lead}>
          {isFullBookSponsor
            ? t("giftCheckout.leadSponsorFull")
            : t("giftCheckout.leadUnlock")}
        </p>
        {isFullBookSponsor && (
          <span className={styles.sponsorBadge}>
            {t("giftCheckout.sponsorSampleNote", {
              shown: book.previewPageCount,
              queued: book.queuedPhotoCount,
            })}
          </span>
        )}
      </header>

      <div className={styles.layout}>
        <section className={styles.bookColumn}>
          <div className={styles.coverWrap}>
            <FrontCoverPreview
              title={book.title}
              childName={book.childName}
              template={template}
              colorMode={colorMode}
              showCaption={false}
            />
          </div>
          <div className={styles.bookMeta}>
            <h2 className={styles.bookTitle}>{displayTitle}</h2>
            {trimmedChild && (
              <p className={styles.bookSubtitle}>
                {t("bookPreview.coverSubtitleForChild", {
                  name: trimmedChild,
                })}
              </p>
            )}
          </div>

          {pages.length > 0 && (
            <div>
              <h3 className={styles.galleryHeading}>
                {isFullBookSponsor
                  ? t("giftCheckout.samplePagesHeading", {
                      count: pages.length,
                    })
                  : t("giftCheckout.allPagesHeading", { count: pages.length })}
              </h3>
              <div className={styles.pagesGrid}>
                {pages.map((page, index) => {
                  const imgUrl = resolvePublicAssetUrl(
                    page.thumbnailUrl || page.previewUrl
                  );
                  const pageNum = page.ordinal ?? index + 1;
                  return (
                    <button
                      key={`${pageNum}-${index}`}
                      type="button"
                      className={styles.pageThumbBtn}
                      onClick={() => setActivePageIndex(index)}
                      aria-label={t("sharedPreview.openPageAria", {
                        number: pageNum,
                      })}
                    >
                      <div className={styles.pageSheet}>
                        {imgUrl && (
                          <img
                            src={imgUrl}
                            alt={t("bookPreview.reader.coloringArtworkAlt", {
                              number: pageNum,
                            })}
                            loading="lazy"
                            decoding="async"
                            className={styles.pageImg}
                          />
                        )}
                      </div>
                      <span className={styles.pageCaption}>
                        {t("common.pageNumber", { number: pageNum })}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <form className={styles.checkoutCard} onSubmit={handlePayWithStripe}>
          <h2 className={styles.cardTitle}>
            {t("giftCheckout.summaryHeading")}
          </h2>

          <ul className={styles.priceList}>
            <li className={styles.priceRow}>
              <span>
                {t("giftCheckout.baseLineItem", {
                  count: Math.min(
                    pricing.paidPageCount,
                    pricing.baseIncludedPages
                  ),
                })}
              </span>
              <span>
                {formatCurrencyAmount(pricing.baseCents, currency, locale)}
              </span>
            </li>
            {extraPages > 0 && (
              <li className={styles.priceRow}>
                <span>
                  {t("giftCheckout.extraPagesLineItem", {
                    count: extraPages,
                    unitPrice: formatCurrencyAmount(
                      pricing.extraPageCents,
                      currency,
                      locale
                    ),
                  })}
                </span>
                <span>
                  {formatCurrencyAmount(
                    extraPages * pricing.extraPageCents,
                    currency,
                    locale
                  )}
                </span>
              </li>
            )}
          </ul>

          <div className={styles.priceTotal}>
            <span>{t("giftCheckout.totalLabel")}</span>
            <span>
              {formatCurrencyAmount(pricing.totalCents, currency, locale)}
            </span>
          </div>

          {expiresDisplay && (
            <p className={styles.expiryNote}>
              {t("giftCheckout.linkExpiresAt", { date: expiresDisplay })}
            </p>
          )}

          {!data.readyForCheckout && (
            <div className={styles.warningBox} role="status">
              <p className={styles.warningTitle}>
                {t("giftCheckout.notReadyTitle")}
              </p>
              <p className={styles.warningBody}>
                {t("giftCheckout.notReadyBody")}
              </p>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={handleManualRefresh}
              >
                {t("giftCheckout.refreshButton")}
              </button>
            </div>
          )}

          {data.readyForCheckout && versionStatus.hasChanged && (
            <div className={styles.warningBox} role="status">
              <p className={styles.warningTitle}>
                {t("giftCheckout.versionChangedTitle")}
              </p>
              <p className={styles.warningBody}>
                {t("giftCheckout.versionChangedBody")}
              </p>
              {(versionStatus.originalPageCount !==
                versionStatus.currentPageCount ||
                versionStatus.originalTotalCents !==
                  versionStatus.currentTotalCents) && (
                <p className={styles.diffSummary}>
                  {t("giftCheckout.versionChangedDiff", {
                    oldPages: versionStatus.originalPageCount,
                    newPages: versionStatus.currentPageCount,
                    oldPrice: formatCurrencyAmount(
                      versionStatus.originalTotalCents,
                      currency,
                      locale
                    ),
                    newPrice: formatCurrencyAmount(
                      versionStatus.currentTotalCents,
                      currency,
                      locale
                    ),
                  })}
                </p>
              )}
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={acceptedUpdate}
                  onChange={e => setAcceptedUpdate(e.target.checked)}
                />
                <span>{t("giftCheckout.confirmUpdatedCheckbox")}</span>
              </label>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="gift-payer-name" className={styles.fieldLabel}>
              {t("giftCheckout.payerNameLabel")}
            </label>
            <input
              id="gift-payer-name"
              type="text"
              className={styles.input}
              maxLength={PAYER_NAME_MAX}
              value={payerName}
              onChange={e => setPayerName(e.target.value)}
              placeholder={t("giftCheckout.payerNamePlaceholder")}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor="gift-message" className={styles.fieldLabel}>
                {t("giftCheckout.giftMessageLabel")}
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
              onChange={e => setGiftMessage(e.target.value)}
              placeholder={t("giftCheckout.giftMessagePlaceholder")}
            />
          </div>

          {submitError && (
            <p className={styles.errorText} role="alert">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={!canSubmit}
          >
            {startGiftCheckout.isPending
              ? t("bookPreview.redirectingCheckout")
              : t("giftCheckout.payWithStripe", {
                  price: formatCurrencyAmount(
                    pricing.totalCents,
                    currency,
                    locale
                  ),
                })}
          </button>

          <p className={styles.stripeHint}>{t("giftCheckout.stripeHint")}</p>
        </form>
      </div>

      {activePage && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={t("common.pageNumber", {
            number: activePage.ordinal ?? activePageIndex + 1,
          })}
          onClick={e => {
            if (e.target === e.currentTarget) setActivePageIndex(null);
          }}
        >
          <div className={styles.lightboxDialog}>
            <div className={styles.lightboxHeader}>
              <span>
                {t("common.pageNumber", {
                  number: activePage.ordinal ?? activePageIndex + 1,
                })}
              </span>
              <button
                type="button"
                className={styles.lightboxClose}
                aria-label={t("sharedPreview.closePreview")}
                onClick={() => setActivePageIndex(null)}
              >
                ×
              </button>
            </div>
            <div className={styles.lightboxBody}>
              <img
                src={resolvePublicAssetUrl(
                  activePage.previewUrl || activePage.thumbnailUrl
                )}
                alt={t("bookPreview.reader.coloringArtworkAlt", {
                  number: activePage.ordinal ?? activePageIndex + 1,
                })}
                className={styles.lightboxImg}
              />
            </div>
          </div>
        </div>
      )}
    </PublicShell>
  );
}
