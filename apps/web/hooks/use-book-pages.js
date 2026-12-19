import { useQuery } from "@tanstack/react-query";
import { useApiClient, UnauthorizedError } from "../api-client.js";
import { useNavigate } from "@tanstack/react-router";
import { reconcilePageSlots } from "./reconcile-page-slots.js";
import { calculateRegenerationLimit } from "../pricing.js";
import { shouldRetryBookQuery } from "./use-book-access-guard.js";

/**
 * Resolves the current page per slot for a book, across however many
 * regeneration/photo-replacement runs it has accumulated beyond its
 * primary run. Shared by the review and preview screens.
 */
export function useBookPages(bookId, primaryRunId) {
  const api = useApiClient();
  const navigate = useNavigate();

  const query = useQuery({
    queryKey: ["book-pages", bookId, primaryRunId],
    queryFn: async () => {
      try {
        const [primaryRun, { runs }] = await Promise.all([
          api.getBookRun(bookId, primaryRunId),
          api.listBookRuns(bookId, { liveLineageOnly: true }),
        ]);
        const otherRunIds = runs
          .map(run => run.runId)
          .filter(runId => runId !== primaryRunId);
        const otherRuns = await Promise.all(
          otherRunIds.map(runId => api.getBookRun(bookId, runId))
        );
        return {
          ...reconcilePageSlots({ primaryRun, otherRuns }),
          book: primaryRun.book ?? null,
          printablePdfEnabled: primaryRun.printablePdfEnabled === true,
          queuedPhotoCount: primaryRun.queuedPhotoCount ?? 0,
          order: primaryRun.order ?? null,
          regenerationLimit:
            typeof primaryRun.regenerationLimit === "number" &&
            Number.isInteger(primaryRun.regenerationLimit) &&
            primaryRun.regenerationLimit >= 0
              ? primaryRun.regenerationLimit
              : calculateRegenerationLimit(primaryRun.order),
        };
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(bookId && primaryRunId),
    retry: shouldRetryBookQuery,
    refetchInterval: query => {
      const data = query.state.data;
      if (!data) return false;
      // Keep polling while any slot is mid-generation (same statuses
      // use-book-run.js treats as active for a single run).
      const ACTIVE_PAGE_STATES = new Set([
        "created",
        "analyzing",
        "generating",
        "print_qa",
        "style_qa",
        "repairing",
      ]);
      return data.slots.some(slot =>
        ACTIVE_PAGE_STATES.has(slot.currentPage.state)
      )
        ? 2000
        : false;
    },
  });

  return {
    book: query.data?.book ?? null,
    slots: query.data?.slots ?? [],
    printablePdfEnabled: query.data?.printablePdfEnabled ?? false,
    queuedPhotoCount: query.data?.queuedPhotoCount ?? 0,
    order: query.data?.order ?? null,
    regenerationLimit:
      query.data?.regenerationLimit ??
      calculateRegenerationLimit(query.data?.order),
    regenerationsUsed: query.data?.regenerationsUsed ?? 0,
    replacementsUsed: query.data?.replacementsUsed ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
