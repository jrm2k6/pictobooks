import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";
import {
  canContinueReview,
  includedPageSlots,
} from "../hooks/reconcile-page-slots.js";
import { AppShell } from "../app-shell.jsx";
import { useBookPages } from "../hooks/use-book-pages.js";
import { useBookOrders } from "../hooks/use-book-orders.js";
import { useCreateCheckout } from "../hooks/use-create-checkout.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { useUpdateBook } from "../hooks/use-update-book.js";
import { useArtifactAccess } from "../hooks/use-artifact-access.js";
import { calculateBookPriceCents, formatUsd } from "../pricing.js";
import {
  COVER_TEMPLATES,
  getCoverTemplate,
  resolveCoverColorMode,
} from "@pictobook/shared/covers";
import {
  BOOK_TEXT_LIMITS,
  DEFAULT_COVER_TITLE,
  buildBookUpdatePayload,
  hasBookFormChanges,
  initialBookForm,
} from "./book-cover-note.js";
import { captureEvent } from "../analytics.js";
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
  const { bookId, runId, checkout, orderId } = useSearch({ strict: false });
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
    refetch: refetchBookPages,
  } = useBookPages(bookId, runId);
  const {
    previewPageCount,
    basePriceCents,
    extraPageCents,
    printablePdfEnabled: configPdfEnabled,
  } = usePipelineConfig();
  const updateBook = useUpdateBook(bookId);
  const createCheckout = useCreateCheckout(bookId);

  const [form, setForm] = useState(() => initialBookForm(book));
  const [hydratedBookId, setHydratedBookId] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const [pendingCheckoutMode, setPendingCheckoutMode] = useState(null);
  const [checkoutError, setCheckoutError] = useState(null);
  const [dismissedCancel, setDismissedCancel] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);

  useEffect(() => {
    if (!book || hydratedBookId === book.bookId) return;
    setForm(initialBookForm(book));
    setHydratedBookId(book.bookId);
  }, [book, hydratedBookId]);

  const isReturningFromSuccess = checkout === "success";
  const isReturningFromCancel = checkout === "cancelled" && !dismissedCancel;

  const ordersQuery = useBookOrders(bookId, {
    enabled: isReturningFromSuccess && order?.status !== "paid",
    refetchInterval: query => {
      if (!isReturningFromSuccess || pollTimedOut) return false;
      const list = query.state.data ?? [];
      const matched = findPaidOrder(list, orderId);
      return matched ? false : CHECKOUT_POLL_INTERVAL_MS;
    },
  });

  const polledPaidOrder = findPaidOrder(ordersQuery.data ?? [], orderId);
  const paidOrder =
    order?.status === "paid" ? order : (polledPaidOrder ?? null);
  const isPaid = Boolean(paidOrder);
  const isConfirmingPayment = isReturningFromSuccess && !isPaid;
  const canDownloadPdf = isPaid || printablePdfEnabled || configPdfEnabled;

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
    queryClient.invalidateQueries({ queryKey: ["book-pages", bookId, runId] });
    queryClient.invalidateQueries({ queryKey: ["books"] });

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
  }, [isReturningFromSuccess, paidOrder, bookId, runId, navigate, queryClient]);

  const slots = includedPageSlots(allSlots);
  const canDownload = !isLoading && !isError && canContinueReview(slots);
  const isDirty = Boolean(book) && hasBookFormChanges(form, book);

  const fullBookPageCount = slots.length + queuedPhotoCount;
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
      const basePreviewUrl = `${window.location.origin}/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(runId)}`;
      const session = await createCheckout.mutateAsync({
        runId,
        mode,
        successUrl: `${basePreviewUrl}&checkout=success`,
        cancelUrl: `${basePreviewUrl}&checkout=cancelled`,
      });
      if (session?.checkoutUrl) {
        captureEvent("checkout_started", {
          bookId,
          runId,
          mode,
          pageCount: mode === "full_book" ? fullBookPageCount : slots.length,
          priceCents:
            mode === "full_book" ? fullBookPriceCents : previewOnlyPriceCents,
        });
        window.location.assign(session.checkoutUrl);
      } else {
        setCheckoutError("Could not start checkout. Please try again.");
        setPendingCheckoutMode(null);
      }
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setCheckoutError(
          err?.message ?? "Could not start checkout. Please try again."
        );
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
      const blob = await api.downloadPrintablePdf(bookId, runId);
      captureEvent("pdf_downloaded", {
        bookId,
        runId,
        pageCount: slots.length,
        source: "preview",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "pictobook.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: error => {
      if (error instanceof UnauthorizedError) navigate({ to: "/sign-in" });
    },
  });

  function handleBackToReview() {
    navigate({ to: "/books/new/pages", search: { bookId, runId } });
  }

  const activeTemplate = getCoverTemplate(form.coverTemplate);
  const activeColorMode = resolveCoverColorMode(form.coverColorMode);

  return (
    <AppShell>
      <header className={styles.header}>
        <span className={styles.eyebrow}>Your book, start to finish</span>
        <h1 className={styles.heading}>Take a look through the book.</h1>
        {!isLoading && !isError && (
          <p className={styles.lead}>
            {slots.length === 0
              ? "Add a page in review to make your printable PDF."
              : !canDownload
                ? "Approve every included page in review to unlock your printable PDF."
                : canDownloadPdf
                  ? `Cover, ${slots.length} coloring page${slots.length === 1 ? "" : "s"}, and back dedication page — ready to print.`
                  : queuedPhotoCount > 0
                    ? `Your ${slots.length}-page free preview is ready, with ${queuedPhotoCount} more ${queuedPhotoCount === 1 ? "photo" : "photos"} waiting to unlock.`
                    : `Cover, ${slots.length} coloring page${slots.length === 1 ? "" : "s"}, and back dedication page — ready to unlock.`}
          </p>
        )}
      </header>

      {isReturningFromCancel && (
        <div className={styles.cancelBanner} role="status">
          <span>
            Checkout was cancelled — your cover edits and photos are still
            saved. You can unlock whenever you&apos;re ready.
          </span>
          <button
            type="button"
            className={styles.dismissBtn}
            aria-label="Dismiss notice"
            onClick={() => setDismissedCancel(true)}
          >
            ×
          </button>
        </div>
      )}

      {isLoading ? (
        <p className={styles.loading}>Loading your book…</p>
      ) : isError ? (
        <p className={styles.loading} role="alert">
          Something went wrong loading this book. Try reloading the page.
        </p>
      ) : slots.length === 0 ? (
        <p className={styles.loading}>No pages yet</p>
      ) : (
        <>
          <section
            className={styles.keepsakeSection}
            aria-labelledby="cover-and-note-heading"
          >
            <div className={styles.sectionHeader}>
              <h2 id="cover-and-note-heading" className={styles.sectionHeading}>
                Cover &amp; back dedication page
              </h2>
              <p className={styles.sectionLead}>
                Pick a cover theme, choose black-and-white (color-in) or soft
                color, and add an optional keepsake note for the back page.
                Edits save automatically when you download your PDF.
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
                  <span className={styles.fieldLabel}>Cover template</span>
                  <div
                    className={styles.colorModeToggle}
                    role="group"
                    aria-label="Cover print style"
                  >
                    <button
                      type="button"
                      className={`${styles.colorModeBtn} ${activeColorMode === "bw" ? styles.colorModeBtnActive : ""}`}
                      aria-pressed={activeColorMode === "bw"}
                      onClick={() => updateField({ coverColorMode: "bw" })}
                    >
                      B&amp;W (color-in)
                    </button>
                    <button
                      type="button"
                      className={`${styles.colorModeBtn} ${activeColorMode === "color" ? styles.colorModeBtnActive : ""}`}
                      aria-pressed={activeColorMode === "color"}
                      onClick={() => updateField({ coverColorMode: "color" })}
                    >
                      Soft color
                    </button>
                  </div>
                </div>
                <div
                  className={styles.coverPicker}
                  role="group"
                  aria-label="Choose cover template"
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
                    Book title
                  </label>
                  <input
                    id="preview-book-title"
                    type="text"
                    className={styles.input}
                    maxLength={BOOK_TEXT_LIMITS.title}
                    value={form.title}
                    onChange={e => updateField({ title: e.target.value })}
                    placeholder={DEFAULT_COVER_TITLE}
                  />
                </div>

                <div className={styles.field}>
                  <label
                    htmlFor="preview-child-name"
                    className={styles.fieldLabel}
                  >
                    Child&apos;s name (optional)
                  </label>
                  <input
                    id="preview-child-name"
                    type="text"
                    className={styles.input}
                    maxLength={BOOK_TEXT_LIMITS.childName}
                    value={form.childName}
                    onChange={e => updateField({ childName: e.target.value })}
                    placeholder="e.g. Lily"
                  />
                </div>

                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <div className={styles.labelRow}>
                    <label
                      htmlFor="preview-dedication-note"
                      className={styles.fieldLabel}
                    >
                      Back-page dedication note (optional)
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
                    placeholder="e.g. Happy 5th birthday! We loved turning our favorite summer memories into a book for you."
                  />
                </div>

                <div className={styles.field}>
                  <label
                    htmlFor="preview-dedication-from"
                    className={styles.fieldLabel}
                  >
                    Signed by (optional)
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
                    placeholder="e.g. Love, Mom & Dad"
                  />
                </div>

                <div className={styles.saveRow}>
                  <button
                    type="button"
                    className={styles.saveBtn}
                    onClick={saveBookDetails}
                    disabled={!isDirty || updateBook.isPending}
                  >
                    {updateBook.isPending ? "Saving…" : "Save cover & note"}
                  </button>
                  {justSaved && !isDirty && (
                    <span className={styles.savedStatus} role="status">
                      Saved
                    </span>
                  )}
                  {updateBook.isError &&
                    !(updateBook.error instanceof UnauthorizedError) && (
                      <span className={styles.errorText} role="alert">
                        We couldn&apos;t save your changes. Please try again.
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
                Interior coloring pages
              </h2>
            </div>
            <BookReader key={`${bookId}/${runId}`} slots={slots} />
          </section>
        </>
      )}

      {!isLoading && !isError && slots.length > 0 && (
        <section
          className={styles.actionPanel}
          aria-label="Unlock or download your book"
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
                      ? "Still confirming your payment…"
                      : "Confirming your payment…"}
                  </strong>
                  <p className={styles.confirmCopy}>
                    {pollTimedOut
                      ? "Your payment may take a few extra seconds to appear. Refresh below to check again."
                      : "Hold on a moment while Stripe confirms your order."}
                  </p>
                </div>
              </div>
              {pollTimedOut && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleManualRefreshPayment}
                >
                  Check payment status
                </button>
              )}
            </div>
          ) : canDownloadPdf ? (
            <div className={styles.downloadPanel}>
              <div className={styles.downloadActions}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => download.mutate()}
                  disabled={
                    !canDownload || download.isPending || updateBook.isPending
                  }
                >
                  {download.isPending
                    ? "Preparing your PDF…"
                    : download.isError
                      ? "Retry PDF download"
                      : "Download printable PDF"}
                </button>
                <p className={styles.printTips}>
                  <strong>Print tips:</strong> US Letter (8.5 × 11 in) · Print
                  at actual size or fit to page
                </p>
              </div>
              {download.isError &&
                !(download.error instanceof UnauthorizedError) && (
                  <p className={styles.downloadMessage} role="alert">
                    {download.error.code === "printable_pdf_not_ready"
                      ? "Your book isn’t ready to download. Check that every included page is approved."
                      : download.error.code === "printable_pdf_too_large"
                        ? "This book is too large to download as a PDF."
                        : "We couldn’t download your PDF. Please try again."}
                  </p>
                )}
            </div>
          ) : queuedPhotoCount > 0 ? (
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
                    updateBook.isPending
                  }
                  onClick={() => handleStartCheckout("full_book")}
                >
                  {pendingCheckoutMode === "full_book"
                    ? "Redirecting to checkout…"
                    : `Unlock full ${fullBookPageCount}-page book — ${formatUsd(fullBookPriceCents)}`}
                </button>
                <p className={styles.unlockSubtext}>
                  Generates your remaining {queuedPhotoCount}{" "}
                  {queuedPhotoCount === 1 ? "page" : "pages"} right after
                  checkout, then unlocks the full PDF.
                </p>
              </div>

              <div className={styles.unlockCard}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={
                    !canDownload ||
                    pendingCheckoutMode !== null ||
                    updateBook.isPending
                  }
                  onClick={() => handleStartCheckout("preview_only")}
                >
                  {pendingCheckoutMode === "preview_only"
                    ? "Redirecting to checkout…"
                    : `Just these ${slots.length} pages — ${formatUsd(previewOnlyPriceCents)}`}
                </button>
                <p className={styles.unlockSubtext}>
                  Skip the remaining {queuedPhotoCount}{" "}
                  {queuedPhotoCount === 1 ? "photo" : "photos"} and download
                  your {slots.length}-page PDF now.
                </p>
              </div>
            </div>
          ) : (
            <div className={styles.unlockSingle}>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={
                  !canDownload ||
                  pendingCheckoutMode !== null ||
                  updateBook.isPending
                }
                onClick={() => handleStartCheckout("preview_only")}
              >
                {pendingCheckoutMode === "preview_only"
                  ? "Redirecting to checkout…"
                  : `Unlock & download ${slots.length}-page PDF — ${formatUsd(previewOnlyPriceCents)}`}
              </button>
              <p className={styles.unlockSubtext}>
                One-time payment. Instant printable PDF formatted for US Letter
                (8.5 × 11 in).
              </p>
            </div>
          )}

          {checkoutError && (
            <p className={styles.checkoutError} role="alert">
              {checkoutError}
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
          Back to page review
        </button>
      </div>
    </AppShell>
  );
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

const FONT_PRESET_CLASS = {
  fraunces: styles.fontFraunces,
  fredoka: styles.fontFredoka,
  baloo: styles.fontBaloo,
  playfair: styles.fontPlayfair,
  berkshire: styles.fontBerkshire,
  quicksand: styles.fontQuicksand,
};

function FrontCoverPreview({ title, childName, template, colorMode }) {
  const displayTitle = title.trim() || DEFAULT_COVER_TITLE;
  const trimmedChild = childName.trim();
  const subtitle = trimmedChild
    ? `A coloring book for ${trimmedChild}`
    : "A personalized coloring book";
  const fontClass =
    FONT_PRESET_CLASS[template.fontPreset] ?? styles.fontFraunces;
  const titleLenClass =
    displayTitle.length > 44
      ? styles.coverTitleLong
      : displayTitle.length > 24
        ? styles.coverTitleMedium
        : "";
  const safeStyle = {
    paddingTop: `${template.safeZone.top * 100}%`,
    paddingRight: `${template.safeZone.right * 100}%`,
    paddingBottom: `${template.safeZone.bottom * 100}%`,
    paddingLeft: `${template.safeZone.left * 100}%`,
  };

  return (
    <div className={styles.previewColumn}>
      <span className={styles.previewCaption}>
        Page 1 · Front cover (
        {colorMode === "color" ? "Soft color" : "B&W color-in"})
      </span>
      <div className={`${styles.sheet} ${styles.coverSheet} ${fontClass}`}>
        <img
          src={template.artwork[colorMode]}
          alt={`${template.name} cover frame`}
          className={styles.coverArtBg}
        />
        <div className={styles.coverOverlay} style={safeStyle}>
          <div
            className={`${styles.coverTitle} ${titleLenClass} ${template.hollowTitle ? styles.coverTitleHollow : ""}`}
          >
            {displayTitle}
          </div>
          <div className={styles.coverRule} aria-hidden="true" />
          <div className={styles.coverSubtitle}>{subtitle}</div>
        </div>
        <div className={styles.coverColophon}>pictobook.app</div>
      </div>
    </div>
  );
}

function NotesHeaderOrnament({ templateId }) {
  switch (templateId) {
    case "crayon-doodle":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 22 C30 10 42 28 54 16 C66 4 78 22 90 14 C102 6 114 24 126 16 C138 8 150 26 162 14" />
        </svg>
      );
    case "birthday-party":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 6 Q90 22 174 6" />
          <polygon points="22,10 38,13 28,26" />
          <polygon points="56,14 72,16 63,29" />
          <polygon points="90,15 106,15 98,29" />
          <polygon points="124,14 140,12 133,26" />
          <polygon points="154,10 168,7 162,21" />
        </svg>
      );
    case "christmas":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 17 Q50 8 74 17 M106 17 Q130 8 166 17" />
          <path d="M90 5 L93 13 L102 13 L95 18 L97 26 L90 21 L83 26 L85 18 L78 13 L87 13 Z" />
        </svg>
      );
    case "cozy-winter":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M90 5 V29 M78 17 H102 M82 9 L98 25 M98 9 L82 25" />
          <path d="M20 17 H64 M116 17 H160" />
        </svg>
      );
    case "wildflower-meadow":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M18 19 C40 12 60 22 80 17 M100 17 C120 22 140 12 162 19" />
          <circle cx="90" cy="17" r="4" />
          <circle cx="90" cy="9" r="3" />
          <circle cx="90" cy="25" r="3" />
          <circle cx="82" cy="17" r="3" />
          <circle cx="98" cy="17" r="3" />
        </svg>
      );
    case "starry-adventure":
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path
            d="M16 18 L48 11 L72 20 M108 20 L132 11 L164 18"
            strokeDasharray="3 4"
          />
          <circle cx="48" cy="11" r="2.5" fill="currentColor" />
          <circle cx="132" cy="11" r="2.5" fill="currentColor" />
          <path d="M94 8 A10 10 0 1 0 94 26 A7.5 7.5 0 1 1 94 8 Z" />
        </svg>
      );
    case "classic-storybook":
    default:
      return (
        <svg
          className={styles.notesOrnament}
          viewBox="0 0 180 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M10 17 Q45 5 75 17 M105 17 Q135 5 170 17" />
          <circle cx="90" cy="17" r="4.5" />
          <path d="M90 7v3M90 24v3M80 17h3M97 17h3" />
        </svg>
      );
  }
}

