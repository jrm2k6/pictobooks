import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Query hook: load orders for a book, with optional polling (e.g. while
 * waiting for the Stripe webhook after returning with `?checkout=success`).
 *
 * @param {string | null | undefined} bookId
 * @param {{ enabled?: boolean, refetchInterval?: number | false | ((query: unknown) => number | false) }} [options]
 */
export function useBookOrders(
  bookId,
  { enabled = true, refetchInterval = false } = {}
) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ["book-orders", bookId],
    queryFn: async () => {
      try {
        const data = await api.listBookOrders(bookId);
        return data?.orders ?? [];
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return [];
        }
        throw err;
      }
    },
    enabled: Boolean(bookId) && enabled,
    refetchInterval,
  });
}
