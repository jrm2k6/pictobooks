import React, { useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { WizardShell } from "./wizard-shell.jsx";
import { useBookRun } from "../hooks/use-book-run.js";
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
  const { bookId, runId } = useSearch({ strict: false });
  const navigate = useNavigate();

  const { data: run, isError, error } = useBookRun(bookId, runId);

  // Redirect when the run reaches a terminal state
  useEffect(() => {
    if (!run) return;
    if (TERMINAL_COMPLETE.has(run.status)) {
      navigate({ to: "/books/new/pages", search: { bookId, runId } });
    }
  }, [run?.status]);

  const {
    totalPages,
    completedCount,
    attentionCount,
    weightedProgress,
    summaryText,
    pages,
  } = computeRunProgress(run);
  const progressPercent = Math.round(weightedProgress * 100);
  const isFailed = run ? TERMINAL_FAILED.has(run.status) : false;

  const footerCopy =
    attentionCount > 0
      ? "We’ll take you to review as soon as all pages finish — you can swap any flagged photos there."
      : "We’ll take you to review as soon as all pages finish.";

  return (
    <WizardShell step={4}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>Creating your book</span>
        <h1 className={styles.heading}>Your pages are taking shape.</h1>
        <p className={styles.lead}>
          We're turning each photo into a page. You can leave this screen and
          come back at any time.
        </p>
      </header>

      {isFailed || isError ? (
        <div className={styles.errorState} role="alert">
          <div className={styles.errorIcon} aria-hidden="true">
            !
          </div>
          <div>
            <strong className={styles.errorTitle}>Something went wrong</strong>
            <p className={styles.errorDetail}>
              {error?.message ??
                "The book run failed. Please try creating a new book."}
            </p>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => navigate({ to: "/books" })}
          >
            Back to my books
          </button>
        </div>
      ) : (
        <>
          <div
            className={styles.progressSummary}
            role="group"
            aria-label={`${completedCount} of ${totalPages || "?"} pages finished`}
          >
            <div className={styles.progressCount}>
              {completedCount}
              <span className={styles.progressTotal}>
                {" "}
                / {totalPages || "…"}
              </span>
            </div>
            <div className={styles.progressInfo}>
              <strong>Pages finished</strong>
              <small aria-live="polite">{summaryText}</small>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-label="Book creation progress"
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
              In progress
            </span>
          </div>

          {pages.length > 0 && (
            <ul className={styles.pageGrid} aria-label="Per-page progress">
              {pages.map(page => (
                <li
                  key={page.pageId}
                  className={`${styles.pageChip} ${TONE_CLASS[page.tone] ?? styles.toneQueued}`}
                >
                  <span className={styles.pageChipNumber}>
                    Page {page.pageNumber}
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
              <strong>No need to keep this tab open.</strong> The remaining
              pages can finish while you do something else.
            </span>
          </div>

          <div className={styles.footer}>
            <span className={styles.footerNote}>{footerCopy}</span>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => navigate({ to: "/books" })}
            >
              Go to my books
            </button>
          </div>
        </>
      )}
    </WizardShell>
  );
}
