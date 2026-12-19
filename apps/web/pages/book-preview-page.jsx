import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ApiError, useApiClient, UnauthorizedError } from "../api-client.js";
import {
  canContinueReview,
  includedPageSlots,
} from "../hooks/reconcile-page-slots.js";
import { AppShell } from "../app-shell.jsx";
import { useBookPages } from "../hooks/use-book-pages.js";
import { useBookAccessGuard } from "../hooks/use-book-access-guard.js";
import { useBookOrders } from "../hooks/use-book-orders.js";
import {
  useBookShare,
  useCreateBookShare,
  useRevokeBookShare,
} from "../hooks/use-book-share.js";
import { useCreateCheckout } from "../hooks/use-create-checkout.js";
import { useCreateDraftOrder } from "../hooks/use-create-draft-order.js";
import {
  useMyGiftVouchers,
  useRedeemGiftVoucherOnBook,
} from "../hooks/use-gift-vouchers.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { useUpdateBook } from "../hooks/use-update-book.js";
import { useArtifactAccess } from "../hooks/use-artifact-access.js";
import {
  BackNotePreview,
  FrontCoverPreview,
} from "../components/book-preview-spreads.jsx";
import { calculateBookPriceCents, formatBookPrice } from "../pricing.js";
import { getActiveLocale } from "../i18n/index.js";
import {
  hasMarketingConsent,
  readMetaAttributionCookies,
} from "@pictobook/shared/consent";
import { currencyForLocale } from "@pictobook/shared/i18n";
import {
  COVER_TEMPLATES,
  getCoverTemplate,
  resolveCoverColorMode,
} from "@pictobook/shared/covers";
import {
  BOOK_TEXT_LIMITS,
  buildBookUpdatePayload,
  getDefaultCoverTitle,
  hasBookFormChanges,
  initialBookForm,
} from "./book-cover-note.js";
import { captureCheckoutCompleted, captureEvent } from "../analytics.js";
import { trackMetaInitiateCheckout, trackMetaPurchase } from "../meta-pixel.js";
import { pdfFilenameForPaperSize, resolvePaperSize } from "../paper-size.js";
import styles from "./book-preview-page.module.css";

const CHECKOUT_POLL_INTERVAL_MS = 1500;
const CHECKOUT_POLL_TIMEOUT_MS = 30_000;

/**
 * The candidate a slot's current page should display. By the time a
 * customer reaches preview, page-review's canContinue was already true,
 * so every slot's current page carries an approvedCandidateId — fall
 * back to the first candidate only for a direct deep link that lands
 * here before that's resolved.
 */
function displayCandidate(page) {
  if (!page?.candidates?.length) return null;
  const candidateId =
    page.approvedCandidateId ?? page.candidates[0]?.candidateId;
  return page.candidates.find(c => c.candidateId === candidateId) ?? null;
}

