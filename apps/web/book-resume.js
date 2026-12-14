/**
 * Pure routing helpers for resuming an existing book from the bookshelf
 * or from a direct `/books/:bookId` link.
 */

/**
 * Checks sessionStorage for saved photo metadata from PhotoSelectionPage.
 * Safe in SSR / non-browser environments and when storage is restricted.
 *
 * @param {string | null | undefined} runId
 * @returns {boolean}
 */
export function hasSavedOrderPhotos(runId) {
  if (!runId) return false;
  try {
    const raw = sessionStorage.getItem(`pictobook_photos_${runId}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

/**
 * Resolves the next wizard/review/preview destination for a book summary.
 *
 * @param {import('./api-client.js').BookSummary} book
 * @param {{ hasSavedOrder?: boolean }} [options]
 * @returns {{
 *   to: string,
 *   search: Record<string, string>,
 *   actionLabel: string,
 *   statusLabel: string,
 *   canDownloadPdf?: boolean,
 *   isProcessing?: boolean,
 * }}
 */
export function resolveBookDestination(
  book,
  { hasSavedOrder = false, t } = {}
) {
  const tr = (key, fallback) => (typeof t === "function" ? t(key) : fallback);
  const { bookId, latestRun, order } = book;
  const isPaid = order?.status === "paid";
  const isPaidFullBook = isPaid && order?.mode === "full_book";

  if (!latestRun) {
    return {
      to: "/books/new/photos",
      search: { bookId },
      actionLabel: tr("bookResume.actions.addPhotos", "Add photos →"),
      statusLabel: tr("bookResume.statuses.draft", "Draft"),
    };
  }

  const { runId, status, uploadExpired, reviewComplete } = latestRun;
  const primaryRunId = latestRun.parentRunId ?? runId;

  // Paid full_book with an active remainder run still generating
  const remainderRunStatus = order?.remainderRunStatus ?? null;
  const isRemainderRunning =
    isPaidFullBook &&
    Boolean(order?.remainderRunId) &&
    (status === "running" ||
      remainderRunStatus === "running" ||
      remainderRunStatus === "created");

  if (isRemainderRunning) {
    return {
      to: "/books/new/creating",
      search: { bookId, runId: order.remainderRunId },
      actionLabel: tr("bookResume.actions.viewProgress", "View progress →"),
      statusLabel: tr(
        "bookResume.statuses.generatingRemaining",
        "Generating remaining pages"
      ),
      isProcessing: true,
    };
  }

  if (status === "created") {
    if (!uploadExpired && hasSavedOrder) {
      return {
        to: "/books/new/order",
        search: { bookId, runId },
        actionLabel: tr("bookResume.actions.orderPages", "Order pages →"),
        statusLabel: tr("bookResume.statuses.draft", "Draft"),
      };
    }
    return {
      to: "/books/new/photos",
      search: { bookId },
      actionLabel: tr("bookResume.actions.choosePhotos", "Choose photos →"),
      statusLabel: tr("bookResume.statuses.draft", "Draft"),
    };
  }

  if (status === "running") {
    return {
      to: "/books/new/creating",
      search: { bookId, runId },
      actionLabel: tr("bookResume.actions.viewProgress", "View progress →"),
      statusLabel: isPaidFullBook
        ? tr(
            "bookResume.statuses.generatingRemaining",
            "Generating remaining pages"
          )
        : tr("bookResume.statuses.inProgress", "In progress"),
      isProcessing: true,
    };
  }

  if (status === "completed" || status === "partially_completed") {
    if (reviewComplete) {
      if (isPaid) {
        return {
          to: "/books/new/preview",
          search: { bookId, runId: primaryRunId },
          actionLabel: tr("bookResume.actions.openBook", "Open book →"),
          statusLabel: tr(
            "bookResume.statuses.readyToDownload",
            "Ready to download"
          ),
          canDownloadPdf: true,
        };
      }
      return {
        to: "/books/new/preview",
        search: { bookId, runId: primaryRunId },
        actionLabel: tr("bookResume.actions.openPreview", "Open preview →"),
        statusLabel: tr("bookResume.statuses.previewReady", "Preview ready"),
      };
    }
    return {
      to: "/books/new/pages",
      search: { bookId, runId: primaryRunId },
      actionLabel: tr("bookResume.actions.reviewPages", "Review pages →"),
      statusLabel: tr("bookResume.statuses.readyToReview", "Ready to review"),
    };
  }

  if (status === "failed" || status === "cancelled") {
    return {
      to: "/books/new/creating",
      search: { bookId, runId },
      actionLabel: tr("bookResume.actions.viewStatus", "View status →"),
      statusLabel:
        status === "cancelled"
          ? tr("bookResume.statuses.cancelled", "Cancelled")
          : tr("bookResume.statuses.needsAttention", "Needs attention"),
    };
  }

  return {
    to: "/books/new/photos",
    search: { bookId },
    actionLabel: tr("bookResume.actions.open", "Open →"),
    statusLabel: tr("bookResume.statuses.draft", "Draft"),
  };
}
