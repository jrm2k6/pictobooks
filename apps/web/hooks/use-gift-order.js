import { useMutation, useQuery } from "@tanstack/react-query";
import { publicApi } from "../api-client.js";

/**
 * Unauthenticated query hook: load a forwardable gift checkout order or safe
 * post-payment receipt by checkout token.
 *
 * @param {string | null | undefined} checkoutToken
 * @param {{ enabled?: boolean, refetchInterval?: number | false | ((query: unknown) => number | false) }} [options]
 */
export function useGiftOrder(
  checkoutToken,
  { enabled = true, refetchInterval = false } = {}
) {
  return useQuery({
    queryKey: ["gift-order", checkoutToken],
    queryFn: () => publicApi.getGiftOrder(checkoutToken),
    enabled: Boolean(checkoutToken) && enabled,
    retry: false,
    staleTime: 0,
    refetchInterval,
  });
}

/**
 * Unauthenticated mutation hook: start a guest Stripe Checkout session for a
 * forwardable gift order.
 *
 * @param {string | null | undefined} checkoutToken
 */
export function useStartGiftCheckout(checkoutToken) {
  return useMutation({
    mutationFn: data => publicApi.startGiftOrderCheckout(checkoutToken, data),
  });
}
