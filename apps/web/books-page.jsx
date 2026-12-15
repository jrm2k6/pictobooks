import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppShell } from "./app-shell.jsx";
import { useApiClient, UnauthorizedError } from "./api-client.js";
import { useBooks } from "./hooks/use-books.js";
import { useMyGiftVouchers } from "./hooks/use-gift-vouchers.js";
import { usePipelineConfig } from "./hooks/use-pipeline-config.js";
import { hasSavedOrderPhotos, resolveBookDestination } from "./book-resume.js";
import {
  formatApiError,
  formatBookLimitNote,
  hasReachedBookLimit,
} from "./alpha-limits.js";
import { BASE_PRICE_CENTS, formatBookPrice } from "./pricing.js";
import { getActiveLocale } from "./i18n/index.js";
import { captureEvent } from "./analytics.js";
import { pdfFilenameForPaperSize, resolvePaperSize } from "./paper-size.js";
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
function EmptyState({ basePriceCents = BASE_PRICE_CENTS }) {
  const { t } = useTranslation();
  const locale = getActiveLocale();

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
        <span className={styles.emptyEyebrow}>{t("books.empty.eyebrow")}</span>
        <h1 className={styles.emptyHeading}>{t("books.empty.heading")}</h1>
        <p className={styles.emptyBody}>
          {t("books.empty.body", {
            price: formatBookPrice(basePriceCents, locale),
          })}
        </p>
        <ul className={styles.checkList}>
          <li>{t("books.empty.check1")}</li>
          <li>{t("books.empty.check2")}</li>
          <li>{t("books.empty.check3")}</li>
        </ul>
        <Link to="/books/new" className={styles.ctaBtn}>
          {t("books.empty.cta")}
        </Link>
      </div>
    </div>
  );
}

/* ── Book card ────────────────────────────────────────────────────────── */
function formatRunProgress(latestRun, t) {
  if (!latestRun) return null;
  const total = latestRun.includedPageCount ?? latestRun.totalPageCount;
  if (total == null) return null;

  if (latestRun.status === "created") {
    if (total === 0) return null;
    return t("books.card.photosSelected", { count: total });
  }

  if (
    latestRun.status === "completed" ||
    latestRun.status === "partially_completed"
  ) {
    const approved = latestRun.humanApprovedPageCount ?? 0;
    if (latestRun.reviewComplete || approved > 0) {
      return t("books.card.pagesApproved", { approved, count: total });
    }
    return t("books.card.pagesReadyToReview", {
      ready: latestRun.readyPageCount ?? 0,
      count: total,
    });
  }

  return t("books.card.pagesReady", {
    ready: latestRun.readyPageCount ?? 0,
    count: total,
  });
}

