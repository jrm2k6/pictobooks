import React, { useState, useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { WizardShell } from "./wizard-shell.jsx";
import { useApiClient } from "../api-client.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { captureEvent } from "../analytics.js";
import styles from "./order-pages-page.module.css";

/**
 * Step 3 of 4 — Order the pages.
 * Receives bookId and runId from search params.
 * Loads photo metadata from sessionStorage (set by PhotoSelectionPage).
 * On confirm: calls updatePhotoOrder then startBookRun, navigates to creating.
 */
export function OrderPagesPage() {
  const { bookId, runId } = useSearch({ strict: false });
  const navigate = useNavigate();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { previewPageCount } = usePipelineConfig();

  // Load photo metadata stored by PhotoSelectionPage
  const [photos, setPhotos] = useState(() => {
    try {
      const raw = sessionStorage.getItem(`pictobook_photos_${runId}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Re-load if runId changes (e.g. if sessionStorage wasn't set yet on first render)
  useEffect(() => {
    if (runId && photos.length === 0) {
      try {
        const raw = sessionStorage.getItem(`pictobook_photos_${runId}`);
        if (raw) setPhotos(JSON.parse(raw));
      } catch {
        // ignore
      }
    }
  }, [runId]);

  const {
    mutateAsync: startRun,
    isPending,
    error,
  } = useMutation({
    mutationFn: async () => {
      const photoIds = photos.map(p => p.photoId);
      await api.updatePhotoOrder(bookId, runId, photoIds);
      await api.startBookRun(bookId, runId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["books"] });
      queryClient.invalidateQueries({ queryKey: ["book-run", bookId, runId] });
      // Clear photo metadata from sessionStorage now that run is started
      try {
        sessionStorage.removeItem(`pictobook_photos_${runId}`);
      } catch {
        // ignore
      }
    },
  });

  function movePhoto(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= photos.length) return;
    setPhotos(prev => {
      const updated = [...prev];
      const [removed] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, removed);
      return updated;
    });
  }

  async function handleMakePages() {
    await startRun();
    captureEvent("book_run_started", {
      bookId,
      runId,
      photoCount: photos.length,
      previewPageCount,
      hasQueuedRemainder,
    });
    navigate({ to: "/books/new/creating", search: { bookId, runId } });
  }

  const hasQueuedRemainder = photos.length > previewPageCount;
  const queuedRemainderCount = Math.max(0, photos.length - previewPageCount);
  const ctaLabel = isPending
    ? "Starting…"
    : hasQueuedRemainder
      ? `Generate ${previewPageCount}-page preview`
      : `Generate ${photos.length || previewPageCount}-page book`;

  return (
    <WizardShell step={3}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>Before we start</span>
        <h1 className={styles.heading}>Put the moments in order.</h1>
        <p className={styles.lead}>
          {hasQueuedRemainder
            ? `Put your ${previewPageCount} favourite photos first — we'll generate those ${previewPageCount} pages free to preview, and save the rest until you unlock.`
            : "Choose the sequence for your book. Use the arrows to move a moment; you can still rearrange pages later."}
        </p>
      </header>

      {photos.length > 0 ? (
        <ol className={styles.list} aria-label="Book page order">
          {photos.map((photo, index) => {
            const isFreePreview = index < previewPageCount;
            const showDivider =
              hasQueuedRemainder && index === previewPageCount;
            return (
              <React.Fragment key={photo.photoId}>
                {showDivider && (
                  <li className={styles.sectionDivider} aria-hidden="false">
                    <span className={styles.dividerLabel}>
                      Generated after unlock ({queuedRemainderCount}{" "}
                      {queuedRemainderCount === 1 ? "photo" : "photos"})
                    </span>
                  </li>
                )}
                <li
                  className={`${styles.item} ${!isFreePreview ? styles.itemQueued : ""}`}
                >
                  <span
                    className={styles.pageNum}
                    aria-label={`Page ${index + 1}`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {photo.preview ? (
                    <img src={photo.preview} alt="" className={styles.thumb} />
                  ) : (
                    <div
                      className={styles.thumbPlaceholder}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.photoName}>
                    <strong>{photo.name ?? `Photo ${index + 1}`}</strong>
                    <span className={styles.photoMeta}>
                      <small>Page {String(index + 1).padStart(2, "0")}</small>
                      <span
                        className={
                          isFreePreview
                            ? styles.previewBadge
                            : styles.queuedBadge
                        }
                      >
                        {isFreePreview
                          ? "Free preview"
                          : "Generated after unlock"}
                      </span>
                    </span>
                  </span>
                  <span className={styles.actions}>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      aria-label={`Move ${photo.name ?? `page ${index + 1}`} up`}
                      disabled={index === 0 || isPending}
                      onClick={() => movePhoto(index, index - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      aria-label={`Move ${photo.name ?? `page ${index + 1}`} down`}
                      disabled={index === photos.length - 1 || isPending}
                      onClick={() => movePhoto(index, index + 1)}
                    >
                      ↓
                    </button>
                  </span>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      ) : (
        <p className={styles.noPhotos}>
          Photo order could not be loaded. Try going back and re-selecting your
          photos.
        </p>
      )}

      <div className={styles.callout} role="note">
        <span className={styles.calloutIcon} aria-hidden="true">
          i
        </span>
        <span>
          {hasQueuedRemainder ? (
            <>
              We&apos;ll generate your first{" "}
              <strong>{previewPageCount} pages free to preview</strong> right
              now. Your remaining{" "}
              <strong>
                {queuedRemainderCount}{" "}
                {queuedRemainderCount === 1 ? "photo" : "photos"}
              </strong>{" "}
              stay saved and generate automatically once you unlock the full{" "}
              {photos.length}-page book.
            </>
          ) : (
            <>
              Your book will have{" "}
              <strong>
                {photos.length} {photos.length === 1 ? "page" : "pages"} plus a
                personalised cover.
              </strong>{" "}
              You can review each one before unlocking your PDF.
            </>
          )}
        </span>
      </div>

      {error && (
        <p className={styles.errorMsg} role="alert">
          {error.message ?? "Something went wrong. Please try again."}
        </p>
      )}

      <div className={styles.footer}>
        <span className={styles.footerNote}>
          Generation usually takes a few minutes. We&apos;ll let you know when
          it&apos;s ready.
        </span>
        <button
          type="button"
          className={styles.ctaBtn}
          disabled={photos.length === 0 || isPending}
          onClick={handleMakePages}
        >
          {ctaLabel}
        </button>
      </div>
    </WizardShell>
  );
}
