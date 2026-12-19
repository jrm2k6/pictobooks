import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { UnauthorizedError, useApiClient } from "../api-client.js";

const NON_OWNERSHIP_403_CODES = new Set([
  "alpha_access_required",
  "book_limit_reached",
  "admin_access_required",
]);

/**
 * Returns true when an API error indicates the requested book or book run does
 * not exist, has an invalid identifier, or does not belong to the signed-in
 * user.
 *
 * @param {unknown} err
 * @returns {boolean}
 */
export function isInaccessibleBookError(err) {
  if (!err || typeof err !== "object") return false;
  const status = err.status;
  const code = err.code ?? err.message;
  if (status === 404) return true;
  if (status === 400 && code === "invalid_identifier") return true;
  if (status === 403 && !NON_OWNERSHIP_403_CODES.has(code)) return true;
  return false;
}

/**
 * React Query retry predicate for book/run queries: fail fast on auth or
 * ownership/not-found errors so redirects happen immediately instead of
 * waiting through retries.
 *
 * @param {number} failureCount
 * @param {unknown} err
 * @returns {boolean}
 */
export function shouldRetryBookQuery(failureCount, err) {
  if (
    err instanceof UnauthorizedError ||
    err?.status === 401 ||
    isInaccessibleBookError(err)
  ) {
    return false;
  }
  return failureCount < 3;
}

/**
 * Redirects to the studio landing page (`/books`) when required book/run
 * search params are missing or when a book/run query returns a not-owned /
 * not-found error.
 *
 * @param {object} params
 * @param {string | null | undefined} params.bookId
 * @param {string | null | undefined} [params.runId]
 * @param {boolean} [params.requireRunId]
 * @param {unknown} [params.error]
 * @returns {boolean} True when the page should redirect (caller can render null).
 */
export function useBookAccessGuard({
  bookId,
  runId,
  requireRunId = false,
  error,
}) {
  const navigate = useNavigate();
  const missingParams = !bookId || (requireRunId && !runId);
  const shouldRedirect = missingParams || isInaccessibleBookError(error);

  useEffect(() => {
    if (!shouldRedirect) return;
    navigate({ to: "/books", replace: true });
  }, [shouldRedirect, navigate]);

  return shouldRedirect;
}

/**
 * Verifies that `bookId` belongs to the signed-in user by probing
 * `GET /v1/books/:bookId/runs` (which enforces book ownership on the server).
 * Redirects to `/books` when `bookId` is missing or not owned, and to
 * `/sign-in` on 401.
 *
 * @param {string | null | undefined} bookId
 * @returns {{ isChecking: boolean, shouldRedirect: boolean }}
 */
export function useOwnedBookGuard(bookId) {
  const api = useApiClient();
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["book-ownership", bookId],
    queryFn: async () => {
      try {
        await api.listBookRuns(bookId);
        return true;
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(bookId),
    retry: shouldRetryBookQuery,
    staleTime: 0,
    gcTime: 0,
  });

  const shouldRedirect = useBookAccessGuard({
    bookId,
    error: query.error,
  });

  return {
    isChecking: Boolean(bookId) && query.isLoading,
    shouldRedirect,
  };
}