function BookCard({ book }) {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const api = useApiClient();
  const navigate = useNavigate();
  const [selectedPaperSize, setSelectedPaperSize] = useState(null);
  const paperSize = resolvePaperSize(selectedPaperSize, locale);
  const dest = resolveBookDestination(book, {
    hasSavedOrder: hasSavedOrderPhotos(book.latestRun?.runId),
    t,
  });
  const isProcessing =
    dest.isProcessing === true || book.latestRun?.status === "running";
  const isReadyToDownload = dest.canDownloadPdf === true;
  const isPreviewReady = dest.to === "/books/new/preview" && !isReadyToDownload;
  const progressCopy = formatRunProgress(book.latestRun, t);

  const downloadPdf = useMutation({
    mutationFn: async () => {
      const targetRunId = dest.search.runId;
      if (!targetRunId) return;
      const blob = await api.downloadPrintablePdf(book.bookId, targetRunId, {
        paperSize,
      });
      captureEvent("pdf_downloaded", {
        bookId: book.bookId,
        runId: targetRunId,
        paperSize,
        source: "bookshelf",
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
      book.childAge
        ? t("books.card.createdForWithAge", {
            name: book.childName,
            age: book.childAge,
          })
        : t("books.card.createdFor", { name: book.childName })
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
            (book.childName
              ? t("books.card.childBookTitle", { name: book.childName })
              : t("books.card.untitledBook"))}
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
              {t("books.card.downloadError")}
            </p>
          )}
      </div>

      <div className={styles.bookCardActions}>
        {isReadyToDownload && (
          <div className={styles.downloadGroup}>
            <div
              className={styles.paperSizeToggle}
              role="group"
              aria-label={t("books.card.paperSizeAria")}
            >
              <button
                type="button"
                className={`${styles.paperSizeBtn} ${paperSize === "letter" ? styles.paperSizeBtnActive : ""}`}
                aria-pressed={paperSize === "letter"}
                disabled={downloadPdf.isPending}
                onClick={() => setSelectedPaperSize("letter")}
              >
                {t("books.card.paperSizeLetter")}
              </button>
              <button
                type="button"
                className={`${styles.paperSizeBtn} ${paperSize === "a4" ? styles.paperSizeBtnActive : ""}`}
                aria-pressed={paperSize === "a4"}
                disabled={downloadPdf.isPending}
                onClick={() => setSelectedPaperSize("a4")}
              >
                {t("books.card.paperSizeA4")}
              </button>
            </div>
            <button
              type="button"
              className={styles.downloadBtn}
              disabled={downloadPdf.isPending}
              onClick={() => downloadPdf.mutate()}
            >
              {downloadPdf.isPending
                ? t("books.card.preparingPdf")
                : t("books.card.downloadPdf")}
            </button>
          </div>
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
  const { t } = useTranslation();

  return (
    <>
      <header className={styles.listHeader}>
        <div>
          <h1 className={styles.listHeading}>{t("books.heading")}</h1>
          <p className={styles.listSub}>{t("books.sub")}</p>
        </div>
        {bookLimitReached ? (
          <span className={styles.limitNote}>
            {formatBookLimitNote(maxBooksPerUser, t)}
          </span>
        ) : (
          <Link to="/books/new" className={styles.ctaBtn}>
            {t("books.createCta")}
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
        <span>{t("books.infoCallout")}</span>
      </div>
    </>
  );
}

/* ── Claimed gift voucher banner ──────────────────────────────────────── */
function ClaimedGiftBanners({ vouchers }) {
  const { t } = useTranslation();
  if (!vouchers?.length) return null;

  return (
    <section
      className={styles.giftBanners}
      aria-label={t("books.giftBanner.sectionAria")}
    >
      {vouchers.map(voucher => (
        <div
          key={voucher.voucherId}
          className={styles.giftBanner}
          role="status"
        >
          <div className={styles.giftBannerCopy}>
            <span className={styles.giftBannerEyebrow}>
              {t("books.giftBanner.eyebrow")}
            </span>
            <p className={styles.giftBannerTitle}>
              {voucher.buyerName
                ? t("books.giftBanner.readyWithBuyer", {
                    count: voucher.pageCount,
                    buyer: voucher.buyerName,
                  })
                : t("books.giftBanner.ready", { count: voucher.pageCount })}
            </p>
            {voucher.giftMessage && (
              <p className={styles.giftBannerNote}>“{voucher.giftMessage}”</p>
            )}
          </div>
          <Link
            to="/books/new/details"
            search={{ voucherId: voucher.voucherId }}
            className={styles.ctaBtn}
          >
            {t("books.giftBanner.startCta")}
          </Link>
        </div>
      ))}
    </section>
  );
}

/* ── BooksPage ────────────────────────────────────────────────────────── */
export function BooksPage() {
  const { t } = useTranslation();
  const { data: books, isLoading, isError, error } = useBooks();
  const { data: myVouchers } = useMyGiftVouchers();
  const { maxBooksPerUser, basePriceCents } = usePipelineConfig();
  const claimedVouchers = (myVouchers ?? []).filter(
    v => v.status === "claimed"
  );
  const bookLimitReached = hasReachedBookLimit(books, maxBooksPerUser);
  const isAlphaGated = error?.code === "alpha_access_required";

  return (
    <AppShell>
      {!isLoading && !isError && (
        <ClaimedGiftBanners vouchers={claimedVouchers} />
      )}

      {isLoading && <BooksSkeleton />}

      {isError && isAlphaGated && (
        <div className={styles.alphaNotice} role="status">
          <span className={styles.emptyEyebrow}>{t("books.alphaEyebrow")}</span>
          <h1 className={styles.alphaHeading}>{t("books.alphaHeading")}</h1>
          <p className={styles.alphaBody}>{formatApiError(error, { t })}</p>
          <p className={styles.giftCodePrompt}>
            {t("books.haveGiftCode")}{" "}
            <Link to="/redeem" className={styles.giftCodeLink}>
              {t("books.redeemGiftLink")}
            </Link>
          </p>
        </div>
      )}

      {isError && !isAlphaGated && (
        <div className={styles.errorState} role="alert">
          <p className={styles.errorMsg}>
            {formatApiError(error, {
              fallback: t("books.loadError"),
              t,
            })}
          </p>
        </div>
      )}

      {!isLoading && !isError && books?.length === 0 && (
        <EmptyState basePriceCents={basePriceCents} />
      )}

      {!isLoading && !isError && books?.length > 0 && (
        <BookList
          books={books}
          bookLimitReached={bookLimitReached}
          maxBooksPerUser={maxBooksPerUser}
        />
      )}

      {!isLoading && !isError && (
        <p className={styles.giftCodePrompt}>
          {t("books.haveGiftCode")}{" "}
          <Link to="/redeem" className={styles.giftCodeLink}>
            {t("books.redeemGiftLink")}
          </Link>
        </p>
      )}
    </AppShell>
  );
}