function BookplateCrest({ templateId }) {
  const paths = {
    "classic-storybook":
      "M18 68 C28 62 42 62 50 70 C58 62 72 62 82 68 L82 36 C72 30 58 30 50 38 C42 30 28 30 18 36 Z M50 38 L50 70 M50 14 L53 22 L62 22 L55 27 L57 35 L50 30 L43 35 L45 27 L38 22 L47 22 Z",
    "crayon-doodle":
      "M24 72 L62 34 L74 46 L36 84 L20 88 Z M54 42 L66 54 M32 64 L44 76 M74 20 L77 27 L84 27 L78 31 L80 38 L74 34 L68 38 L70 31 L64 27 L71 27 Z",
    "birthday-party":
      "M24 48 H76 V80 H24 Z M24 58 Q37 66 50 58 Q63 66 76 58 M38 48 V34 M50 48 V32 M62 48 V34",
    christmas:
      "M50 18 L32 44 H41 L26 64 H37 L22 82 H78 L63 64 H74 L59 44 H68 Z M45 82 V90 H55 V82",
    "cozy-winter":
      "M50 16 V84 M16 50 H84 M26 26 L74 74 M74 26 L26 74 M43 24 L50 30 L57 24 M43 76 L50 70 L57 76 M24 43 L30 50 L24 57 M76 43 L70 50 L76 57",
    "wildflower-meadow":
      "M50 40 A10 10 0 1 0 50 60 A10 10 0 1 0 50 40 Z M50 18 C56 24 56 34 50 40 C44 34 44 24 50 18 Z M50 60 C56 66 56 76 50 82 C44 76 44 66 50 60 Z M18 50 C24 44 34 44 40 50 C34 56 24 56 18 50 Z M60 50 C66 44 76 44 82 50 C76 56 66 56 60 50 Z",
    "starry-adventure":
      "M50 32 A18 18 0 1 0 50 68 A18 18 0 1 0 50 32 Z M18 62 C14 54 32 42 56 38 C80 34 88 40 82 48 C76 56 54 64 34 66 C24 67 20 65 18 62 Z",
  };
  return (
    <svg
      className={styles.bookplateCrest}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[templateId] ?? paths["classic-storybook"]} />
    </svg>
  );
}

