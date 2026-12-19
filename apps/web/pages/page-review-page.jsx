import React, { useEffect, useId, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppShell } from "../app-shell.jsx";
import {
  canApprovePage,
  displayCandidate,
  sameApprovalTarget,
  usePageReview,
} from "../hooks/use-page-review.js";
import { useBookAccessGuard } from "../hooks/use-book-access-guard.js";
import { includedPageSlots } from "../hooks/reconcile-page-slots.js";
import { useArtifactAccess } from "../hooks/use-artifact-access.js";
import { usePipelineConfig } from "../hooks/use-pipeline-config.js";
import {
  ACTIVE_PAGE_STATES,
  formatTerminalReason,
  getPageCardStatus,
} from "./page-review-status.js";
import styles from "./page-review-page.module.css";

const SUPPORT_LINK = "mailto:support@pictobook.app";

const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";
const ACCEPTED_TYPE_SET = new Set(["image/jpeg", "image/png", "image/webp"]);

const PILL_TONE_CLASS = {
  ready: styles.pillReady,
  attention: styles.pillAttention,
  pending: styles.pillPending,
  muted: styles.pillMuted,
};

/**
 * Step 5 (post-creation) — Review each page.
 * Grid-hub + inline detail: the grid is the landing view, opening a card
 * drills into a focused detail panel for that page's decision. Not wrapped
 * in WizardShell — review happens after the book is created, not as a
 * step of the intake wizard.
 */
