import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

const ADMIN_BOOK_LIMITS_KEY = ["admin", "book-limits"];
const PIPELINE_CONFIG_KEY = ["pipeline-config"];

/**
 * Query hook: load per-user book limit overrides and alpha default (admin-gated).
 * Redirects to /sign-in on 401; does not retry on 403 admin_access_required.
 */
export function useAdminBookLimits({ enabled = true } = {}) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ADMIN_BOOK_LIMITS_KEY,
    enabled,
    retry: (failureCount, error) => {
      if (error?.status === 403 || error?.status === 401) return false;
      return failureCount < 2;
    },
    queryFn: async () => {
      try {
        return await api.listAdminBookLimits();
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
  });
}

/**
 * Mutation hook: POST /v1/admin/book-limits to create or update a user's book cap.
 */
export function useSetAdminBookLimit() {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, maxBooks, note }) =>
      api.setAdminBookLimit({ email, maxBooks, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_BOOK_LIMITS_KEY });
      queryClient.invalidateQueries({ queryKey: PIPELINE_CONFIG_KEY });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}

/**
 * Mutation hook: DELETE /v1/admin/book-limits/:email to reset a user to the alpha default.
 */
export function useRemoveAdminBookLimit() {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: email => api.removeAdminBookLimit(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_BOOK_LIMITS_KEY });
      queryClient.invalidateQueries({ queryKey: PIPELINE_CONFIG_KEY });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
