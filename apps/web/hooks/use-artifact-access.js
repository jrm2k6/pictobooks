import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useApiClient, UnauthorizedError } from "../api-client.js";

const artifactCaches = new WeakSet();
const PRESIGNED_EXPIRY_BUFFER_MS = 60_000;
const DEFAULT_PRESIGNED_STALE_MS = 4 * 60_000;
const INACTIVE_ARTIFACT_GC_MS = 4 * 60_000;

/**
 * True when the signed access payload can be assigned directly to <img src>
 * without a JS fetch() + Blob round-trip (external GET URL with no custom headers).
 * Local dev returns a relative "/v1/artifacts/..." URL that still requires a
 * Bearer header, so it falls back to fetchArtifactBlob().
 */
export function canLoadArtifactDirectly(access) {
  if (!access || typeof access.url !== "string" || !access.url) return false;
  if (access.url.startsWith("/")) return false;
  const method = (access.method ?? "GET").toUpperCase();
  if (method !== "GET") return false;
  const headers = access.headers ?? {};
  return Object.keys(headers).length === 0;
}

export function computeArtifactStaleTime(entry, nowMs = Date.now()) {
  if (!entry) return 0;
  if (!entry.isDirect) return Infinity;
  if (
    typeof entry.expiresAtMs !== "number" ||
    Number.isNaN(entry.expiresAtMs)
  ) {
    return DEFAULT_PRESIGNED_STALE_MS;
  }
  return Math.max(0, entry.expiresAtMs - nowMs - PRESIGNED_EXPIRY_BUFFER_MS);
}

export async function resolveArtifactEntry(api, artifactId, signal) {
  const { access } = await api.getArtifactAccess(artifactId);
  signal?.throwIfAborted();

  if (canLoadArtifactDirectly(access)) {
    const parsedExpiry = access.expiresAt ? Date.parse(access.expiresAt) : NaN;
    return {
      url: access.url,
      isDirect: true,
      expiresAtMs: Number.isNaN(parsedExpiry) ? null : parsedExpiry,
    };
  }

  const blob = await api.fetchArtifactBlob(access);
  signal?.throwIfAborted();
  const url = URL.createObjectURL(blob);
  // Query removal may happen between creation and the cache storing the URL.
  signal?.addEventListener("abort", () => URL.revokeObjectURL(url), {
    once: true,
  });
  return {
    url,
    isDirect: false,
    expiresAtMs: null,
  };
}

function releaseRemovedArtifacts(cache) {
  if (artifactCaches.has(cache)) return;
  artifactCaches.add(cache);
  cache.subscribe(event => {
    if (
      event.type !== "removed" ||
      event.query.queryKey[0] !== "artifact-access"
    )
      return;
    const data = event.query.state.data;
    const url = typeof data === "string" ? data : data?.url;
    if (typeof url === "string" && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  });
}

/**
 * Resolves a displayable URL for an artifact.
 * In production/preview, returns the presigned R2 URL directly so <img> streams
 * and uses the browser cache natively without buffering multi-MB Blobs in JS.
 * In local dev (relative URL needing Bearer auth), falls back to a blob: URL
 * that is revoked when the query is removed from cache.
 */
export function useArtifactAccess(artifactId) {
  const api = useApiClient();
  const navigate = useNavigate();
  const cache = useQueryClient().getQueryCache();

  const query = useQuery({
    queryKey: ["artifact-access", artifactId],
    queryFn: async ({ signal }) => {
      releaseRemovedArtifacts(cache);
      try {
        return await resolveArtifactEntry(api, artifactId, signal);
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          navigate({ to: "/sign-in" });
          return null;
        }
        throw err;
      }
    },
    enabled: Boolean(artifactId),
    staleTime: q => computeArtifactStaleTime(q.state.data),
    gcTime: INACTIVE_ARTIFACT_GC_MS,
  });

  return { url: query.data?.url ?? null, isLoading: query.isLoading };
}
