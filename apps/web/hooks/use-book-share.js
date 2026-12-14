import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Query hook: load the active read-only share link for a book (or null).
 *
 * @param {string | null | undefined} bookId
 * @param {{ enabled?: boolean }} [options]
 */
export function useBookShare(bookId, { enabled = true } = {}) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ["book-share", bookId],
    queryFn: async () => {
      try {
        const data = await api.getBookShare(bookId);
        return data?.share ?? null;
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(bookId) && enabled,
  });
}

/**
 * Mutation hook: create or rotate a book's read-only share link.
 *
 * @param {string | null | undefined} bookId
 */
export function useCreateBookShare(bookId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: ({ rotate = false } = {}) =>
      api.createBookShare(bookId, { rotate }),
    onSuccess: data => {
      queryClient.setQueryData(["book-share", bookId], data?.share ?? null);
    },
    onError: err => {
      if (err instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}

/**
 * Mutation hook: revoke a book's active read-only share link.
 *
 * @param {string | null | undefined} bookId
 */
export function useRevokeBookShare(bookId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: () => api.revokeBookShare(bookId),
    onSuccess: () => {
      queryClient.setQueryData(["book-share", bookId], null);
    },
    onError: err => {
      if (err instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
