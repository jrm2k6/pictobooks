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
  BOOK_TEXT_LIMITS,
  DEFAULT_COVER_TITLE,
  buildBookUpdatePayload,
  hasBookFormChanges,
  initialBookForm,
  resolveCoverSlot,
} from "./book-cover-note.js";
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

  const coverSlot = resolveCoverSlot(slots, form.coverPageId);
  const activeCoverPageId = coverSlot?.originalPageId ?? null;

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
                Pick your cover illustration and add an optional note for the
                back page. Any edits are saved automatically when you download
                your PDF.
              </p>
            </div>

            <div className={styles.keepsakePreviews}>
              <FrontCoverPreview
                title={form.title}
                childName={form.childName}
                coverSlot={coverSlot}
              />
              <BackNotePreview
                dedicationNote={form.dedicationNote}
                dedicationFrom={form.dedicationFrom}
              />
            </div>

            <div className={styles.editorCard}>
              <div className={styles.pickerBlock}>
                <span className={styles.fieldLabel}>Cover illustration</span>
                <div
                  className={styles.coverPicker}
                  role="group"
                  aria-label="Choose cover illustration"
                >
                  {slots.map((slot, index) => (
                    <CoverPickerItem
                      key={slot.originalPageId}
                      slot={slot}
                      pageNumber={index + 1}
                      selected={activeCoverPageId === slot.originalPageId}
                      onSelect={() =>
                        updateField({ coverPageId: slot.originalPageId })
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

function FrontCoverPreview({ title, childName, coverSlot }) {
  const artworkUrl = useArtifactAccess(
    displayCandidate(coverSlot?.currentPage)?.artifactId ?? null
  ).url;
  const displayTitle = title.trim() || DEFAULT_COVER_TITLE;
  const trimmedChild = childName.trim();

  return (
    <div className={styles.previewColumn}>
      <span className={styles.previewCaption}>Page 1 · Front cover</span>
      <div className={`${styles.sheet} ${styles.printSheet}`}>
        <div className={styles.printFrame}>
          <div className={styles.coverHeader}>
            <div className={styles.coverTitle}>{displayTitle}</div>
            {trimmedChild && (
              <div className={styles.coverSubtitle}>
                A coloring book for {trimmedChild}
              </div>
            )}
          </div>
          <div className={styles.coverArtworkBox}>
            <PageArt
              url={artworkUrl}
              alt={`Cover illustration for ${displayTitle}`}
            />
          </div>
          <div className={styles.colophon}>Made with Pictobook</div>
        </div>
      </div>
    </div>
  );
}

function BackNotePreview({ dedicationNote, dedicationFrom }) {
  const trimmedNote = dedicationNote.trim();
  const trimmedFrom = dedicationFrom.trim();

  return (
    <div className={styles.previewColumn}>
      <span className={styles.previewCaption}>Last page · Back dedication</span>
      <div className={`${styles.sheet} ${styles.printSheet}`}>
        <div className={styles.printFrame}>
          <div className={styles.backBody}>
            <div className={styles.keepsakeRule} aria-hidden="true" />
            {trimmedNote ? (
              <p className={styles.dedicationText}>{trimmedNote}</p>
            ) : (
              <p className={styles.dedicationPlaceholder}>
                A Keepsake Coloring Book
              </p>
            )}
            {trimmedFrom && (
              <p className={styles.dedicationFrom}>
                {trimmedNote ? `— ${trimmedFrom}` : `From ${trimmedFrom}`}
              </p>
            )}
            <div className={styles.keepsakeRule} aria-hidden="true" />
          </div>

          <div className={styles.coloredByRow}>
            <span>Colored by</span>
            <span className={styles.coloredByLine} aria-hidden="true" />
          </div>

          <div className={styles.colophon}>Made with Pictobook</div>
        </div>
      </div>
    </div>
  );
}

function CoverPickerItem({ slot, pageNumber, selected, onSelect }) {
  const candidate = displayCandidate(slot?.currentPage);
  const artworkUrl = useArtifactAccess(
    candidate?.thumbnailArtifactId ?? candidate?.artifactId ?? null
  ).url;

  return (
    <button
      type="button"
      className={`${styles.coverThumbBtn} ${selected ? styles.coverThumbSelected : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className={styles.coverThumbFrame}>
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt={`Use page ${pageNumber} as cover`}
            loading="lazy"
            decoding="async"
            className={styles.coverThumbImg}
          />
        ) : (
          <span className={styles.pagePlaceholder} aria-hidden="true" />
        )}
      </span>
      <span className={styles.coverThumbLabel}>Page {pageNumber}</span>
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