export function PageReviewPage() {
  const { t } = useTranslation();
  const { bookId, runId, voucherId } = useSearch({ strict: false });
  const navigate = useNavigate();
  const review = usePageReview(bookId, runId);
  const shouldRedirect = useBookAccessGuard({
    bookId,
    runId,
    requireRunId: true,
    error: review.error,
  });
  const { maxPhotosPerRun } = usePipelineConfig();
  const [selectedOriginalPageId, setSelectedOriginalPageId] = useState(null);
  const [selection, setSelection] = useState(null);
  const [addError, setAddError] = useState(null);
  const readyBySlot = new Map(
    review.readyApprovals.map(target => [target.originalPageId, target])
  );
  const selectedTargets =
    selection === null
      ? []
      : review.readyApprovals.filter(target =>
          sameApprovalTarget(target, selection.get(target.originalPageId))
        );

  const selectedSlot =
    review.slots.find(s => s.originalPageId === selectedOriginalPageId) ?? null;

  const includedSlots = includedPageSlots(review.slots);
  const includedCount = includedSlots.length;
  const isPaid = review.order?.status === "paid";
  const queuedPhotoCount = review.queuedPhotoCount ?? 0;
  const remainingSlots = isPaid
    ? 0
    : Math.max(0, maxPhotosPerRun - includedCount);
  const remaining = includedSlots.filter(
    ({ currentPage }) =>
      currentPage.state !== "approved" || currentPage.approvalSource !== "human"
  ).length;
  const continueReason = review.isBulkApproving
    ? t("pageReview.continueReasonBulk")
    : review.canContinue
      ? null
      : includedCount === 0
        ? t("pageReview.continueReasonEmpty")
        : t("pageReview.continueReasonRemaining", { count: remaining });

  async function handleAddPhotos(files) {
    setAddError(null);
    if (!files.length) return;
    if (files.some(file => !ACCEPTED_TYPE_SET.has(file.type))) {
      setAddError(t("pageReview.addPhotosInvalidType"));
      return;
    }
    if (files.length > remainingSlots) {
      setAddError(
        t("pageReview.addPhotosTooMany", {
          count: remainingSlots,
          max: maxPhotosPerRun,
        })
      );
      return;
    }
    try {
      await review.addPhotos(files);
    } catch (err) {
      setAddError(err?.message ?? t("pageReview.addPhotosFailed"));
    }
  }

  function toggleSelection(target) {
    setSelection(previous => {
      if (!previous) return previous;
      const next = new Map(previous);
      if (sameApprovalTarget(target, next.get(target.originalPageId))) {
        next.delete(target.originalPageId);
      } else {
        next.set(target.originalPageId, target);
      }
      return next;
    });
  }

  async function approveSelection() {
    if (review.isBulkApproving || selectedTargets.length === 0) return;
    try {
      const result = await review.approveSelectedPages(selectedTargets);
      setSelection(
        result.failedPageIds.length
          ? new Map(
              selectedTargets
                .filter(target => result.failedPageIds.includes(target.pageId))
                .map(target => [target.originalPageId, target])
            )
          : null
      );
    } catch {
      // Keep the selection so the user can retry after the preflight error.
    }
  }

  function handleContinue() {
    navigate({
      to: "/books/new/preview",
      search: { bookId, runId, ...(voucherId ? { voucherId } : {}) },
    });
  }

  if (shouldRedirect) {
    return null;
  }

  return (
    <AppShell>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{t("pageReview.eyebrow")}</span>
        <h1 className={styles.heading}>
          {selectedSlot
            ? t("pageReview.headingDetail")
            : t("pageReview.headingGrid")}
        </h1>
        {!selectedSlot && <p className={styles.lead}>{t("pageReview.lead")}</p>}
      </header>

      {!selectedSlot && !isPaid && queuedPhotoCount > 0 && (
        <div className={styles.queuedNote} role="status">
          {t("pageReview.queuedNote", { count: queuedPhotoCount })}
        </div>
      )}

      {review.regenerationsRemaining === 0 && (
        <div className={styles.capBanner} role="status">
          {isPaid
            ? t("pageReview.capBanner", { count: review.regenerationLimit })
            : t("pageReview.capBannerPreview")}
        </div>
      )}

      {review.isError && review.slots.length > 0 && (
        <p className={styles.capBanner} role="alert">
          {t("pageReview.refreshError")}
        </p>
      )}

      {review.isLoading ? (
        <p className={styles.loading}>{t("pageReview.loading")}</p>
      ) : review.isError && review.slots.length === 0 ? (
        <p className={styles.errorMsg} role="alert">
          {t("pageReview.loadError")}
        </p>
      ) : selectedSlot ? (
        <PageDetail
          slot={selectedSlot}
          review={review}
          onBack={() => setSelectedOriginalPageId(null)}
        />
      ) : (
        <>
          <BulkApprovalAction
            review={review}
            selecting={selection !== null}
            selectedCount={selectedTargets.length}
            remainingSlots={remainingSlots}
            addError={addError}
            onAddPhotos={handleAddPhotos}
            onStart={() => setSelection(new Map())}
            onCancel={() => setSelection(null)}
            onApprove={approveSelection}
          />
          <div
            className={styles.grid}
            aria-label={
              selection
                ? t("pageReview.gridAriaSelecting")
                : t("pageReview.gridAriaDefault")
            }
          >
            {review.slots.map((slot, index) => {
              const target = readyBySlot.get(slot.originalPageId);
              return (
                <PageCard
                  key={slot.originalPageId}
                  slot={slot}
                  pageNumber={index + 1}
                  selecting={selection !== null}
                  selected={Boolean(
                    target &&
                      sameApprovalTarget(
                        target,
                        selection?.get(slot.originalPageId)
                      )
                  )}
                  disabled={
                    review.isBulkApproving || Boolean(selection && !target)
                  }
                  onOpen={() => {
                    if (selection) {
                      if (target) toggleSelection(target);
                    } else {
                      setSelectedOriginalPageId(slot.originalPageId);
                    }
                  }}
                />
              );
            })}
          </div>

          <div className={styles.footer}>
            <span className={styles.footerNote}>
              {t("pageReview.footerCount", { count: includedCount })}
              {includedCount > 0
                ? t("pageReview.footerApproveHint")
                : t("pageReview.footerAddHint")}
            </span>
            <ContinueAction
              reason={continueReason}
              onContinue={handleContinue}
            />
          </div>
        </>
      )}
    </AppShell>
  );
}

