import React from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "./app-shell.jsx";
import { useApiClient, UnauthorizedError } from "./api-client.js";
import { useBooks } from "./hooks/use-books.js";
import { usePipelineConfig } from "./hooks/use-pipeline-config.js";
import { hasSavedOrderPhotos, resolveBookDestination } from "./book-resume.js";
import {
  formatApiError,
  formatBookLimitNote,
  hasReachedBookLimit,
} from "./alpha-limits.js";
import { captureEvent } from "./analytics.js";
import styles from "./books-page.module.css";

/* ── Loading skeleton ─────────────────────────────────────────────────── */
function BooksSkeleton() {
  return (
    <div className={styles.skeletonGrid}>
      {[0, 1, 2].map(i => (
        <div key={i} className={styles.skeletonCard}>
          <div className={styles.skeletonThumb} />
          <div className={styles.skeletonLines}>
            <div className={styles.skeletonLine} style={{ width: "70%" }} />
            <div className={styles.skeletonLine} style={{ width: "45%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Empty state ──────────────────────────────────────────────────────── */
function EmptyState() {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyArt}>
        <div className={styles.emptyBlob} aria-hidden="true" />
        <div className={styles.emptyIcon} aria-hidden="true">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <rect
              x="6"
              y="8"
              width="28"
              height="24"
              rx="3"
              fill="oklch(from var(--color-coral) l c h / 0.12)"
              stroke="var(--color-coral)"
              strokeWidth="1.5"
            />
            <path
              d="M12 16h16M12 21h16M12 26h10"
              stroke="var(--color-coral)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div className={styles.emptyCopy}>
        <span className={styles.emptyEyebrow}>
          A book made from your moments
        </span>
        <h1 className={styles.emptyHeading}>
          Your family stories belong on the page.
        </h1>
        <p className={styles.emptyBody}>
          Choose 5–30 photos. We&apos;ll generate your first 5 pages free to
          preview — then unlock your printable coloring book from $4.99.
        </p>
        <ul className={styles.checkList}>
          <li>A page inspired by every photo</li>
          <li>Made for ages 3–12</li>
          <li>Preview before you order</li>
        </ul>
        <Link to="/books/new" className={styles.ctaBtn}>
          Start a book →
        </Link>
      </div>
    </div>
  );
}

/* ── Book card ────────────────────────────────────────────────────────── */
function formatRunProgress(latestRun) {
  if (!latestRun) return null;
  const total = latestRun.includedPageCount ?? latestRun.totalPageCount;
  if (total == null) return null;

  const pageWord = total === 1 ? "page" : "pages";

  if (latestRun.status === "created") {
    if (total === 0) return null;
    const photoWord = total === 1 ? "photo" : "photos";
    return `${total} ${photoWord} selected`;
  }

  if (
    latestRun.status === "completed" ||
    latestRun.status === "partially_completed"
  ) {
    const approved = latestRun.humanApprovedPageCount ?? 0;
    if (latestRun.reviewComplete || approved > 0) {
      return `${approved} of ${total} ${pageWord} approved`;
    }
    return `${latestRun.readyPageCount ?? 0} of ${total} ${pageWord} ready to review`;
  }

  return `${latestRun.readyPageCount ?? 0} of ${total} ${pageWord} ready`;
}

function BookCard({ book }) {
  const api = useApiClient();
  const navigate = useNavigate();
  const dest = resolveBookDestination(book, {
    hasSavedOrder: hasSavedOrderPhotos(book.latestRun?.runId),
  });
  const isProcessing =
    dest.isProcessing === true || book.latestRun?.status === "running";
  const isReadyToDownload = dest.canDownloadPdf === true;
  const isPreviewReady = dest.statusLabel === "Preview ready";
  const progressCopy = formatRunProgress(book.latestRun);

  const downloadPdf = useMutation({
    mutationFn: async () => {
      const targetRunId = dest.search.runId;
      if (!targetRunId) return;
      const blob = await api.downloadPrintablePdf(book.bookId, targetRunId);
      captureEvent("pdf_downloaded", {
        bookId: book.bookId,
        runId: targetRunId,
        source: "bookshelf",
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

  const statusVariantClass = isProcessing
    ? styles.statusActive
    : isReadyToDownload
      ? styles.statusReady
      : isPreviewReady
        ? styles.statusPreview
        : styles.statusNeutral;

  const detailItems = [];
  if (book.childName) {
    detailItems.push(
      `Created for ${book.childName}${book.childAge ? ` · Age ${book.childAge}` : ""}`
    );
  }
  if (progressCopy) {
    detailItems.push(progressCopy);
  }

  return (
    <article className={styles.bookCard}>
      <div className={styles.bookCardThumb} aria-hidden="true">
        <div className={styles.bookCardThumbInner} />
        {/* Cover placeholder — replace with real artifact URL when available */}
        <svg
          className={styles.bookIcon}
          width="28"
          height="28"
          viewBox="0 0 28 28"
          fill="none"
        >
          <rect
            x="4"
            y="4"
            width="20"
            height="20"
            rx="2"
            fill="oklch(from var(--color-coral) l c h / 0.15)"
            stroke="var(--color-coral)"
            strokeWidth="1.5"
          />
          <path
            d="M8 10h12M8 14h12M8 18h8"
            stroke="var(--color-coral)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className={styles.bookCardBody}>
        <h2 className={styles.bookCardTitle}>
          {book.title ??
            (book.childName ? `${book.childName}'s book` : "Untitled book")}
        </h2>
        <div className={styles.bookCardMetaRow}>
          <span className={`${styles.statusInline} ${statusVariantClass}`}>
            <span
              className={`${styles.statusDot} ${isProcessing ? styles.statusDotPulse : ""}`}
              aria-hidden="true"
            />
            {dest.statusLabel}
          </span>
          {detailItems.map(item => (
            <React.Fragment key={item}>
              <span className={styles.metaSep} aria-hidden="true">
                ·
              </span>
              <span className={styles.bookCardSub}>{item}</span>
            </React.Fragment>
          ))}
        </div>
        {downloadPdf.isError &&
          !(downloadPdf.error instanceof UnauthorizedError) && (
            <p className={styles.downloadError} role="alert">
              Couldn&apos;t download PDF. Try again or open the book.
            </p>
          )}
      </div>

      <div className={styles.bookCardActions}>
        {isReadyToDownload && (
          <button
            type="button"
            className={styles.downloadBtn}
            disabled={downloadPdf.isPending}
            onClick={() => downloadPdf.mutate()}
          >
            {downloadPdf.isPending ? "Preparing…" : "Download PDF"}
          </button>
        )}
        <Link to={dest.to} search={dest.search} className={styles.openBtn}>
          {dest.actionLabel}
        </Link>
      </div>
    </article>
  );
}

/* ── Books list ───────────────────────────────────────────────────────── */
function BookList({ books, bookLimitReached, maxBooksPerUser }) {
  return (
    <>
      <header className={styles.listHeader}>
        <div>
          <h1 className={styles.listHeading}>Your bookshelf</h1>
          <p className={styles.listSub}>
            Pick up where you left off, or turn new photos into a book.
          </p>
        </div>
        {bookLimitReached ? (
          <span className={styles.limitNote}>
            {formatBookLimitNote(maxBooksPerUser)}
          </span>
        ) : (
          <Link to="/books/new" className={styles.ctaBtn}>
            Create a book →
          </Link>
        )}
      </header>

      <div className={styles.bookGrid}>
        {books.map(book => (
          <BookCard key={book.bookId} book={book} />
        ))}
      </div>

      <div className={styles.infoCallout}>
        <span className={styles.infoIcon} aria-hidden="true">
          i
        </span>
        <span>
          Photos stay private to your books. You choose which pages to keep
          before ordering.
        </span>
      </div>
    </>
  );
}

/* ── BooksPage ────────────────────────────────────────────────────────── */
export function BooksPage() {
  const { data: books, isLoading, isError, error } = useBooks();
  const { maxBooksPerUser } = usePipelineConfig();
  const bookLimitReached = hasReachedBookLimit(books, maxBooksPerUser);
  const isAlphaGated = error?.code === "alpha_access_required";

  return (
    <AppShell>
      {isLoading && <BooksSkeleton />}

      {isError && isAlphaGated && (
        <div className={styles.alphaNotice} role="status">
          <span className={styles.emptyEyebrow}>Invite-only alpha</span>
          <h1 className={styles.alphaHeading}>
            Pictobook is currently invite-only.
          </h1>
          <p className={styles.alphaBody}>{formatApiError(error)}</p>
        </div>
      )}

      {isError && !isAlphaGated && (
        <div className={styles.errorState} role="alert">
          <p className={styles.errorMsg}>
            {formatApiError(error, {
              fallback: "Could not load your books. Please try refreshing.",
            })}
          </p>
        </div>
      )}

      {!isLoading && !isError && books?.length === 0 && <EmptyState />}

      {!isLoading && !isError && books?.length > 0 && (
        <BookList
          books={books}
          bookLimitReached={bookLimitReached}
          maxBooksPerUser={maxBooksPerUser}
        />
      )}
    </AppShell>
  );
}
