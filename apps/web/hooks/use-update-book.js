import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Mutation hook: PATCH /v1/books/:bookId to update book personalization,
 * cover illustration selection, and back-page dedication note.
 */
export function useUpdateBook(bookId) {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: data => api.updateBook(bookId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["book-pages", bookId] });
      queryClient.invalidateQueries({ queryKey: ["books"] });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
