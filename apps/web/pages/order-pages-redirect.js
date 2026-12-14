/**
 * Helpers for guarding OrderPagesPage when a book run has already started.
 */

const COMPLETED_STATUSES = new Set(["completed", "partially_completed"]);
const IN_FLIGHT_OR_FAILED_STATUSES = new Set([
  "running",
  "failed",
  "cancelled",
]);

/**
 * Returns true when an API error indicates the run's photo order is locked
 * because generation has already started.
 *
 * @param {unknown} err
 * @returns {boolean}
 */
export function isPhotoOrderLockedError(err) {
  if (!err || typeof err !== "object") return false;
  return (
    err.status === 409 &&
    (err.code === "photo_order_locked" || err.message === "photo_order_locked")
  );
}

/**
 * Resolves a redirect target when a user lands on `/books/new/order` for a run
 * that is no longer in the `"created"` state. Returns `null` when the user
 * should stay on the order page.
 *
 * @param {{ status?: string, parentRunId?: string | null } | null | undefined} run
 * @param {string | null | undefined} bookId
 * @param {string | null | undefined} runId
 * @returns {{ to: string, search: { bookId: string, runId: string } } | null}
 */
export function resolveOrderPageRedirect(run, bookId, runId) {
  if (!run || !bookId || !runId || run.status === "created") {
    return null;
  }
  if (COMPLETED_STATUSES.has(run.status)) {
    return {
      to: "/books/new/pages",
      search: { bookId, runId: run.parentRunId ?? runId },
    };
  }
  if (IN_FLIGHT_OR_FAILED_STATUSES.has(run.status)) {
    return {
      to: "/books/new/creating",
      search: { bookId, runId },
    };
  }
  return null;
}