function BackNotePreview({
  childName,
  dedicationNote,
  dedicationFrom,
  template,
}) {
  const trimmedChild = childName.trim();
  const trimmedNote = dedicationNote.trim();
  const trimmedFrom = dedicationFrom.trim();
  const fontClass =
    FONT_PRESET_CLASS[template.fontPreset] ?? styles.fontFraunces;
  const year = new Date().getFullYear();

  return (
    <div className={styles.previewColumn}>
      <span className={styles.previewCaption}>Last page · Back dedication</span>
      <div className={`${styles.sheet} ${styles.printSheet} ${fontClass}`}>
        <div
          className={`${styles.printFrame} ${template.notesFrameStyle === "dashed" ? styles.printFrameDashed : ""}`}
        >
          <div className={styles.notesBelongs}>
            <NotesHeaderOrnament templateId={template.id} />
            <span className={styles.notesKicker}>
              This coloring book belongs to
            </span>
            {trimmedChild ? (
              <div className={styles.notesBelongsName}>{trimmedChild}</div>
            ) : (
              <div className={styles.notesBelongsBlank} aria-hidden="true" />
            )}
          </div>

          <div className={styles.backBody}>
            <div className={styles.keepsakeRule} aria-hidden="true" />
            {trimmedNote ? (
              <>
                <p className={styles.dedicationText}>{trimmedNote}</p>
                {trimmedFrom && (
                  <p className={styles.dedicationFrom}>— {trimmedFrom}</p>
                )}
              </>
            ) : (
              <>
                <BookplateCrest templateId={template.id} />
                <p className={styles.dedicationFrom}>
                  {trimmedFrom
                    ? `With love from ${trimmedFrom}`
                    : "A Keepsake Coloring Book"}
                </p>
              </>
            )}
            <div className={styles.keepsakeRule} aria-hidden="true" />
          </div>

          <div className={styles.timeCapsule}>
            <div className={styles.capsuleRow}>
              <span className={styles.capsuleField}>
                <span>Colored by</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
            </div>
            <div className={styles.capsuleRow}>
              <span
                className={`${styles.capsuleField} ${styles.capsuleNarrow}`}
              >
                <span>Age</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
              <span className={styles.capsuleField}>
                <span>Date</span>
                <span className={styles.coloredByLine} aria-hidden="true" />
              </span>
            </div>
            <div className={styles.capsuleChecks} aria-hidden="true">
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} /> Crayons
              </span>
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} /> Markers
              </span>
              <span className={styles.capsuleCheckItem}>
                <span className={styles.capsuleBox} /> Colored pencils
              </span>
            </div>
            <div className={styles.colophon}>
              Made with pictobook.app · {year}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TemplatePickerItem({ template, colorMode, selected, onSelect }) {
  return (
    <button
      type="button"
      className={`${styles.coverThumbBtn} ${selected ? styles.coverThumbSelected : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className={styles.coverThumbFrame}>
        <img
          src={template.artwork[colorMode]}
          alt={template.name}
          loading="lazy"
          decoding="async"
          className={styles.coverThumbImg}
        />
      </span>
      <span className={styles.coverThumbLabel}>{template.name}</span>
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
            alt={`Original uploaded photo for page ${referencePage}`}
          />
        </div>
        <div className={`${styles.sheet} ${styles.rightSheet}`}>
          <PageArt
            url={artBeneathLeaf}
            alt={`Coloring artwork for page ${current + (forward ? 2 : 1)}`}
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
          ← Previous page
        </button>
        <span className={styles.pageCount} role="status">
          Page {current + 1} of {slots.length}
        </span>
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={event => move(1, event)}
          aria-disabled={nextDisabled}
        >
          Next page →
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
  return (
    <>
      <PageArt url={url} alt={alt} />
      <span className={styles.referenceLabel}>Original photo · reference</span>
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
