import React, { useState, useCallback } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { WizardShell } from "./wizard-shell.jsx";
import { useCreateBookRun } from "../hooks/use-create-book-run.js";
import {
  isInaccessibleBookError,
  useOwnedBookGuard,
} from "../hooks/use-book-access-guard.js";
import { useMyGiftVouchers } from "../hooks/use-gift-vouchers.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import { useApiClient } from "../api-client.js";
import { formatApiError } from "../alpha-limits.js";
import { calculateBookPriceCents, formatBookPrice } from "../pricing.js";
import { getActiveLocale } from "../i18n/index.js";
import { sha256Hex } from "../sha256.js";
import { normalizeStylePackVersion } from "../style-packs.js";
import { captureEvent } from "../analytics.js";
import styles from "./photo-selection-page.module.css";

const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 26_214_400; // 25 MB per photo

/**
 * Step 2 of 4 — Photo selection.
 * Receives bookId from search params.
 * On continue: computes SHA-256 per file, calls createBookRun, uploads
 * each file to its returned uploadUrl, then navigates to /books/new/order.
 */
export function PhotoSelectionPage() {
  const { t } = useTranslation();
  const locale = getActiveLocale();
  const {
    bookId,
    stylePackVersion: rawStylePackVersion,
    voucherId,
  } = useSearch({
    strict: false,
  });
  const stylePackVersion = normalizeStylePackVersion(rawStylePackVersion);
  const navigate = useNavigate();
  const api = useApiClient();
  const { isChecking: isCheckingBookAccess, shouldRedirect } =
    useOwnedBookGuard(bookId);
  const { mutateAsync: createBookRun } = useCreateBookRun();
  const { data: myVouchers, isLoading: isLoadingVouchers } = useMyGiftVouchers({
    enabled: Boolean(voucherId),
  });
  const {
    minPhotosPerRun: minPhotos,
    maxPhotosPerRun: maxPhotos,
    previewPageCount,
    basePriceCents,
    extraPageCents,
  } = usePipelineConfig();

  const activeVoucher = voucherId
    ? ((myVouchers ?? []).find(
        v => v.voucherId === voucherId && v.status === "claimed"
      ) ?? null)
    : null;
  const effectiveMaxPhotos = activeVoucher
    ? Math.min(maxPhotos, activeVoucher.pageCount)
    : maxPhotos;

  // Each photo: { file: File, preview: string, name: string }
  const [photos, setPhotos] = useState([]);
  const [uploadStatus, setUploadStatus] = useState(null); // null | 'uploading' | 'error'
  const [uploadError, setUploadError] = useState(null);

  const isWaitingForVoucher = Boolean(voucherId) && isLoadingVouchers;
  const isOverLimit = photos.length > effectiveMaxPhotos;
  const hasValidCount =
    photos.length >= minPhotos && photos.length <= effectiveMaxPhotos;

  const handleFileChange = useCallback(
    e => {
      const selected = Array.from(e.currentTarget.files ?? []);
      const availableSlots = Math.max(0, effectiveMaxPhotos - photos.length);
      const toAdd = selected
        .filter(f => f.size <= MAX_BYTES)
        .slice(0, availableSlots);
      const newPhotos = toAdd.map(file => ({
        file,
        preview: URL.createObjectURL(file),
        name: file.name,
      }));
      setPhotos(prev => [...prev, ...newPhotos]);
      e.currentTarget.value = "";
    },
    [photos.length, effectiveMaxPhotos]
  );

  function removePhoto(index) {
    setPhotos(prev => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  }

  async function handleContinue() {
    if (!hasValidCount || !bookId) return;
    setUploadStatus("uploading");
    setUploadError(null);

    try {
      // 1. Compute SHA-256 for each file
      const hashes = await Promise.all(
        photos.map(({ file }) => sha256Hex(file))
      );

      // 2. Create the run and get upload intents
      const photoInputs = photos.map(({ file }, i) => ({
        contentType: file.type,
        byteSize: file.size,
        sha256: hashes[i],
        ordinal: i + 1,
      }));

      const { runId, uploads } = await createBookRun({
        bookId,
        photos: photoInputs,
        stylePackVersion,
      });

      // 3. Upload each file directly to its signed URL
      await Promise.all(
        uploads.map((intent, i) =>
          api.uploadPhoto(
            intent.uploadUrl,
            intent.requiredHeaders,
            photos[i].file
          )
        )
      );

      captureEvent("photos_uploaded", {
        bookId,
        runId,
        photoCount: photos.length,
        stylePackVersion,
      });

      // 4. Store photo metadata in sessionStorage so OrderPagesPage can show thumbnails
      const photoMeta = photos.map((p, i) => ({
        photoId: uploads[i].photoId,
        name: p.name,
        // Keep preview as object URL — these survive SPA navigation within the same tab.
        // If the page is refreshed, thumbnails will not show (order still works from server data).
        preview: p.preview,
      }));
      try {
        sessionStorage.setItem(
          `pictobook_photos_${runId}`,
          JSON.stringify(photoMeta)
        );
      } catch {
        // sessionStorage may be blocked in private windows — not fatal
      }

      navigate({
        to: "/books/new/order",
        search: { bookId, runId, ...(voucherId ? { voucherId } : {}) },
      });
    } catch (err) {
      if (isInaccessibleBookError(err)) {
        navigate({ to: "/books", replace: true });
        return;
      }
      setUploadStatus("error");
      setUploadError(
        formatApiError(err, {
          minPhotosPerRun: minPhotos,
          maxPhotosPerRun: effectiveMaxPhotos,
          fallback: t("photoSelection.uploadFailed"),
          t,
        })
      );
    }
  }

  const isUploading = uploadStatus === "uploading";
  const fullBookPriceCents = calculateBookPriceCents(photos.length, {
    baseIncludedPages: previewPageCount,
    basePriceCents,
    extraPageCents,
  });
  const basePriceLabel = formatBookPrice(basePriceCents, locale);
  const fullBookPriceLabel = formatBookPrice(fullBookPriceCents, locale);

  if (shouldRedirect || isCheckingBookAccess) {
    return null;
  }

  return (
    <WizardShell step={2}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("photoSelection.eyebrow")}</span>
        <h1 className={styles.heading}>
          {t("photoSelection.heading", {
            min: minPhotos,
            max: effectiveMaxPhotos,
          })}
        </h1>
        <p className={styles.lead}>{t("photoSelection.lead")}</p>
        {activeVoucher && (
          <div className={styles.giftBadge} role="status">
            {activeVoucher.buyerName
              ? t("photoSelection.giftIncludedWithBuyer", {
                  count: activeVoucher.pageCount,
                  buyer: activeVoucher.buyerName,
                })
              : t("photoSelection.giftIncluded", {
                  count: activeVoucher.pageCount,
                })}
          </div>
        )}
      </header>

      <label className={styles.uploadZone} htmlFor="photo-picker">
        <span className={styles.uploadIcon} aria-hidden="true">
          ＋
        </span>
        <strong className={styles.uploadPrimary}>
          {t("photoSelection.uploadPrimary")}
        </strong>
        <span className={styles.uploadSecondary}>
          {t("photoSelection.uploadSecondary")}
        </span>
        <input
          id="photo-picker"
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          hidden
          disabled={
            photos.length >= effectiveMaxPhotos ||
            isUploading ||
            isWaitingForVoucher
          }
          onChange={handleFileChange}
        />
      </label>

      {photos.length > 0 && (
        <div
          className={styles.grid}
          aria-label={t("photoSelection.selectedPhotosAriaLabel")}
        >
          {photos.map((photo, index) => (
            <div className={styles.tile} key={`${photo.name}-${index}`}>
              <img
                src={photo.preview}
                alt={t("photoSelection.previewAlt", { name: photo.name })}
                className={styles.tileImg}
              />
              <button
                type="button"
                className={styles.removeBtn}
                aria-label={t("photoSelection.removeAriaLabel", {
                  name: photo.name,
                })}
                disabled={isUploading}
                onClick={() => removePhoto(index)}
              >
                ×
              </button>
              <span className={styles.tileName} title={photo.name}>
                {photo.name}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className={styles.countLine} aria-live="polite">
        <span className={styles.pricingSummary}>
          <strong>
            {t("photoSelection.selectedCount", { count: photos.length })}
          </strong>
          {photos.length < minPhotos ? (
            <>
              {" · "}
              {t("photoSelection.minMaxHint", {
                min: minPhotos,
                max: effectiveMaxPhotos,
                preview: previewPageCount,
              })}
            </>
          ) : activeVoucher ? (
            <>
              {" · "}
              {t("photoSelection.giftIncludedSummary", {
                count: activeVoucher.pageCount,
              })}
            </>
          ) : photos.length <= previewPageCount ? (
            <>
              {" · "}
              {t("photoSelection.freePreviewUnlock", {
                basePrice: basePriceLabel,
              })}
            </>
          ) : (
            <>
              {" · "}
              {t("photoSelection.fullBookSummaryStart", {
                preview: previewPageCount,
              })}
              <strong>{fullBookPriceLabel}</strong>
              {t("photoSelection.fullBookSummaryEnd", {
                basePrice: basePriceLabel,
                preview: previewPageCount,
              })}
            </>
          )}
        </span>
        <span className={styles.privacy}>
          {t("photoSelection.privacyNote")}
        </span>
      </div>

      {isOverLimit && (
        <p className={styles.errorMsg} role="alert">
          {t("photoSelection.overLimitError", {
            count: photos.length,
            max: effectiveMaxPhotos,
            excess: photos.length - effectiveMaxPhotos,
          })}
        </p>
      )}

      {uploadError && (
        <p className={styles.errorMsg} role="alert">
          {uploadError}
        </p>
      )}

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.ctaBtn}
          disabled={!hasValidCount || isUploading}
          onClick={handleContinue}
        >
          {isUploading
            ? t("photoSelection.uploading")
            : t("photoSelection.continueCta")}
        </button>
      </div>
    </WizardShell>
  );
}