function BulkApprovalAction({
  review,
  selecting,
  selectedCount,
  remainingSlots,
  addError,
  onAddPhotos,
  onStart,
  onCancel,
  onApprove,
}) {
  const { t } = useTranslation();
  const {
    readyApprovals,
    isBulkApproving,
    isAddingPhotos,
    bulkApprovalResult,
    isBulkApprovalError,
    unresolvedBulkFailures,
  } = review;
  const skipped = bulkApprovalResult?.skipped ?? 0;
  const approved = bulkApprovalResult?.approved ?? 0;
  const completed =
    bulkApprovalResult && bulkApprovalResult.failedPageIds.length === 0;
  const addDisabled = isAddingPhotos || isBulkApproving;

  function handleFileChange(event) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    onAddPhotos(files);
  }

  return (
    <div className={styles.bulkApproval}>
      {selecting ? (
        <>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={isBulkApproving || selectedCount === 0}
            onClick={onApprove}
          >
            {isBulkApproving
              ? t("pageReview.bulk.approving")
              : t("pageReview.bulk.approveSelected", { count: selectedCount })}
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={isBulkApproving}
            onClick={onCancel}
          >
            {t("pageReview.bulk.cancelSelection")}
          </button>
        </>
      ) : (
        <>
          {readyApprovals.length > 0 && (
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={isAddingPhotos}
              onClick={onStart}
            >
              {t("pageReview.bulk.selectToApprove")}
            </button>
          )}
          {remainingSlots > 0 && (
            <label
              className={
                addDisabled
                  ? `${styles.addPhotosBtn} ${styles.addPhotosBtnDisabled}`
                  : styles.addPhotosBtn
              }
            >
              {isAddingPhotos
                ? t("pageReview.bulk.addingPhotos")
                : t("pageReview.bulk.addPhotos")}
              <input
                type="file"
                accept={ACCEPTED_TYPES}
                multiple
                hidden
                disabled={addDisabled}
                onChange={handleFileChange}
              />
            </label>
          )}
        </>
      )}
      <p className={styles.bulkMessage} role="status">
        {isBulkApproving
          ? t("pageReview.bulk.checkingAndApproving")
          : completed && approved > 0
            ? t("pageReview.bulk.approvedCount", { count: approved })
            : ""}
      </p>
      {!isBulkApproving && skipped > 0 && (
        <p className={styles.bulkMessage} role="status">
          {t("pageReview.bulk.skipped", { count: skipped })}
        </p>
      )}
      {addError && (
        <p className={styles.errorMsg} role="alert">
          {addError}
        </p>
      )}
      {isBulkApprovalError && !review.isError && (
        <p className={styles.errorMsg} role="alert">
          {t("pageReview.bulk.confirmError")}
        </p>
      )}
      {!isBulkApproving && unresolvedBulkFailures > 0 && (
        <p className={styles.errorMsg} role="alert">
          {t("pageReview.bulk.partialApproved", {
            approved,
            total: bulkApprovalResult.total,
          })}
          {t("pageReview.bulk.stillNeedsApproval", {
            count: unresolvedBulkFailures,
          })}
          {t("pageReview.bulk.tryAgainIndividually")}
        </p>
      )}
    </div>
  );
}

function ContinueAction({ reason, onContinue }) {
  const { t } = useTranslation();
  const tooltipId = useId();
  const wrapperRef = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!reason || !open) return;
    function dismissOnEscape(event) {
      if (event.key === "Escape") setOpen(false);
    }
    function dismissOutside(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("keydown", dismissOnEscape);
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      document.removeEventListener("keydown", dismissOnEscape);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [reason, open]);

  return (
    <div
      className={styles.continueWrap}
      ref={wrapperRef}
      onPointerEnter={event => {
        if (reason && event.pointerType !== "touch") setOpen(true);
      }}
      onPointerLeave={event => {
        if (!event.currentTarget.contains(document.activeElement))
          setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles.ctaBtn}
        aria-disabled={reason ? true : undefined}
        aria-describedby={reason ? tooltipId : undefined}
        onFocus={() => {
          if (reason) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={() => {
          if (reason) {
            setOpen(true);
            return;
          }
          onContinue();
        }}
      >
        {t("pageReview.continueCta")}
      </button>
      {reason && (
        <span
          id={tooltipId}
          className={styles.continueTooltip}
          role="tooltip"
          hidden={!open}
        >
          {reason}
        </span>
      )}
    </div>
  );
}

function PageCard({ slot, pageNumber, selecting, selected, disabled, onOpen }) {
  const { t } = useTranslation();
  const page = slot.currentPage;
  const candidate = displayCandidate(page);
  const { url: candidateUrl } = useArtifactAccess(
    candidate?.thumbnailArtifactId ?? candidate?.artifactId ?? null
  );
  const { url: sourceUrl } = useArtifactAccess(
    candidate ? null : slot.sourceArtifactId
  );
  const thumbUrl = candidateUrl ?? sourceUrl;
  const status = getPageCardStatus(slot, t);
  const isApproved = status?.tone === "ready";
  const isPending = status?.tone === "pending";
  const dimThumb = Boolean(status?.dimThumbnail || !candidate);

  const ariaLabel = selecting
    ? t("common.pageNumber", { number: pageNumber })
    : isApproved
      ? t("pageReview.card.openApprovedAria")
      : status
        ? t("pageReview.card.openWithStatusAria", {
            number: pageNumber,
            status: status.label,
          })
        : t("pageReview.card.openDefaultAria");

  return (
    <button
      type="button"
      className={styles.card}
      disabled={disabled}
      onClick={onOpen}
      aria-label={ariaLabel}
      aria-pressed={selecting ? selected : undefined}
    >
      <div className={styles.thumbWrap}>
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className={
              dimThumb ? `${styles.thumb} ${styles.thumbDimmed}` : styles.thumb
            }
          />
        ) : (
          <div className={styles.thumbPlaceholder} aria-hidden="true" />
        )}
        {isPending && (
          <div className={styles.thumbLoading} aria-hidden="true" />
        )}
        {selected && (
          <span className={styles.selectionMark} aria-hidden="true">
            ✓
          </span>
        )}
        {status && (
          <span
            className={`${styles.pill} ${PILL_TONE_CLASS[status.tone]} ${styles.thumbnailStatus}`}
          >
            <span className={styles.pillDot} aria-hidden="true" />
            {status.label}
          </span>
        )}
      </div>
    </button>
  );
}

