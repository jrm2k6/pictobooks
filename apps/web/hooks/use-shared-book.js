import { useQuery } from "@tanstack/react-query";
import { publicApi } from "../api-client.js";

/**
 * Unauthenticated query hook: load a read-only shared book preview by token.
 *
 * @param {string | null | undefined} shareToken
 */
export function useSharedBook(shareToken) {
  return useQuery({
    queryKey: ["shared-book", shareToken],
    queryFn: () => publicApi.getSharedBook(shareToken),
    enabled: Boolean(shareToken),
    retry: false,
    staleTime: 0,
  });
}
