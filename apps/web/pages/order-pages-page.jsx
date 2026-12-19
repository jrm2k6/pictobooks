import React, { useState, useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { WizardShell } from "./wizard-shell.jsx";
import { UnauthorizedError, useApiClient } from "../api-client.js";
import {
  isInaccessibleBookError,
  useBookAccessGuard,
} from "../hooks/use-book-access-guard.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { captureEvent } from "../analytics.js";
import {
  isPhotoOrderLockedError,
  resolveOrderPageRedirect,
} from "./order-pages-redirect.js";
import styles from "./order-pages-page.module.css";

/**
 * Step 3 of 4 — Order the pages.
 * Receives bookId and runId from search params.
 * Loads photo metadata from sessionStorage (set by PhotoSelectionPage).
 * On confirm: calls updatePhotoOrder then startBookRun, navigates to creating.
 */
export function OrderPagesPage() {
  const { t } = useTranslation();
  const { bookId, runId, voucherId } = useSearch({ strict: false });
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

  // Check whether this run has already started (e.g. browser Back button or
  // dropped response after startBookRun succeeded on the server) and redirect
  // away instead of letting the user hit photo_order_locked.
  const { data: existingRun, error: existingRunError } = useQuery({
    queryKey: ["book-run", bookId, runId],
    queryFn: async () => {
      try {
        return await api.getBookRun(bookId, runId);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(bookId && runId),
    retry: false,
  });

  const shouldRedirect = useBookAccessGuard({
    bookId,
    runId,
    requireRunId: true,
    error: existingRunError,
  });

  useEffect(() => {
    const redirect = resolveOrderPageRedirect(existingRun, bookId, runId);
    if (!redirect) return;
    try {
      sessionStorage.removeItem(`pictobook_photos_${runId}`);
    } catch {
      // ignore
    }
    navigate({ ...redirect, replace: true });
  }, [existingRun?.status, existingRun?.parentRunId, bookId, runId, navigate]);

  const {
    mutateAsync: startRun,
    isPending,
    error,
  } = useMutation({
    mutationFn: async () => {
      const photoIds = photos.map(p => p.photoId);
      try {
        await api.updatePhotoOrder(bookId, runId, photoIds);
      } catch (err) {
        if (isPhotoOrderLockedError(err)) {
          return { alreadyStarted: true };
        }
        throw err;
      }
      await api.startBookRun(bookId, runId);
      return { alreadyStarted: false };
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
    let result;
    try {
      result = await startRun();
    } catch (err) {
      if (isInaccessibleBookError(err)) {
        navigate({ to: "/books", replace: true });
      }
      return;
    }
    if (!result?.alreadyStarted) {
      captureEvent("book_run_started", {
        bookId,
        runId,
        photoCount: photos.length,
        previewPageCount,
        hasQueuedRemainder,
      });
    }
    navigate({
      to: "/books/new/creating",
      search: { bookId, runId, ...(voucherId ? { voucherId } : {}) },
      replace: Boolean(result?.alreadyStarted),
    });
  }

  const hasQueuedRemainder = photos.length > previewPageCount;
  const queuedRemainderCount = Math.max(0, photos.length - previewPageCount);
  const ctaLabel = isPending
    ? t("orderPages.starting")
    : hasQueuedRemainder
      ? t("orderPages.generatePreviewCta", { count: previewPageCount })
      : t("orderPages.generateBookCta", {
          count: photos.length || previewPageCount,
        });

  if (shouldRedirect) {
    return null;
  }

  return (
    <WizardShell step={3}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("orderPages.eyebrow")}</span>
        <h1 className={styles.heading}>{t("orderPages.heading")}</h1>
        <p className={styles.lead}>
          {hasQueuedRemainder
            ? t("orderPages.leadWithRemainder", { preview: previewPageCount })
            : t("orderPages.leadNoRemainder")}
        </p>
      </header>

      {photos.length > 0 ? (
        <ol className={styles.list} aria-label={t("orderPages.listAriaLabel")}>
          {photos.map((photo, index) => {
            const isFreePreview = index < previewPageCount;
            const showDivider =
              hasQueuedRemainder && index === previewPageCount;
            const itemName =
              photo.name ?? t("orderPages.pageFallback", { number: index + 1 });
            return (
              <React.Fragment key={photo.photoId}>
                {showDivider && (
                  <li className={styles.sectionDivider} aria-hidden="false">
                    <span className={styles.dividerLabel}>
                      {t("orderPages.dividerLabel", {
                        count: queuedRemainderCount,
                      })}
                    </span>
                  </li>
                )}
                <li
                  className={`${styles.item} ${!isFreePreview ? styles.itemQueued : ""}`}
                >
                  <span
                    className={styles.pageNum}
                    aria-label={t("common.pageNumber", { number: index + 1 })}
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
                    <strong>
                      {photo.name ??
                        t("orderPages.photoFallback", { number: index + 1 })}
                    </strong>
                    <span className={styles.photoMeta}>
                      <small>
                        {t("common.pageNumber", {
                          number: String(index + 1).padStart(2, "0"),
                        })}
                      </small>
                      <span
                        className={
                          isFreePreview
                            ? styles.previewBadge
                            : styles.queuedBadge
                        }
                      >
                        {isFreePreview
                          ? t("orderPages.freePreviewBadge")
                          : t("orderPages.queuedBadge")}
                      </span>
                    </span>
                  </span>
                  <span className={styles.actions}>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      aria-label={t("orderPages.moveUpAriaLabel", {
                        name: itemName,
                      })}
                      disabled={index === 0 || isPending}
                      onClick={() => movePhoto(index, index - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      aria-label={t("orderPages.moveDownAriaLabel", {
                        name: itemName,
                      })}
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
        <p className={styles.noPhotos}>{t("orderPages.noPhotos")}</p>
      )}

      <div className={styles.callout} role="note">
        <span className={styles.calloutIcon} aria-hidden="true">
          i
        </span>
        <span>
          {hasQueuedRemainder ? (
            <>
              {t("orderPages.calloutRemainderStart")}
              <strong>
                {t("orderPages.calloutRemainderPreview", {
                  preview: previewPageCount,
                })}
              </strong>
              {t("orderPages.calloutRemainderMid")}
              <strong>
                {t("orderPages.calloutRemainderCount", {
                  count: queuedRemainderCount,
                })}
              </strong>
              {t("orderPages.calloutRemainderEnd", { total: photos.length })}
            </>
          ) : (
            <>
              {t("orderPages.calloutSingleStart")}
              <strong>
                {t("orderPages.calloutSingleCount", { count: photos.length })}
              </strong>
              {t("orderPages.calloutSingleEnd")}
            </>
          )}
        </span>
      </div>

      {error && (
        <p className={styles.errorMsg} role="alert">
          {error.message ?? t("common.somethingWentWrong")}
        </p>
      )}

      <div className={styles.footer}>
        <span className={styles.footerNote}>{t("orderPages.footerNote")}</span>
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
