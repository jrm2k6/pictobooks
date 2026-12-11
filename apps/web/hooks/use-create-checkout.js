import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Mutation hook: create a Stripe Checkout session for a book.
 *
 * @param {string | null | undefined} bookId
 */
export function useCreateCheckout(bookId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: data => api.createCheckoutSession(bookId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["book-orders", bookId] });
      queryClient.invalidateQueries({ queryKey: ["books"] });
    },
    onError: err => {
      if (err instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