/** A "Try again"-shaped action: a retry button while the regeneration cap
 * has room left, otherwise a contact-support link in its place — the book-
 * wide cap-reached banner above already explains why. */
function RetryOrSupport({ remaining, pending, onClick, label }) {
  const { t } = useTranslation();
  if (remaining === 0) {
    return (
      <a className={styles.ghostBtn} href={SUPPORT_LINK}>
        {t("pageReview.detail.contactSupport")}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={styles.primaryBtn}
      disabled={pending}
      onClick={onClick}
    >
      {label ?? t("pageReview.detail.tryAgain")}
    </button>
  );
}

function PageDetail({ slot, review, onBack }) {
  const { t } = useTranslation();
  const [compare, setCompare] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const pending = pendingAction !== null;
  const [error, setError] = useState(null);

  const page = slot.currentPage;
  const state = page.state;
  const isActive = ACTIVE_PAGE_STATES.has(state);
  const included = slot.included !== false;
  const isHumanApproved =
    state === "approved" && page.approvalSource === "human";
  const isWorking =
    included &&
    (isActive || pendingAction === "retry" || pendingAction === "replace");
  const detailPill = !included
    ? { label: t("pageReview.detail.statusRemoved"), tone: "attention" }
    : pendingAction === "replace"
      ? { label: t("pageReview.detail.statusUploading"), tone: "pending" }
      : isWorking
        ? { label: t("pageReview.detail.statusMakingNew"), tone: "pending" }
        : isHumanApproved
          ? { label: t("pageReview.detail.statusApproved"), tone: "ready" }
          : state === "intake_rejected" || state === "intake_needs_review"
            ? {
                label: t("pageReview.detail.statusNeedsNewPhoto"),
                tone: "attention",
              }
            : state === "provider_failed" ||
                state === "budget_exhausted" ||
                state === "rejected"
              ? {
                  label: t("pageReview.detail.statusNeedsRetry"),
                  tone: "attention",
                }
              : null;
  const friendlyReason = formatTerminalReason(page.terminalReason, t);

  const candidate = displayCandidate(page);
  const hasCandidate = Boolean(candidate);
  const { url: candidateUrl } = useArtifactAccess(
    candidate?.artifactId ?? null
  );
  // sourceArtifactId comes straight from reconcilePageSlots, which looks it
  // up from the current run's `photos` list by the current page's photoId.
  // Skip fetching the raw source photo until the user toggles "Compare with
  // photo" or when no candidate exists yet — useArtifactAccess's own
  // `enabled: Boolean(artifactId)` guard handles a null id.
  const { url: sourceUrl } = useArtifactAccess(
    compare || !hasCandidate ? slot.sourceArtifactId : null
  );
  const canApprove = canApprovePage(page, candidate);
  const removesPage = included && (isHumanApproved || !canApprove);

  async function run(action, name = "change") {
    setPendingAction(name);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message ?? t("common.somethingWentWrong"));
    } finally {
      setPendingAction(null);
    }
  }

  function handleFileChange(e) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    run(() => review.replacePhoto(slot.currentPageId, file), "replace");
  }

  async function toggleSelection() {
    if (removesPage) {
      await review.setPageInclusion(slot.originalPageId, false);
      return;
    }
    if (canApprove && !isHumanApproved) {
      await review.keepPage(slot.currentPageId, candidate.candidateId);
    }
    if (!included) {
      await review.setPageInclusion(slot.originalPageId, true);
    }
  }

  return (
    <div className={styles.detail}>
      <button
        type="button"
        className={styles.backLink}
        disabled={pending}
        onClick={onBack}
      >
        {t("pageReview.detail.backToAll")}
      </button>

      <div className={styles.detailImageWrap}>
        <span
          className={
            detailPill
              ? `${styles.pill} ${styles.detailStatus} ${PILL_TONE_CLASS[detailPill.tone]}`
              : styles.approvalAnnouncement
          }
          role="status"
        >
          {detailPill && (
            <>
              <span className={styles.pillDot} aria-hidden="true" />
              {detailPill.label}
            </>
          )}
        </span>
        {compare || !hasCandidate
          ? sourceUrl && (
              <img
                src={sourceUrl}
                alt={t("pageReview.detail.originalPhotoAlt")}
                decoding="async"
                className={
                  isWorking
                    ? `${styles.detailImage} ${styles.thumbDimmed}`
                    : styles.detailImage
                }
              />
            )
          : candidateUrl && (
              <img
                src={candidateUrl}
                alt={t("pageReview.detail.candidateAlt")}
                decoding="async"
                className={
                  isWorking
                    ? `${styles.detailImage} ${styles.thumbDimmed}`
                    : styles.detailImage
                }
              />
            )}
        {isWorking && (
          <div className={styles.thumbLoading} aria-hidden="true" />
        )}
      </div>

      {hasCandidate && (
        <div className={styles.compareRow}>
          <span>
            {compare
              ? t("pageReview.detail.previewOriginal")
              : t("pageReview.detail.previewCandidate")}
          </span>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => setCompare(v => !v)}
            aria-pressed={compare}
          >
            {compare
              ? t("pageReview.detail.showPage")
              : t("pageReview.detail.compareWithPhoto")}
          </button>
        </div>
      )}

      {error && (
        <p className={styles.errorMsg} role="alert">
          {error}
        </p>
      )}

      <div className={styles.detailActions}>
        <button
          type="button"
          className={removesPage ? styles.secondaryBtn : styles.primaryBtn}
          disabled={pending}
          onClick={() => run(toggleSelection, "selection")}
        >
          {pendingAction === "selection"
            ? t("pageReview.detail.saving")
            : removesPage
              ? t("pageReview.detail.removeFromBook")
              : t("pageReview.detail.keepThisPage")}
        </button>

        {included && isActive && (
          <span className={styles.pendingBadge}>
            {t("pageReview.detail.statusMakingNew")}
          </span>
        )}

        {included && state === "approved" && (
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={pending || review.regenerationsRemaining === 0}
            onClick={() =>
              run(() => review.tryAgain(slot.currentPageId), "retry")
            }
          >
            {pendingAction === "retry"
              ? t("pageReview.detail.startingNewVersion")
              : t("pageReview.detail.tryAnotherVersion")}
          </button>
        )}

        {included && state === "needs_human_review" && (
          <RetryOrSupport
            remaining={review.regenerationsRemaining}
            pending={pending}
            label={
              pendingAction === "retry"
                ? t("pageReview.detail.startingNewVersion")
                : t("pageReview.detail.tryAgain")
            }
            onClick={() =>
              run(() => review.tryAgain(slot.currentPageId), "retry")
            }
          />
        )}

        {included && state === "rejected" && (
          <RetryOrSupport
            remaining={review.regenerationsRemaining}
            pending={pending}
            label={
              pendingAction === "retry"
                ? t("pageReview.detail.startingNewVersion")
                : t("pageReview.detail.tryAgain")
            }
            onClick={() =>
              run(() => review.tryAgain(slot.currentPageId), "retry")
            }
          />
        )}

        {included &&
          (state === "provider_failed" || state === "budget_exhausted") && (
            <>
              {review.regenerationsRemaining > 0 && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={pending}
                  onClick={() =>
                    run(() => review.tryAgain(slot.currentPageId), "retry")
                  }
                >
                  {pendingAction === "retry"
                    ? t("pageReview.detail.startingNewVersion")
                    : t("pageReview.detail.tryAgain")}
                </button>
              )}
              <a className={styles.ghostBtn} href={SUPPORT_LINK}>
                {t("pageReview.detail.contactSupport")}
              </a>
            </>
          )}

        {included &&
          (state === "intake_rejected" || state === "intake_needs_review") && (
            <>
              {friendlyReason && (
                <p className={styles.terminalReason}>{friendlyReason}</p>
              )}
              <label
                className={
                  pending
                    ? `${styles.uploadBtn} ${styles.uploadBtnDisabled}`
                    : styles.uploadBtn
                }
              >
                {pendingAction === "replace"
                  ? t("pageReview.detail.uploadingPhoto")
                  : t("pageReview.detail.uploadDifferentPhoto")}
                <input
                  type="file"
                  accept={ACCEPTED_TYPES}
                  hidden
                  disabled={pending}
                  onChange={handleFileChange}
                />
              </label>
            </>
          )}
      </div>
    </div>
  );
}
