import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

const ADMIN_ALPHA_INVITES_KEY = ["admin", "alpha-invites"];

/**
 * Query hook: load D1-backed alpha invites (admin-gated).
 * Redirects to /sign-in on 401; does not retry on 403 admin_access_required.
 */
export function useAdminAlphaInvites({ enabled = true } = {}) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ADMIN_ALPHA_INVITES_KEY,
    enabled,
    retry: (failureCount, error) => {
      if (error?.status === 403 || error?.status === 401) return false;
      return failureCount < 2;
    },
    queryFn: async () => {
      try {
        return await api.listAdminAlphaInvites();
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
 * Mutation hook: POST /v1/admin/alpha-invites to add or update an alpha invite.
 */
export function useAddAdminAlphaInvite() {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, note }) => api.addAdminAlphaInvite({ email, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_ALPHA_INVITES_KEY });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}

/**
 * Mutation hook: DELETE /v1/admin/alpha-invites/:email to revoke an alpha invite.
 */
export function useRemoveAdminAlphaInvite() {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: email => api.removeAdminAlphaInvite(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_ALPHA_INVITES_KEY });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