/** A single-sided print preview, using the included pages in book order. */
export function BookPreviewPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const defaultCoverTitle = getDefaultCoverTitle(t);
  const { bookId, runId, checkout, orderId, voucherId } = useSearch({
    strict: false,
  });
  const navigate = useNavigate();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const {
    book,
    slots: allSlots,
    printablePdfEnabled,
    queuedPhotoCount,
    order,
    isLoading,
    isError,
    error: bookPagesError,
    refetch: refetchBookPages,
  } = useBookPages(bookId, runId);
  const shouldRedirect = useBookAccessGuard({
    bookId,
    runId,
    requireRunId: true,
    error: bookPagesError,
  });
  const {
    previewPageCount,
    basePriceCents,
    extraPageCents,
    printablePdfEnabled: configPdfEnabled,
  } = usePipelineConfig();
  const updateBook = useUpdateBook(bookId);
  const createCheckout = useCreateCheckout(bookId);
  const createDraftOrder = useCreateDraftOrder(bookId);
  const createBookShare = useCreateBookShare(bookId);
  const revokeBookShare = useRevokeBookShare(bookId);
  const redeemGiftVoucher = useRedeemGiftVoucherOnBook(bookId);

  const [form, setForm] = useState(() => initialBookForm(book));
  const [hydratedBookId, setHydratedBookId] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [pendingCheckoutMode, setPendingCheckoutMode] = useState(null);
  const [checkoutError, setCheckoutError] = useState(null);
  const [voucherRedeemError, setVoucherRedeemError] = useState(null);
  const redeemIdempotencyKeyRef = useRef({ scope: null, key: null });
  const [dismissedCancel, setDismissedCancel] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);
  const [selectedPaperSize, setSelectedPaperSize] = useState(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState(null);
  const [giftMode, setGiftMode] = useState(null);
  const [createdGiftOrder, setCreatedGiftOrder] = useState(null);
  const [giftCopied, setGiftCopied] = useState(false);
  const [giftError, setGiftError] = useState(null);
  const paperSize = resolvePaperSize(selectedPaperSize, locale);

  useEffect(() => {
    if (!book || hydratedBookId === book.bookId) return;
    setForm(initialBookForm(book));
    setHydratedBookId(book.bookId);
  }, [book, hydratedBookId]);

  const isReturningFromSuccess = checkout === "success";
  const isReturningFromCancel = checkout === "cancelled" && !dismissedCancel;

  const ordersQuery = useBookOrders(bookId, {
    enabled: Boolean(bookId),
    refetchInterval: query => {
      if (!isReturningFromSuccess || pollTimedOut || order?.status === "paid") {
        return false;
      }
      const list = query.state.data ?? [];
      const matched = findPaidOrder(list, orderId);
      return matched ? false : CHECKOUT_POLL_INTERVAL_MS;
    },
  });

  const ordersList = ordersQuery.data ?? [];
  const polledPaidOrder = findPaidOrder(ordersList, orderId);
  const paidOrder =
    polledPaidOrder ?? (order?.status === "paid" ? order : null);
  const activePendingGiftOrder =
    createdGiftOrder ??
    ordersList.find(
      o =>
        o.isGift &&
        o.status === "pending" &&
        Boolean(o.checkoutToken) &&
        Boolean(o.checkoutUrl)
    ) ??
    null;
  const isPaid = Boolean(paidOrder);
  const isConfirmingPayment = isReturningFromSuccess && !isPaid;
  const canDownloadPdf = isPaid || printablePdfEnabled || configPdfEnabled;

  const myVouchersQuery = useMyGiftVouchers({
    enabled: Boolean(bookId) && !isPaid,
  });
  const claimedVouchers = (myVouchersQuery.data ?? []).filter(
    v => v.status === "claimed"
  );

  // Timeout guard for webhook confirmation polling (~30s)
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

  // Auto-transition once Stripe payment is confirmed
  useEffect(() => {
    if (!isReturningFromSuccess || !paidOrder) return;
    if (typeof paidOrder.totalCents === "number" && paidOrder.orderId) {
      const currency = (
        paidOrder.currency ?? currencyForLocale(locale)
      ).toLowerCase();
      captureCheckoutCompleted({
        bookId,
        runId,
        orderId: paidOrder.orderId,
        mode: paidOrder.mode,
        pageCount: paidOrder.pageCount,
        priceCents: paidOrder.totalCents,
        currency,
        locale,
      });
      trackMetaPurchase({
        value: paidOrder.totalCents / 100,
        currency: currency.toUpperCase(),
        eventId: paidOrder.orderId,
        numItems: 1,
      });
    }
    queryClient.invalidateQueries({ queryKey: ["book-pages", bookId, runId] });
    queryClient.invalidateQueries({ queryKey: ["books"] });
    queryClient.invalidateQueries({ queryKey: ["book-share", bookId] });

    if (paidOrder.mode === "full_book" && paidOrder.remainderRunId) {
      navigate({
        to: "/books/new/creating",
        search: { bookId, runId: paidOrder.remainderRunId },
        replace: true,
      });
      return;
    }

    // preview_only (or no remainderRunId): strip checkout params and show Download state
    navigate({
      to: "/books/new/preview",
      search: { bookId, runId },
      replace: true,
    });
  }, [
    isReturningFromSuccess,
    paidOrder,
    bookId,
    runId,
    locale,
    navigate,
    queryClient,
  ]);

  const slots = includedPageSlots(allSlots);
  const canDownload = !isLoading && !isError && canContinueReview(slots);
  const isDirty = Boolean(book) && hasBookFormChanges(form, book);
  const shareQuery = useBookShare(bookId, {
    enabled: Boolean(bookId) && canDownload && !isPaid,
  });
  const activeShare = shareQuery.data ?? null;
  const shareLink = activeShare?.shareToken
    ? `${window.location.origin}/b/${activeShare.shareToken}`
    : null;
  const effectiveGiftMode =
    queuedPhotoCount > 0 ? (giftMode ?? "full_book") : "preview_only";
  const giftLink = activePendingGiftOrder?.checkoutToken
    ? `${window.location.origin}/g/${activePendingGiftOrder.checkoutToken}`
    : null;

  const fullBookPageCount = slots.length + queuedPhotoCount;
  const activeVoucher = selectClaimedVoucher(
    claimedVouchers,
    voucherId,
    fullBookPageCount
  );
  const canRedeemFullWithVoucher =
    Boolean(activeVoucher) && fullBookPageCount <= activeVoucher.pageCount;
  const canRedeemPreviewOnlyWithVoucher =
    Boolean(activeVoucher) &&
    !canRedeemFullWithVoucher &&
    queuedPhotoCount > 0 &&
    slots.length <= activeVoucher.pageCount;
  const pricingOpts = {
    baseIncludedPages: previewPageCount,
    basePriceCents,
    extraPageCents,
  };
  const previewOnlyPriceCents = calculateBookPriceCents(
    slots.length,
    pricingOpts
  );
  const fullBookPriceCents = calculateBookPriceCents(
    fullBookPageCount,
    pricingOpts
  );

  function updateField(patch) {
    setJustSaved(false);
    setForm(prev => ({ ...prev, ...patch }));
  }

  async function saveBookDetails() {
    if (!bookId) return;
    await updateBook.mutateAsync(buildBookUpdatePayload(form));
    setJustSaved(true);
  }

  async function handleStartCheckout(mode) {
    if (!bookId || !runId || !canDownload) return;
    setCheckoutError(null);
    setPendingCheckoutMode(mode);
    try {
      if (isDirty) {
        await updateBook.mutateAsync(buildBookUpdatePayload(form));
        setJustSaved(true);
      }
      const currency = currencyForLocale(locale).toLowerCase();
      const basePreviewUrl = `${window.location.origin}/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(runId)}`;
      const marketingConsent = hasMarketingConsent();
      const metaAttribution = marketingConsent
        ? readMetaAttributionCookies()
        : {};
      const session = await createCheckout.mutateAsync({
        runId,
        mode,
        currency,
        locale,
        successUrl: `${basePreviewUrl}&checkout=success`,
        cancelUrl: `${basePreviewUrl}&checkout=cancelled`,
        ...(marketingConsent
          ? {
              marketingConsent: true,
              ...(metaAttribution.fbp ? { fbp: metaAttribution.fbp } : {}),
              ...(metaAttribution.fbc ? { fbc: metaAttribution.fbc } : {}),
            }
          : {}),
      });
      if (session?.checkoutUrl) {
        const priceCents =
          session.totalCents ??
          (mode === "full_book" ? fullBookPriceCents : previewOnlyPriceCents);
        const sessionCurrency = session.currency ?? currency;
        captureEvent("checkout_started", {
          bookId,
          runId,
          mode,
          currency: sessionCurrency,
          locale,
          pageCount: mode === "full_book" ? fullBookPageCount : slots.length,
          priceCents,
        });
        const sentMetaCheckout = trackMetaInitiateCheckout({
          value: priceCents / 100,
          currency: sessionCurrency.toUpperCase(),
          numItems: 1,
        });
        if (sentMetaCheckout) {
          await new Promise(resolve => setTimeout(resolve, 150));
        }
        window.location.assign(session.checkoutUrl);
      } else {
        setCheckoutError(t("bookPreview.checkoutStartError"));
        setPendingCheckoutMode(null);
      }
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setCheckoutError(err?.message ?? t("bookPreview.checkoutStartError"));
      }
      setPendingCheckoutMode(null);
    }
  }

  function handleManualRefreshPayment() {
    setPollTimedOut(false);
    setPollAttempt(count => count + 1);
    void ordersQuery.refetch();
    void refetchBookPages();
  }

  const download = useMutation({
    mutationFn: async () => {
      if (isDirty) {
        await updateBook.mutateAsync(buildBookUpdatePayload(form));
        setJustSaved(true);
      }
      const blob = await api.downloadPrintablePdf(bookId, runId, {
        paperSize,
      });
      captureEvent("pdf_downloaded", {
        bookId,
        runId,
        pageCount: slots.length,
        paperSize,
        source: "preview",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = pdfFilenameForPaperSize(paperSize);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: error => {
      if (error instanceof UnauthorizedError) navigate({ to: "/sign-in" });
    },
  });

  async function copyToClipboard(text, onCopied) {
    try {
      await navigator.clipboard.writeText(text);
      onCopied(true);
      setTimeout(() => onCopied(false), 2500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  async function handleCreateOrRotateShare(rotate = false) {
    if (!bookId || !canDownload) return;
    setShareError(null);
    setShareCopied(false);
    try {
      if (isDirty) {
        await updateBook.mutateAsync(buildBookUpdatePayload(form));
        setJustSaved(true);
      }
      const result = await createBookShare.mutateAsync({ rotate });
      if (result?.share?.shareToken && !rotate) {
        const url = `${window.location.origin}/b/${result.share.shareToken}`;
        await copyToClipboard(url, setShareCopied);
      }
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setShareError(t("bookPreview.share.error"));
      }
    }
  }

  async function handleRevokeShare() {
    if (!bookId) return;
    setShareError(null);
    setShareCopied(false);
    try {
      await revokeBookShare.mutateAsync();
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setShareError(t("bookPreview.share.error"));
      }
    }
  }

  async function handleCreateGiftLink(mode) {
    if (!bookId || !runId || !canDownload) return;
    setGiftError(null);
    setGiftCopied(false);
    try {
      if (isDirty) {
        await updateBook.mutateAsync(buildBookUpdatePayload(form));
        setJustSaved(true);
      }
      const currency = currencyForLocale(locale).toLowerCase();
      const draft = await createDraftOrder.mutateAsync({
        runId,
        mode,
        currency,
        locale,
      });
      setCreatedGiftOrder(draft);
      if (draft?.checkoutToken) {
        const url = `${window.location.origin}/g/${draft.checkoutToken}`;
        await copyToClipboard(url, setGiftCopied);
      }
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setGiftError(t("bookPreview.gift.createError"));
      }
    }
  }

  async function handleRedeemGiftVoucher(modeOverride) {
    if (!bookId || !runId || !canDownload || !activeVoucher) return;
    setVoucherRedeemError(null);
    const mode =
      modeOverride ?? (queuedPhotoCount > 0 ? "full_book" : "preview_only");
    const scope = `${bookId}:${runId}:${activeVoucher.voucherId}:${mode}`;
    if (redeemIdempotencyKeyRef.current.scope !== scope) {
      redeemIdempotencyKeyRef.current = {
        scope,
        key: crypto.randomUUID(),
      };
    }

    try {
      if (isDirty) {
        await updateBook.mutateAsync(buildBookUpdatePayload(form));
        setJustSaved(true);
      }
      const result = await redeemGiftVoucher.mutateAsync({
        payload: {
          voucherId: activeVoucher.voucherId,
          mode,
          runId,
        },
        idempotencyKey: redeemIdempotencyKeyRef.current.key,
      });
      captureEvent("gift_voucher_redeemed", {
        bookId,
        runId,
        voucherId: activeVoucher.voucherId,
        mode,
        bookPageCount:
          mode === "preview_only" ? slots.length : fullBookPageCount,
        giftPageCount: activeVoucher.pageCount,
      });
      if (result?.mode === "full_book" && result?.remainderRunId) {
        void queryClient.invalidateQueries({
          queryKey: ["book-pages", bookId, runId],
        });
        void queryClient.invalidateQueries({
          queryKey: ["book-orders", bookId],
        });
        void queryClient.invalidateQueries({ queryKey: ["my-gift-vouchers"] });
        void queryClient.invalidateQueries({ queryKey: ["books"] });
        void queryClient.invalidateQueries({
          queryKey: ["book-share", bookId],
        });
        navigate({
          to: "/books/new/creating",
          search: { bookId, runId: result.remainderRunId },
          replace: true,
        });
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["book-pages", bookId, runId],
        }),
        queryClient.invalidateQueries({ queryKey: ["book-orders", bookId] }),
        queryClient.invalidateQueries({ queryKey: ["my-gift-vouchers"] }),
        queryClient.invalidateQueries({ queryKey: ["books"] }),
        queryClient.invalidateQueries({ queryKey: ["book-share", bookId] }),
      ]);
    } catch (err) {
      if (err instanceof UnauthorizedError) return;
      if (err instanceof ApiError) {
        if (err.code === "gift_page_limit_exceeded") {
          setVoucherRedeemError(
            t("bookPreview.voucher.overLimitError", {
              giftPages: activeVoucher.pageCount,
              bookPages: fullBookPageCount,
            })
          );
          return;
        }
        if (err.code === "voucher_already_redeemed") {
          setVoucherRedeemError(t("bookPreview.voucher.alreadyRedeemedError"));
          void myVouchersQuery.refetch();
          return;
        }
        if (err.code === "already_paid") {
          void ordersQuery.refetch();
          void refetchBookPages();
          return;
        }
      }
      setVoucherRedeemError(t("bookPreview.voucher.redeemError"));
    }
  }

  function handleBackToReview() {
    navigate({
      to: "/books/new/pages",
      search: { bookId, runId, ...(voucherId ? { voucherId } : {}) },
    });
  }

  const activeTemplate = getCoverTemplate(form.coverTemplate);
  const activeColorMode = resolveCoverColorMode(form.coverColorMode);

  if (shouldRedirect) {
    return null;
  }

  return (
    <AppShell>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("bookPreview.eyebrow")}</span>
        <h1 className={styles.heading}>{t("bookPreview.heading")}</h1>
        {!isLoading && !isError && (
          <p className={styles.lead}>
            {slots.length === 0
              ? t("bookPreview.leadEmpty")
              : !canDownload
                ? t("bookPreview.leadNeedsApproval")
                : canDownloadPdf
                  ? t("bookPreview.leadReadyToPrint", { count: slots.length })
                  : queuedPhotoCount > 0
                    ? t("bookPreview.leadPreviewWithQueued", {
                        pages: slots.length,
                        count: queuedPhotoCount,
                      })
                    : t("bookPreview.leadReadyToUnlock", {
                        count: slots.length,
                      })}
          </p>
        )}
      </header>

      {isReturningFromCancel && (
        <div className={styles.cancelBanner} role="status">
          <span>{t("bookPreview.cancelBanner")}</span>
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

      {isLoading ? (
        <p className={styles.loading}>{t("bookPreview.loading")}</p>
      ) : isError ? (
        <p className={styles.loading} role="alert">
          {t("bookPreview.loadError")}
        </p>
      ) : slots.length === 0 ? (
        <p className={styles.loading}>{t("bookPreview.noPages")}</p>
      ) : (
        <>
          <section
            className={styles.keepsakeSection}
            aria-labelledby="cover-and-note-heading"
          >
            <div className={styles.sectionHeader}>
              <h2 id="cover-and-note-heading" className={styles.sectionHeading}>
                {t("bookPreview.coverSectionHeading")}
              </h2>
              <p className={styles.sectionLead}>
                {t("bookPreview.coverSectionLead")}
              </p>
            </div>

            <div className={styles.keepsakePreviews}>
              <FrontCoverPreview
                title={form.title}
                childName={form.childName}
                template={activeTemplate}
                colorMode={activeColorMode}
              />
              <BackNotePreview
                childName={form.childName}
                dedicationNote={form.dedicationNote}
                dedicationFrom={form.dedicationFrom}
                template={activeTemplate}
              />
            </div>

            <div className={styles.editorCard}>
              <div className={styles.pickerBlock}>
                <div className={styles.pickerHeaderRow}>
                  <span className={styles.fieldLabel}>
                    {t("bookPreview.coverTemplateLabel")}
                  </span>
                  <div
                    className={styles.colorModeToggle}
                    role="group"
                    aria-label={t("bookPreview.coverPrintStyleAria")}
                  >
                    <button
                      type="button"
                      className={`${styles.colorModeBtn} ${activeColorMode === "bw" ? styles.colorModeBtnActive : ""}`}
                      aria-pressed={activeColorMode === "bw"}
                      onClick={() => updateField({ coverColorMode: "bw" })}
                    >
                      {t("bookPreview.colorModeBw")}
                    </button>
                    <button
                      type="button"
                      className={`${styles.colorModeBtn} ${activeColorMode === "color" ? styles.colorModeBtnActive : ""}`}
                      aria-pressed={activeColorMode === "color"}
                      onClick={() => updateField({ coverColorMode: "color" })}
                    >
                      {t("bookPreview.colorModeColor")}
                    </button>
                  </div>
                </div>
                <div
                  className={styles.coverPicker}
                  role="group"
                  aria-label={t("bookPreview.chooseCoverTemplateAria")}
                >
                  {COVER_TEMPLATES.map(template => (
                    <TemplatePickerItem
                      key={template.id}
                      template={template}
                      colorMode={activeColorMode}
                      selected={activeTemplate.id === template.id}
                      onSelect={() =>
                        updateField({ coverTemplate: template.id })
                      }
                    />
                  ))}
                </div>
              </div>

              <div className={styles.editorGrid}>
                <div className={styles.field}>
                  <label
                    htmlFor="preview-book-title"
                    className={styles.fieldLabel}
                  >
                    {t("bookPreview.bookTitleLabel")}
                  </label>
                  <input
                    id="preview-book-title"
                    type="text"
                    className={styles.input}
                    maxLength={BOOK_TEXT_LIMITS.title}
                    value={form.title}
                    onChange={e => updateField({ title: e.target.value })}
                    placeholder={defaultCoverTitle}
                  />
                </div>

                <div className={styles.field}>
                  <label
                    htmlFor="preview-child-name"
                    className={styles.fieldLabel}
                  >
                    {t("bookPreview.childNameLabel")}
                  </label>
                  <input
                    id="preview-child-name"
                    type="text"
                    className={styles.input}
                    maxLength={BOOK_TEXT_LIMITS.childName}
                    value={form.childName}
                    onChange={e => updateField({ childName: e.target.value })}
                    placeholder={t("bookPreview.childNamePlaceholder")}
                  />
                </div>

                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <div className={styles.labelRow}>
                    <label
                      htmlFor="preview-dedication-note"
                      className={styles.fieldLabel}
                    >
                      {t("bookPreview.dedicationNoteLabel")}
                    </label>
                    <span className={styles.charCount}>
                      {form.dedicationNote.length}/
                      {BOOK_TEXT_LIMITS.dedicationNote}
                    </span>
                  </div>
                  <textarea
                    id="preview-dedication-note"
                    rows={3}
                    className={styles.textarea}
                    maxLength={BOOK_TEXT_LIMITS.dedicationNote}
                    value={form.dedicationNote}
                    onChange={e =>
                      updateField({ dedicationNote: e.target.value })
                    }
                    placeholder={t("bookPreview.dedicationNotePlaceholder")}
                  />
                </div>

                <div className={styles.field}>
                  <label
                    htmlFor="preview-dedication-from"
                    className={styles.fieldLabel}
                  >
                    {t("bookPreview.dedicationFromLabel")}
                  </label>
                  <input
                    id="preview-dedication-from"
                    type="text"
                    className={styles.input}
                    maxLength={BOOK_TEXT_LIMITS.dedicationFrom}
                    value={form.dedicationFrom}
                    onChange={e =>
                      updateField({ dedicationFrom: e.target.value })
                    }
                    placeholder={t("bookPreview.dedicationFromPlaceholder")}
                  />
                </div>

                <div className={styles.saveRow}>
                  <button
                    type="button"
                    className={styles.saveBtn}
                    onClick={saveBookDetails}
                    disabled={!isDirty || updateBook.isPending}
                  >
                    {updateBook.isPending
                      ? t("bookPreview.saving")
                      : t("bookPreview.saveCoverAndNote")}
                  </button>
                  {justSaved && !isDirty && (
                    <span className={styles.savedStatus} role="status">
                      {t("bookPreview.saved")}
                    </span>
                  )}
                  {updateBook.isError &&
                    !(updateBook.error instanceof UnauthorizedError) && (
                      <span className={styles.errorText} role="alert">
                        {t("bookPreview.saveError")}
                      </span>
                    )}
                </div>
              </div>
            </div>
          </section>

          <section
            className={styles.interiorSection}
            aria-labelledby="interior-pages-heading"
          >
            <div className={styles.sectionHeader}>
              <h2 id="interior-pages-heading" className={styles.sectionHeading}>
                {t("bookPreview.interiorHeading")}
              </h2>
            </div>
            <BookReader key={`${bookId}/${runId}`} slots={slots} />
          </section>
        </>
      )}

      {!isLoading && !isError && slots.length > 0 && (
        <section
          className={styles.actionPanel}
          aria-label={t("bookPreview.actionPanelAria")}
        >
          {isConfirmingPayment ? (
            <div className={styles.confirmBox} role="status" aria-live="polite">
              <div className={styles.confirmRow}>
                {!pollTimedOut && (
                  <span className={styles.spinner} aria-hidden="true" />
                )}
                <div>
                  <strong className={styles.confirmTitle}>
                    {pollTimedOut
                      ? t("bookPreview.confirmingPaymentTimeout")
                      : t("bookPreview.confirmingPayment")}
                  </strong>
                  <p className={styles.confirmCopy}>
                    {pollTimedOut
                      ? t("bookPreview.confirmingPaymentTimeoutCopy")
                      : t("bookPreview.confirmingPaymentCopy")}
                  </p>
                </div>
              </div>
              {pollTimedOut && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleManualRefreshPayment}
                >
                  {t("bookPreview.checkPaymentStatus")}
                </button>
              )}
            </div>
          ) : canDownloadPdf ? (
            <div className={styles.downloadPanel}>
              {paidOrder?.isGift && (
                <div className={styles.giftAttribution} role="status">
                  <p className={styles.giftAttributionTitle}>
                    {paidOrder.payerName
                      ? t("bookPreview.gift.paidByName", {
                          name: paidOrder.payerName,
                        })
                      : t("bookPreview.gift.paidAsGift")}
                    {paidOrder.payerEmail ? ` (${paidOrder.payerEmail})` : ""}
                  </p>
                  {paidOrder.giftMessage && (
                    <blockquote className={styles.giftAttributionNote}>
                      “{paidOrder.giftMessage}”
                    </blockquote>
                  )}
                </div>
              )}
              <div className={styles.downloadActions}>
                <div className={styles.downloadControls}>
                  <div className={styles.paperSizeRow}>
                    <span className={styles.paperSizeLabel}>
                      {t("bookPreview.paperSizeLabel")}
                    </span>
                    <div
                      className={styles.colorModeToggle}
                      role="group"
                      aria-label={t("bookPreview.paperSizeAria")}
                    >
                      <button
                        type="button"
                        className={`${styles.colorModeBtn} ${paperSize === "letter" ? styles.colorModeBtnActive : ""}`}
                        aria-pressed={paperSize === "letter"}
                        disabled={download.isPending}
                        onClick={() => setSelectedPaperSize("letter")}
                      >
                        {t("bookPreview.paperSizeLetter")}
                      </button>
                      <button
                        type="button"
                        className={`${styles.colorModeBtn} ${paperSize === "a4" ? styles.colorModeBtnActive : ""}`}
                        aria-pressed={paperSize === "a4"}
                        disabled={download.isPending}
                        onClick={() => setSelectedPaperSize("a4")}
                      >
                        {t("bookPreview.paperSizeA4")}
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => download.mutate()}
                    disabled={
                      !canDownload || download.isPending || updateBook.isPending
                    }
                  >
                    {download.isPending
                      ? t("bookPreview.preparingPdf")
                      : download.isError
                        ? t("bookPreview.retryPdfDownload")
                        : t("bookPreview.downloadPrintablePdf")}
                  </button>
                </div>
                <p className={styles.printTips}>
                  <strong>{t("bookPreview.printTipsLabel")}</strong>
                  {paperSize === "a4"
                    ? t("bookPreview.printTipsA4")
                    : t("bookPreview.printTipsLetter")}
                </p>
              </div>
              {download.isError &&
                !(download.error instanceof UnauthorizedError) && (
                  <p className={styles.downloadMessage} role="alert">
                    {download.error.code === "printable_pdf_not_ready"
                      ? t("bookPreview.pdfNotReady")
                      : download.error.code === "printable_pdf_too_large"
                        ? t("bookPreview.pdfTooLarge")
                        : t("bookPreview.pdfDownloadError")}
                  </p>
                )}
            </div>
          ) : (
            <>
              {activeVoucher &&
                (canRedeemFullWithVoucher ? (
                  <div className={styles.voucherCard}>
                    <div className={styles.voucherCardHeader}>
                      <span className={styles.voucherEyebrow}>
                        {t("bookPreview.voucher.eyebrow")}
                      </span>
                      <h3 className={styles.voucherTitle}>
                        {activeVoucher.buyerName
                          ? t("bookPreview.voucher.readyTitleWithBuyer", {
                              buyer: activeVoucher.buyerName,
                              count: activeVoucher.pageCount,
                            })
                          : t("bookPreview.voucher.readyTitle", {
                              count: activeVoucher.pageCount,
                            })}
                      </h3>
                      <p className={styles.voucherCopy}>
                        {queuedPhotoCount > 0
                          ? t("bookPreview.voucher.readyCopyWithQueued", {
                              total: fullBookPageCount,
                              queued: queuedPhotoCount,
                            })
                          : t("bookPreview.voucher.readyCopy", {
                              total: fullBookPageCount,
                            })}
                      </p>
                      {activeVoucher.giftMessage && (
                        <p className={styles.voucherNote}>
                          “{activeVoucher.giftMessage}”
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={
                        !canDownload ||
                        redeemGiftVoucher.isPending ||
                        pendingCheckoutMode !== null ||
                        updateBook.isPending
                      }
                      onClick={() =>
                        handleRedeemGiftVoucher(
                          queuedPhotoCount > 0 ? "full_book" : "preview_only"
                        )
                      }
                    >
                      {redeemGiftVoucher.isPending
                        ? t("bookPreview.voucher.redeeming")
                        : activeVoucher.buyerName
                          ? t("bookPreview.voucher.unlockWithBuyerCta", {
                              buyer: activeVoucher.buyerName,
                              zeroPrice: formatBookPrice(0, locale),
                            })
                          : t("bookPreview.voucher.unlockCta", {
                              zeroPrice: formatBookPrice(0, locale),
                            })}
                    </button>
                    {voucherRedeemError && (
                      <p className={styles.checkoutError} role="alert">
                        {voucherRedeemError}
                      </p>
                    )}
                  </div>
                ) : canRedeemPreviewOnlyWithVoucher ? (
                  <div className={styles.voucherWarning} role="status">
                    <h3 className={styles.voucherWarningTitle}>
                      {t("bookPreview.voucher.overLimitTitle", {
                        giftPages: activeVoucher.pageCount,
                      })}
                    </h3>
                    <p className={styles.voucherWarningBody}>
                      {t("bookPreview.voucher.overLimitPreviewFallbackBody", {
                        giftPages: activeVoucher.pageCount,
                        bookPages: fullBookPageCount,
                        previewPages: slots.length,
                      })}
                    </p>
                    <div className={styles.voucherWarningActions}>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={
                          !canDownload ||
                          redeemGiftVoucher.isPending ||
                          pendingCheckoutMode !== null ||
                          updateBook.isPending
                        }
                        onClick={() => handleRedeemGiftVoucher("preview_only")}
                      >
                        {redeemGiftVoucher.isPending
                          ? t("bookPreview.voucher.redeeming")
                          : t("bookPreview.voucher.unlockPreviewOnlyCta", {
                              count: slots.length,
                              zeroPrice: formatBookPrice(0, locale),
                            })}
                      </button>
                    </div>
                    {voucherRedeemError && (
                      <p className={styles.checkoutError} role="alert">
                        {voucherRedeemError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className={styles.voucherWarning} role="status">
                    <h3 className={styles.voucherWarningTitle}>
                      {t("bookPreview.voucher.overLimitTitle", {
                        giftPages: activeVoucher.pageCount,
                      })}
                    </h3>
                    <p className={styles.voucherWarningBody}>
                      {t("bookPreview.voucher.overLimitBody", {
                        giftPages: activeVoucher.pageCount,
                        bookPages: fullBookPageCount,
                        excess: fullBookPageCount - activeVoucher.pageCount,
                      })}
                    </p>
                    <div className={styles.voucherWarningActions}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={handleBackToReview}
                      >
                        {t("bookPreview.voucher.trimInReviewCta")}
                      </button>
                    </div>
                  </div>
                ))}

              {queuedPhotoCount > 0 ? (
                <div className={styles.unlockTwoCol}>
                  <div
                    className={`${styles.unlockCard} ${styles.unlockCardPrimary}`}
                  >
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={
                        !canDownload ||
                        pendingCheckoutMode !== null ||
                        redeemGiftVoucher.isPending ||
                        updateBook.isPending
                      }
                      onClick={() => handleStartCheckout("full_book")}
                    >
                      {pendingCheckoutMode === "full_book"
                        ? t("bookPreview.redirectingCheckout")
                        : t("bookPreview.unlockFullBook", {
                            count: fullBookPageCount,
                            price: formatBookPrice(fullBookPriceCents, locale),
                          })}
                    </button>
                    <p className={styles.unlockSubtext}>
                      {t("bookPreview.unlockFullBookSub", {
                        count: queuedPhotoCount,
                      })}
                    </p>
                  </div>

                  <div className={styles.unlockCard}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={
                        !canDownload ||
                        pendingCheckoutMode !== null ||
                        redeemGiftVoucher.isPending ||
                        updateBook.isPending
                      }
                      onClick={() => handleStartCheckout("preview_only")}
                    >
                      {pendingCheckoutMode === "preview_only"
                        ? t("bookPreview.redirectingCheckout")
                        : t("bookPreview.unlockPreviewOnly", {
                            count: slots.length,
                            price: formatBookPrice(
                              previewOnlyPriceCents,
                              locale
                            ),
                          })}
                    </button>
                    <p className={styles.unlockSubtext}>
                      {t("bookPreview.unlockPreviewOnlySub", {
                        count: queuedPhotoCount,
                        pages: slots.length,
                      })}
                    </p>
                  </div>
                </div>
              ) : (
                <div className={styles.unlockSingle}>
                  <button
                    type="button"
                    className={
                      activeVoucher ? styles.secondaryBtn : styles.primaryBtn
                    }
                    disabled={
                      !canDownload ||
                      pendingCheckoutMode !== null ||
                      redeemGiftVoucher.isPending ||
                      updateBook.isPending
                    }
                    onClick={() => handleStartCheckout("preview_only")}
                  >
                    {pendingCheckoutMode === "preview_only"
                      ? t("bookPreview.redirectingCheckout")
                      : t("bookPreview.unlockAndDownload", {
                          count: slots.length,
                          price: formatBookPrice(previewOnlyPriceCents, locale),
                        })}
                  </button>
                  <p className={styles.unlockSubtext}>
                    {t("bookPreview.unlockSingleSub")}
                  </p>
                </div>
              )}
            </>
          )}

          {checkoutError && (
            <p className={styles.checkoutError} role="alert">
              {checkoutError}
            </p>
          )}

          {!isConfirmingPayment && !canDownloadPdf && canDownload && (
            <div className={styles.giftDivider}>
              <div className={styles.giftHeaderRow}>
                <div>
                  <h3 className={styles.subPanelHeading}>
                    {t("bookPreview.gift.heading")}
                  </h3>
                  <p className={styles.subPanelCopy}>
                    {t("bookPreview.gift.description")}
                  </p>
                </div>
              </div>

              {queuedPhotoCount > 0 && (
                <div
                  className={styles.colorModeToggle}
                  role="group"
                  aria-label={t("bookPreview.gift.modeAria")}
                >
                  <button
                    type="button"
                    className={`${styles.colorModeBtn} ${effectiveGiftMode === "full_book" ? styles.colorModeBtnActive : ""}`}
                    aria-pressed={effectiveGiftMode === "full_book"}
                    onClick={() => setGiftMode("full_book")}
                  >
                    {t("bookPreview.gift.modeFullBook", {
                      count: fullBookPageCount,
                      price: formatBookPrice(fullBookPriceCents, locale),
                    })}
                  </button>
                  <button
                    type="button"
                    className={`${styles.colorModeBtn} ${effectiveGiftMode === "preview_only" ? styles.colorModeBtnActive : ""}`}
                    aria-pressed={effectiveGiftMode === "preview_only"}
                    onClick={() => setGiftMode("preview_only")}
                  >
                    {t("bookPreview.gift.modePreviewOnly", {
                      count: slots.length,
                      price: formatBookPrice(previewOnlyPriceCents, locale),
                    })}
                  </button>
                </div>
              )}

              {giftLink && (
                <div className={styles.linkBox}>
                  <input
                    type="text"
                    readOnly
                    value={giftLink}
                    aria-label={t("bookPreview.gift.linkAria")}
                    className={styles.linkInput}
                    onFocus={e => e.target.select()}
                  />
                  <button
                    type="button"
                    className={styles.saveBtn}
                    onClick={() => copyToClipboard(giftLink, setGiftCopied)}
                  >
                    {giftCopied
                      ? t("bookPreview.share.copied")
                      : t("bookPreview.gift.copyLink")}
                  </button>
                </div>
              )}

              <div className={styles.subPanelActions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={
                    createDraftOrder.isPending ||
                    updateBook.isPending ||
                    pendingCheckoutMode !== null
                  }
                  onClick={() => handleCreateGiftLink(effectiveGiftMode)}
                >
                  {createDraftOrder.isPending
                    ? t("bookPreview.gift.creating")
                    : giftLink
                      ? t("bookPreview.gift.createNewLink")
                      : t("bookPreview.gift.createLink")}
                </button>
                <span className={styles.expiryHint}>
                  {t("bookPreview.gift.expiryNote")}
                </span>
              </div>

              {giftError && (
                <p className={styles.errorText} role="alert">
                  {giftError}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {!isLoading && !isError && slots.length > 0 && canDownload && !isPaid && (
        <section
          className={styles.sharePanel}
          aria-labelledby="share-preview-heading"
        >
          <div className={styles.shareHeader}>
            <h2 id="share-preview-heading" className={styles.subPanelHeading}>
              {t("bookPreview.share.heading")}
            </h2>
            <p className={styles.subPanelCopy}>
              {t("bookPreview.share.description")}
            </p>
          </div>

          {shareLink ? (
            <>
              <div className={styles.linkBox}>
                <input
                  type="text"
                  readOnly
                  value={shareLink}
                  aria-label={t("bookPreview.share.linkAria")}
                  className={styles.linkInput}
                  onFocus={e => e.target.select()}
                />
                <button
                  type="button"
                  className={styles.saveBtn}
                  onClick={() => copyToClipboard(shareLink, setShareCopied)}
                >
                  {shareCopied
                    ? t("bookPreview.share.copied")
                    : t("bookPreview.share.copyLink")}
                </button>
              </div>
              <div className={styles.subPanelActions}>
                <button
                  type="button"
                  className={styles.ghostActionBtn}
                  disabled={
                    createBookShare.isPending || revokeBookShare.isPending
                  }
                  onClick={() => handleCreateOrRotateShare(true)}
                >
                  {t("bookPreview.share.rotateLink")}
                </button>
                <button
                  type="button"
                  className={styles.dangerLinkBtn}
                  disabled={
                    createBookShare.isPending || revokeBookShare.isPending
                  }
                  onClick={handleRevokeShare}
                >
                  {t("bookPreview.share.revokeLink")}
                </button>
              </div>
            </>
          ) : (
            <div className={styles.subPanelActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={shareQuery.isLoading || createBookShare.isPending}
                onClick={() => handleCreateOrRotateShare(false)}
              >
                {createBookShare.isPending
                  ? t("bookPreview.share.creating")
                  : t("bookPreview.share.createLink")}
              </button>
            </div>
          )}

          {shareError && (
            <p className={styles.errorText} role="alert">
              {shareError}
            </p>
          )}
        </section>
      )}

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={handleBackToReview}
        >
          {t("bookPreview.backToReview")}
        </button>
      </div>
    </AppShell>
  );
}

function selectClaimedVoucher(
  claimedVouchers,
  targetVoucherId,
  fullBookPageCount
) {
  if (!Array.isArray(claimedVouchers) || claimedVouchers.length === 0) {
    return null;
  }
  if (targetVoucherId) {
    const explicit = claimedVouchers.find(v => v.voucherId === targetVoucherId);
    if (explicit) return explicit;
  }
  const covering = claimedVouchers
    .filter(v => v.pageCount >= fullBookPageCount)
    .sort((a, b) => a.pageCount - b.pageCount);
  if (covering.length > 0) return covering[0];
  return [...claimedVouchers].sort((a, b) => b.pageCount - a.pageCount)[0];
}

function findPaidOrder(orders, targetOrderId) {
  if (!Array.isArray(orders) || orders.length === 0) return null;
  if (targetOrderId) {
    const exact = orders.find(
      o => o.orderId === targetOrderId && o.status === "paid"
    );
    if (exact) return exact;
  }
  return orders.find(o => o.status === "paid") ?? null;
}

function TemplatePickerItem({ template, colorMode, selected, onSelect }) {
  const { t } = useTranslation();
  const templateName = t(`coverTemplates.${template.id}.name`, {
    defaultValue: template.name,
  });
  const templateTagline = t(`coverTemplates.${template.id}.tagline`, {
    defaultValue: template.tagline,
  });

  return (
    <button
      type="button"
      className={`${styles.coverThumbBtn} ${selected ? styles.coverThumbSelected : ""}`}
      aria-pressed={selected}
      title={templateTagline}
      onClick={onSelect}
    >
      <span className={styles.coverThumbFrame}>
        <img
          src={template.artwork[colorMode]}
          alt={templateName}
          loading="lazy"
          decoding="async"
          className={styles.coverThumbImg}
        />
      </span>
      <span className={styles.coverThumbLabel}>{templateName}</span>
    </button>
  );
}

function useDecodedImage(url) {
  const [decodedUrl, setDecodedUrl] = useState(null);

  useEffect(() => {
    if (!url) return;
    let current = true;
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => {
        if (current) setDecodedUrl(url);
      },
      () => {
        // The page can still show its usual placeholder when an image fails.
      }
    );
    return () => {
      current = false;
    };
  }, [url]);

  return decodedUrl;
}

function usePageAssets(slot) {
  const artwork = useArtifactAccess(
    displayCandidate(slot?.currentPage)?.artifactId ?? null
  ).url;
  const source = useArtifactAccess(slot?.sourceArtifactId).url;
  const decodedArtwork = useDecodedImage(artwork);
  const decodedSource = useDecodedImage(source);
  return { artwork, source, decodedArtwork, decodedSource };
}

function BookReader({ slots }) {
  const { t } = useTranslation();
  const [reader, setReader] = useState({
    index: 0,
    turn: null,
    pendingIds: [],
    turnNumber: 0,
  });
  const { turn } = reader;
  const current = Math.min(reader.index, slots.length - 1);
  const previousAssets = usePageAssets(slots[current - 1]);
  const currentAssets = usePageAssets(slots[current]);
  const nextAssets = usePageAssets(slots[current + 1]);
  const queuedAssets = usePageAssets(
    slots.find(slot => slot.originalPageId === reader.pendingIds[0])
  );
  const nearbyAssets = {
    [current - 1]: previousAssets,
    [current]: currentAssets,
    [current + 1]: nextAssets,
  };
  const decodedUrls = new Set(
    [...Object.values(nearbyAssets), queuedAssets].flatMap(assets => [
      assets.decodedArtwork,
      assets.decodedSource,
    ])
  );

  function requestedIndex(state) {
    const ids = [...state.pendingIds].reverse();
    ids.push(state.turn?.targetId);
    for (const id of ids) {
      const index = slots.findIndex(slot => slot.originalPageId === id);
      if (index >= 0) return index;
    }
    return Math.min(state.index, slots.length - 1);
  }

  function move(direction, event) {
    const instant = event.detail === 0 || prefersReducedMotion();

    setReader(state => {
      const target = requestedIndex(state) + direction;
      if (target < 0 || target >= slots.length) return state;
      if (instant) {
        return { ...state, index: target, turn: null, pendingIds: [] };
      }
      if (state.turn && target === Math.min(state.index, slots.length - 1)) {
        return { ...state, index: target, turn: null, pendingIds: [] };
      }
      if (state.turn || state.pendingIds.length > 0) {
        const targetId = slots[target].originalPageId;
        const activeId =
          state.turn?.targetId ??
          slots[Math.min(state.index, slots.length - 1)].originalPageId;
        if (targetId === activeId) return { ...state, pendingIds: [] };

        const queuedIndex = state.pendingIds.indexOf(targetId);
        return {
          ...state,
          pendingIds:
            queuedIndex < 0
              ? [...state.pendingIds, targetId]
              : state.pendingIds.slice(0, queuedIndex + 1),
        };
      }

      return startPageStep(state, target, slots, nearbyAssets, decodedUrls);
    });
  }

  useEffect(() => {
    if (turn || reader.pendingIds.length === 0) return;

    setReader(state => {
      if (state.turn || state.pendingIds.length === 0) return state;
      const [targetId, ...pendingIds] = state.pendingIds;
      const target = slots.findIndex(slot => slot.originalPageId === targetId);
      const remaining = { ...state, pendingIds };
      if (target < 0) return remaining;
      if (prefersReducedMotion()) return { ...remaining, index: target };
      return startPageStep(remaining, target, slots, nearbyAssets, decodedUrls);
    });
  }, [turn, reader.pendingIds, slots, nearbyAssets, decodedUrls]);

  function finishTurn(event) {
    if (event.currentTarget !== event.target) return;
    setReader(state => {
      if (state.turn !== turn) return state;
      const target = slots.findIndex(
        slot => slot.originalPageId === turn.targetId
      );
      return { ...state, index: target < 0 ? state.index : target, turn: null };
    });
  }

  const targetIndex = turn
    ? slots.findIndex(slot => slot.originalPageId === turn.targetId)
    : -1;
  const forward = turn?.direction === 1;
  const backward = turn?.direction === -1;
  const referenceImage = backward
    ? turn.to.source
    : (turn?.from ?? currentAssets).source;
  const referencePage =
    backward && targetIndex >= 0 ? targetIndex + 1 : current + 1;
  const leafReference = forward ? turn.to.source : turn?.from.source;
  const artBeneathLeaf = forward
    ? turn.to.artwork
    : (turn?.from ?? currentAssets).artwork;
  const leafArt = forward ? turn.from.artwork : turn?.to.artwork;
  const requested = requestedIndex(reader);
  const previousDisabled = requested === 0;
  const nextDisabled = requested === slots.length - 1;

  return (
    <>
      <div className={styles.spread}>
        <div className={`${styles.sheet} ${styles.leftSheet}`}>
          <ReferencePhoto
            url={referenceImage}
            alt={t("bookPreview.reader.originalPhotoAlt", {
              number: referencePage,
            })}
          />
        </div>
        <div className={`${styles.sheet} ${styles.rightSheet}`}>
          <PageArt
            url={artBeneathLeaf}
            alt={t("bookPreview.reader.coloringArtworkAlt", {
              number: current + (forward ? 2 : 1),
            })}
          />
        </div>
        {turn && (
          <div
            key={reader.turnNumber}
            className={`${styles.leaf} ${forward ? styles.leafForward : styles.leafBackward}`}
            onAnimationEnd={finishTurn}
            aria-hidden="true"
          >
            <div
              className={`${styles.sheet} ${styles.rightSheet} ${styles.leafFace}`}
            >
              <PageArt url={leafArt} alt="" />
            </div>
            <div
              className={`${styles.sheet} ${styles.leftSheet} ${styles.leafFace} ${styles.leafBack}`}
            >
              <ReferencePhoto url={leafReference} alt="" />
            </div>
          </div>
        )}
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={event => move(-1, event)}
          aria-disabled={previousDisabled}
        >
          {t("bookPreview.reader.previousPage")}
        </button>
        <span className={styles.pageCount} role="status">
          {t("bookPreview.reader.pageOf", {
            current: current + 1,
            total: slots.length,
          })}
        </span>
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={event => move(1, event)}
          aria-disabled={nextDisabled}
        >
          {t("bookPreview.reader.nextPage")}
        </button>
      </div>
    </>
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function startPageStep(state, target, slots, nearbyAssets, decodedUrls) {
  const index = Math.min(state.index, slots.length - 1);
  const from = nearbyAssets[index];
  const to = nearbyAssets[target];
  const ready = assets =>
    assets?.artwork &&
    assets.source &&
    decodedUrls.has(assets.artwork) &&
    decodedUrls.has(assets.source);

  if (Math.abs(target - index) !== 1 || !ready(from) || !ready(to)) {
    return { ...state, index: target, turn: null };
  }

  return {
    ...state,
    index,
    turnNumber: state.turnNumber + 1,
    turn: {
      direction: target - index,
      targetId: slots[target].originalPageId,
      from,
      to,
    },
  };
}

function ReferencePhoto({ url, alt }) {
  const { t } = useTranslation();
  return (
    <>
      <PageArt url={url} alt={alt} />
      <span className={styles.referenceLabel}>
        {t("bookPreview.reader.referenceLabel")}
      </span>
    </>
  );
}

function PageArt({ url, alt }) {
  return url ? (
    <img src={url} alt={alt} decoding="async" className={styles.pageImage} />
  ) : (
    <div className={styles.pagePlaceholder} aria-hidden="true" />
  );
}
