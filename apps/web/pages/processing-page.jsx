import React, { useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { WizardShell } from "./wizard-shell.jsx";
import { useBookRun } from "../hooks/use-book-run.js";
import { useBookAccessGuard } from "../hooks/use-book-access-guard.js";
import { computeRunProgress } from "./processing-progress.js";
import styles from "./processing-page.module.css";

const TERMINAL_COMPLETE = new Set(["completed", "partially_completed"]);
const TERMINAL_FAILED = new Set(["failed", "cancelled"]);

const TONE_CLASS = {
  queued: styles.toneQueued,
  active: styles.toneActive,
  done: styles.toneDone,
  attention: styles.toneAttention,
};

/**
 * Step 4 of 4 — Processing.
 * Polls useBookRun every 2 s while the run is active.
 * Redirects to /books/new/pages (with bookId/runId) on completion; shows
 * error state on failure.
 */
export function ProcessingPage() {
  const { t } = useTranslation();
  const { bookId, runId, voucherId } = useSearch({ strict: false });
  const navigate = useNavigate();

  const { data: run, isError, error } = useBookRun(bookId, runId);
  const shouldRedirect = useBookAccessGuard({
    bookId,
    runId,
    requireRunId: true,
    error,
  });

  // Redirect when the run reaches a terminal state.
  // For remainder (page_addition) runs, return to the primary run's review view
  // so already-approved preview pages (1..5) and newly generated pages (6..N)
  // appear together.
  useEffect(() => {
    if (!run) return;
    if (TERMINAL_COMPLETE.has(run.status)) {
      const reviewRunId = run.parentRunId ?? runId;
      navigate({
        to: "/books/new/pages",
        search: {
          bookId,
          runId: reviewRunId,
          ...(voucherId ? { voucherId } : {}),
        },
      });
    }
  }, [run?.status, run?.parentRunId, bookId, runId, voucherId, navigate]);

  const {
    totalPages,
    completedCount,
    attentionCount,
    weightedProgress,
    summaryText,
    pages,
  } = computeRunProgress(run, t);
  const progressPercent = Math.round(weightedProgress * 100);
  const isFailed = run ? TERMINAL_FAILED.has(run.status) : false;

  const isRemainderRun =
    run?.runKind === "page_addition" ||
    (run?.order?.status === "paid" &&
      run?.order?.mode === "full_book" &&
      Boolean(run?.order?.remainderRunId) &&
      run?.order?.remainderRunId === runId);
  const queuedPhotoCount = run?.queuedPhotoCount ?? 0;
  const isPreviewWithQueued = !isRemainderRun && queuedPhotoCount > 0;

  const headingCopy = isRemainderRun
    ? t("processing.headingRemainder")
    : isPreviewWithQueued
      ? t("processing.headingPreview")
      : t("processing.headingDefault");

  const leadCopy = isRemainderRun
    ? t("processing.leadRemainder")
    : isPreviewWithQueued
      ? t("processing.leadPreview", { count: queuedPhotoCount })
      : t("processing.leadDefault");

  const footerCopy =
    attentionCount > 0
      ? t("processing.footerAttention")
      : t("processing.footerDefault");

  if (shouldRedirect) {
    return null;
  }

  return (
    <WizardShell step={4}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>
          {isRemainderRun
            ? t("processing.eyebrowRemainder")
            : isPreviewWithQueued
              ? t("processing.eyebrowPreview")
              : t("processing.eyebrowDefault")}
        </span>
        <h1 className={styles.heading}>{headingCopy}</h1>
        <p className={styles.lead}>{leadCopy}</p>
      </header>

      {isFailed || isError ? (
        <div className={styles.errorState} role="alert">
          <div className={styles.errorIcon} aria-hidden="true">
            !
          </div>
          <div>
            <strong className={styles.errorTitle}>
              {t("processing.errorTitle")}
            </strong>
            <p className={styles.errorDetail}>
              {error?.message ?? t("processing.errorFallback")}
            </p>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => navigate({ to: "/books" })}
          >
            {t("processing.backToBooks")}
          </button>
        </div>
      ) : (
        <>
          <div
            className={styles.progressSummary}
            role="group"
            aria-label={t("processing.progressGroupAriaLabel", {
              completed: completedCount,
              total: totalPages || "?",
            })}
          >
            <div className={styles.progressCount}>
              {completedCount}
              <span className={styles.progressTotal}>
                {" "}
                / {totalPages || "…"}
              </span>
            </div>
            <div className={styles.progressInfo}>
              <strong>{t("processing.pagesFinished")}</strong>
              <small aria-live="polite">{summaryText}</small>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-label={t("processing.progressBarAriaLabel")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={totalPages ? progressPercent : undefined}
                aria-valuetext={summaryText}
              >
                <div
                  className={styles.progressFill}
                  style={{ transform: `scaleX(${weightedProgress})` }}
                />
              </div>
            </div>
            <span className={styles.statusPill}>
              <span className={styles.statusDot} aria-hidden="true" />
              {t("processing.inProgress")}
            </span>
          </div>

          {pages.length > 0 && (
            <ul
              className={styles.pageGrid}
              aria-label={t("processing.perPageAriaLabel")}
            >
              {pages.map(page => (
                <li
                  key={page.pageId}
                  className={`${styles.pageChip} ${TONE_CLASS[page.tone] ?? styles.toneQueued}`}
                >
                  <span className={styles.pageChipNumber}>
                    {t("common.pageNumber", { number: page.pageNumber })}
                  </span>
                  <span className={styles.pageChipStage}>
                    <span className={styles.pageChipDot} aria-hidden="true" />
                    <span className={styles.pageChipLabel}>{page.label}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className={styles.callout} role="status">
            <span className={styles.calloutIcon} aria-hidden="true">
              i
            </span>
            <span>
              <strong>{t("processing.calloutTitle")}</strong>
              {t("processing.calloutBody")}
            </span>
          </div>

          <div className={styles.footer}>
            <span className={styles.footerNote}>{footerCopy}</span>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => navigate({ to: "/books" })}
            >
              {t("processing.goToBooks")}
            </button>
          </div>
        </>
      )}
    </WizardShell>
  );
}
