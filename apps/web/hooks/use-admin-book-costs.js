import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

/**
 * Query hook: load the admin per-book cost breakdown across all books.
 * Redirects to /sign-in on 401; does not retry on 403 admin_access_required.
 */
export function useAdminBookCosts() {
  const api = useApiClient();
  const navigate = useNavigate();

  return useQuery({
    queryKey: ["admin", "book-costs"],
    retry: (failureCount, error) => {
      if (error?.status === 403 || error?.status === 401) return false;
      return failureCount < 2;
    },
    queryFn: async () => {
      try {
        return await api.getAdminBookCosts();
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
