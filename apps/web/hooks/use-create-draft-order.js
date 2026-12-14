import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Mutation hook: create an unpaid forwardable gift draft order for a book.
 *
 * @param {string | null | undefined} bookId
 */
export function useCreateDraftOrder(bookId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: data => api.createDraftOrder(bookId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["book-orders", bookId] });
    },
    onError: err => {
      if (err instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
