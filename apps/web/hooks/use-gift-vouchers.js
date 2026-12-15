import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { publicApi, useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Mutation hook: create a Stripe Checkout session for a prepaid gift voucher.
 */
export function useCreateGiftVoucherCheckout() {
  const api = useApiClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async ({ payload, idempotencyKey }) => {
      try {
        return await api.createGiftVoucherCheckout(payload, {
          idempotencyKey,
        });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({
            to: "/sign-in",
            search: { redirect_url: "/gift?resume=1" },
          });
        }
        throw err;
      }
    },
  });
}

/**
 * Query hook: list all prepaid gift vouchers purchased by the signed-in user.
 */
export function useSentGiftVouchers() {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ["sent-gift-vouchers"],
    queryFn: async () => {
      try {
        const data = await api.listSentGiftVouchers();
        return data.vouchers ?? [];
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in", search: { redirect_url: "/gifts" } });
          return [];
        }
        throw err;
      }
    },
    staleTime: 0,
  });
}

/**
 * Query hook: fetch a single sent gift voucher owned by the signed-in buyer.
 *
 * @param {string | null | undefined} voucherId
 * @param {{ enabled?: boolean, refetchInterval?: number | false | ((query: unknown) => number | false) }} [options]
 */
export function useSentGiftVoucher(
  voucherId,
  { enabled = true, refetchInterval = false } = {}
) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ["sent-gift-voucher", voucherId],
    queryFn: async () => {
      try {
        return await api.getSentGiftVoucher(voucherId);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({
            to: "/sign-in",
            search: {
              redirect_url: `/gifts/${encodeURIComponent(voucherId ?? "")}`,
            },
          });
        }
        throw err;
      }
    },
    enabled: Boolean(voucherId) && enabled,
    retry: false,
    staleTime: 0,
    refetchInterval,
  });
}

/**
 * Mutation hook: resend the recipient email for an active sent gift voucher.
 *
 * @param {string | null | undefined} voucherId
 */
export function useResendGiftVoucherEmail(voucherId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => {
      try {
        return await api.resendSentGiftVoucherEmail(voucherId);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({
            to: "/sign-in",
            search: {
              redirect_url: `/gifts/${encodeURIComponent(voucherId ?? "")}`,
            },
          });
        }
        throw err;
      }
    },
    onSuccess: updated => {
      if (voucherId && updated) {
        queryClient.setQueryData(["sent-gift-voucher", voucherId], updated);
      }
      void queryClient.invalidateQueries({ queryKey: ["sent-gift-vouchers"] });
    },
  });
}

/**
 * Public query hook: fetch a gift voucher preview by token or code (no auth).
 *
 * @param {string | null | undefined} tokenOrCode
 * @param {{ enabled?: boolean }} [options]
 */
export function usePublicGiftVoucher(tokenOrCode, { enabled = true } = {}) {
  return useQuery({
    queryKey: ["public-gift-voucher", tokenOrCode],
    queryFn: () => publicApi.getPublicGiftVoucher(tokenOrCode),
    enabled: Boolean(tokenOrCode) && enabled,
    retry: false,
    staleTime: 0,
  });
}

/**
 * Mutation hook: claim an active gift voucher into the signed-in user's account.
 */
export function useClaimGiftVoucher() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async tokenOrCode => {
      try {
        return await api.claimGiftVoucher(tokenOrCode);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({
            to: "/sign-in",
            search: {
              redirect_url: `/redeem/${encodeURIComponent(tokenOrCode ?? "")}?autoClaim=1`,
            },
          });
        }
        throw err;
      }
    },
    onSuccess: (_data, tokenOrCode) => {
      void queryClient.invalidateQueries({ queryKey: ["my-gift-vouchers"] });
      void queryClient.invalidateQueries({
        queryKey: ["public-gift-voucher", tokenOrCode],
      });
      void queryClient.invalidateQueries({ queryKey: ["books"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-config"] });
    },
  });
}

/**
 * Query hook: list gift vouchers claimed or redeemed by the signed-in user.
 *
 * @param {{ enabled?: boolean }} [options]
 */
export function useMyGiftVouchers({ enabled = true } = {}) {
  const api = useApiClient();

  return useQuery({
    queryKey: ["my-gift-vouchers"],
    queryFn: async () => {
      try {
        const data = await api.listMyGiftVouchers();
        return data.vouchers ?? [];
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          return [];
        }
        throw err;
      }
    },
    enabled,
    staleTime: 0,
  });
}

/**
 * Mutation hook: redeem a claimed gift voucher on an owned book for $0.
 *
 * @param {string | null | undefined} bookId
 */
export function useRedeemGiftVoucherOnBook(bookId) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async ({ payload, idempotencyKey }) => {
      try {
        return await api.redeemGiftVoucherOnBook(bookId, payload, {
          idempotencyKey,
        });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
        }
        throw err;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-gift-vouchers"] });
      void queryClient.invalidateQueries({ queryKey: ["books"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-config"] });
      if (bookId) {
        void queryClient.invalidateQueries({
          queryKey: ["book-orders", bookId],
        });
        void queryClient.invalidateQueries({
          queryKey: ["book-pages", bookId],
        });
        void queryClient.invalidateQueries({
          queryKey: ["book-share", bookId],
        });
      }
    },
  });
}

const ADMIN_GIFT_VOUCHERS_KEY = ["admin", "gift-vouchers"];

/**
 * Query hook: list all prepaid gift vouchers across all buyers (admin-gated).
 * Redirects to /sign-in on 401; does not retry on 403 admin_access_required.
 */
export function useAdminGiftVouchers({ enabled = true } = {}) {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ADMIN_GIFT_VOUCHERS_KEY,
    enabled,
    staleTime: 0,
    retry: (failureCount, error) => {
      if (error?.status === 403 || error?.status === 401) return false;
      return failureCount < 2;
    },
    queryFn: async () => {
      try {
        return await api.listAdminGiftVouchers();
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
 * Mutation hook: POST /v1/admin/gift-vouchers/:voucherId/revoke (admin-gated).
 */
export function useRevokeAdminGiftVoucher() {
  const api = useApiClient();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: voucherId => api.revokeAdminGiftVoucher(voucherId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_GIFT_VOUCHERS_KEY });
    },
    onError: error => {
      if (error instanceof UnauthorizedError) {
        navigate({ to: "/sign-in" });
      }
    },
  });
}
