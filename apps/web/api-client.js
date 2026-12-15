/**
 * API client for the Pictobook Customer API.
 * Uses Clerk Bearer token from useAuth().
 *
 * Base URL: VITE_API_BASE_URL (defaults to local Worker dev server)
 */
import { useAuth } from "@clerk/react";

/**
 * @typedef {object} LatestRunSummary
 * @property {string} runId
 * @property {"created" | "running" | "partially_completed" | "completed" | "failed" | "cancelled"} status
 * @property {number} totalPageCount
 * @property {number} includedPageCount
 * @property {number} readyPageCount
 * @property {number} humanApprovedPageCount
 * @property {boolean} reviewComplete
 * @property {boolean} uploadExpired
 * @property {string} createdAt
 * @property {string | null} completedAt
 */

/**
 * @typedef {object} BookOrderSummary
 * @property {string} orderId
 * @property {"preview_only" | "full_book"} mode
 * @property {"pending" | "paid" | "failed" | "refunded"} status
 * @property {number} paidPageCount
 * @property {number} totalCents
 * @property {string} currency
 * @property {string | null} remainderRunId
 * @property {string | null} paidAt
 */

/**
 * @typedef {object} BookSummary
 * @property {string} bookId
 * @property {string | null} [title]
 * @property {string | null} [childName]
 * @property {number | null} [childAge]
 * @property {string | null} [coverPageId]
 * @property {string | null} [coverTemplate]
 * @property {string | null} [coverColorMode]
 * @property {string | null} [dedicationNote]
 * @property {string | null} [dedicationFrom]
 * @property {string} [status]
 * @property {string} [createdAt]
 * @property {string} [updatedAt]
 * @property {number} [queuedPhotoCount]
 * @property {BookOrderSummary | null} [order]
 * @property {LatestRunSummary | null} [latestRun]
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8787";
const UPLOAD_CONTENT_PATH =
  /^\/v1\/books\/[^/]+\/runs\/[^/]+\/upload-intents\/[^/]+\/content$/;

/** Thrown on 401 responses; hooks should catch and redirect to /sign-in. */
export class UnauthorizedError extends Error {
  constructor() {
    super("Session expired — please sign in again.");
    this.name = "UnauthorizedError";
    this.status = 401;
  }
}

/** Thrown on other non-2xx responses with the API's problem detail. */
export class ApiError extends Error {
  constructor(status, title, detail, code) {
    super(title ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

/**
 * Resolves a public preview/thumbnail URL returned by `/v1/shares/...` or
 * `/v1/gift-orders/...`. In local dev mode the Worker returns relative
 * `/v1/...` paths that must be prefixed with BASE_URL; in production it
 * returns already-signed absolute R2 URLs.
 *
 * @param {string | null | undefined} url
 * @returns {string | null}
 */
export function resolvePublicAssetUrl(url) {
  if (!url) return null;
  return url.startsWith("/") ? `${BASE_URL}${url}` : url;
}

/**
 * Unauthenticated fetch helper for public token-gated routes (`/v1/shares/*`,
 * `/v1/gift-orders/*`). Never sends a Clerk Authorization header.
 */
async function publicRequest(method, path, { body } = {}) {
  const headers = {};
  if (body != null) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    cache: "no-store",
    body: body != null ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let problem = {};
    try {
      problem = await res.json();
    } catch {
      // non-JSON error body
    }
    throw new ApiError(res.status, problem.title, problem.detail, problem.code);
  }

  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return null;
  }
  return res.json();
}

export const publicApi = {
  /** GET /v1/shares/:shareToken → read-only live book preview */
  getSharedBook: shareToken =>
    publicRequest("GET", `/v1/shares/${encodeURIComponent(shareToken)}`),

  /** GET /v1/gift-orders/:checkoutToken → pending gift checkout or safe receipt */
  getGiftOrder: checkoutToken =>
    publicRequest(
      "GET",
      `/v1/gift-orders/${encodeURIComponent(checkoutToken)}`
    ),

  /** POST /v1/gift-orders/:checkoutToken/checkout → Stripe guest checkout URL */
  startGiftOrderCheckout: (checkoutToken, data) =>
    publicRequest(
      "POST",
      `/v1/gift-orders/${encodeURIComponent(checkoutToken)}/checkout`,
      { body: data }
    ),

  /** GET /v1/gift-vouchers/:tokenOrCode → public gift voucher preview */
  getPublicGiftVoucher: tokenOrCode =>
    publicRequest(
      "GET",
      `/v1/gift-vouchers/${encodeURIComponent(tokenOrCode)}`
    ),
};

export function useApiClient() {
  const { getToken } = useAuth();

  /**
   * Core fetch wrapper.
   * @param {string} method  HTTP method
   * @param {string} path    Path under BASE_URL, e.g. '/v1/books'
   * @param {object} [opts]
   * @param {unknown} [opts.body]           JSON body
   * @param {boolean} [opts.withIdempotency] Generate a fresh Idempotency-Key header
   * @param {object} [opts.extraHeaders]    Additional headers
   * @param {boolean} [opts.pdf]           Read a PDF attachment as a Blob
   */
  async function request(
    method,
    path,
    {
      body,
      withIdempotency = false,
      idempotencyKey,
      extraHeaders = {},
      pdf = false,
    } = {}
  ) {
    const token = await getToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      ...extraHeaders,
    };

    if (body != null) {
      headers["Content-Type"] = "application/json";
    }

    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    } else if (withIdempotency) {
      headers["Idempotency-Key"] = crypto.randomUUID();
    }

    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      cache: pdf ? "no-store" : undefined,
      body: body != null ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) throw new UnauthorizedError();

    if (!res.ok) {
      let problem = {};
      try {
        problem = await res.json();
      } catch {
        // non-JSON error body
      }
      throw new ApiError(
        res.status,
        problem.title,
        problem.detail,
        problem.code
      );
    }

    if (res.status === 204 || res.headers.get("content-length") === "0")
      return null;
    if (pdf) {
      if (res.headers.get("content-type") !== "application/pdf") {
        throw new Error("The download was not a PDF.");
      }
      return res.blob();
    }
    return res.json();
  }

  return {
    /** GET /v1/pipeline-config → { minPhotosPerRun, maxPhotosPerRun, maxBooksPerUser } */
    getPipelineConfig: () => request("GET", "/v1/pipeline-config"),

    /** GET /v1/admin/books/costs → AdminBookCostsResponse (admin-gated) */
    getAdminBookCosts: () => request("GET", "/v1/admin/books/costs"),

    /** GET /v1/admin/alpha-invites → { invites, envAllowlistConfigured } (admin-gated) */
    listAdminAlphaInvites: () => request("GET", "/v1/admin/alpha-invites"),

    /** POST /v1/admin/alpha-invites → { invite } (admin-gated) */
    addAdminAlphaInvite: ({ email, note }) =>
      request("POST", "/v1/admin/alpha-invites", {
        body: { email, ...(note !== undefined ? { note } : {}) },
        withIdempotency: true,
      }),

    /** DELETE /v1/admin/alpha-invites/:email → { deleted: true, email } (admin-gated) */
    removeAdminAlphaInvite: email =>
      request(
        "DELETE",
        `/v1/admin/alpha-invites/${encodeURIComponent(email)}`,
        {
          withIdempotency: true,
        }
      ),

    /** GET /v1/admin/book-limits → { defaultMaxBooksPerUser, limits } (admin-gated) */
    listAdminBookLimits: () => request("GET", "/v1/admin/book-limits"),

    /** POST /v1/admin/book-limits → { limit } (admin-gated) */
    setAdminBookLimit: ({ email, maxBooks, note }) =>
      request("POST", "/v1/admin/book-limits", {
        body: {
          email,
          maxBooks,
          ...(note !== undefined ? { note } : {}),
        },
        withIdempotency: true,
      }),

    /** DELETE /v1/admin/book-limits/:email → { deleted: true, email } (admin-gated) */
    removeAdminBookLimit: email =>
      request("DELETE", `/v1/admin/book-limits/${encodeURIComponent(email)}`, {
        withIdempotency: true,
      }),

    /** GET /v1/admin/gift-vouchers → { vouchers: AdminGiftVoucher[] } (admin-gated) */
    listAdminGiftVouchers: () => request("GET", "/v1/admin/gift-vouchers"),

    /** POST /v1/admin/gift-vouchers/:voucherId/revoke → AdminGiftVoucher (admin-gated) */
    revokeAdminGiftVoucher: voucherId =>
      request(
        "POST",
        `/v1/admin/gift-vouchers/${encodeURIComponent(voucherId)}/revoke`
      ),

    /** GET /v1/books → { books: BookSummary[] } */
    listBooks: () => request("GET", "/v1/books"),

    /** POST /v1/books → BookCreated */
    createBook: data =>
      request("POST", "/v1/books", { body: data, withIdempotency: true }),

    /** GET /v1/books/:bookId → Book */
    getBook: bookId => request("GET", `/v1/books/${bookId}`),

    /** PATCH /v1/books/:bookId → Book */
    updateBook: (bookId, data) =>
      request("PATCH", `/v1/books/${bookId}`, {
        body: data,
        withIdempotency: true,
      }),

    /** POST /v1/books/:bookId/runs → RunCreated */
    createBookRun: (bookId, data) =>
      request("POST", `/v1/books/${bookId}/runs`, {
        body: data,
        withIdempotency: true,
      }),

    /** POST /v1/books/:bookId/runs/:runId/pages → { bookId, runId, parentRunId, runKind, pages, uploadIntents } */
    addBookRunPages: (bookId, primaryRunId, data) =>
      request("POST", `/v1/books/${bookId}/runs/${primaryRunId}/pages`, {
        body: data,
        withIdempotency: true,
      }),

    /** PATCH /v1/books/:bookId/runs/:runId/photo-order → { runId, photoIds } */
    updatePhotoOrder: (bookId, runId, photoIds) =>
      request("PATCH", `/v1/books/${bookId}/runs/${runId}/photo-order`, {
        body: { photoIds },
        withIdempotency: true,
      }),

    /** POST /v1/books/:bookId/runs/:runId/start → { bookId, runId, status } */
    startBookRun: (bookId, runId) =>
      request("POST", `/v1/books/${bookId}/runs/${runId}/start`, {
        withIdempotency: true,
      }),

    /** PATCH /v1/books/:bookId/runs/:runId/pages/:pageId/inclusion */
    setPageInclusion: (bookId, runId, pageId, included) =>
      request(
        "PATCH",
        `/v1/books/${bookId}/runs/${runId}/pages/${pageId}/inclusion`,
        {
          body: { included },
          withIdempotency: true,
        }
      ),

    /** GET /v1/books/:bookId/runs/:runId → BookRunDetail */
    getBookRun: (bookId, runId) =>
      request("GET", `/v1/books/${bookId}/runs/${runId}`),

    /**
     * GET /v1/books/:bookId/runs/:runId/printable-pdf[?paperSize=letter|a4] → Blob
     *
     * @param {string} bookId
     * @param {string} runId
     * @param {{ paperSize?: "letter" | "a4" }} [options]
     */
    downloadPrintablePdf: (bookId, runId, options) => {
      const paperSize = options?.paperSize;
      const query =
        paperSize != null && paperSize !== ""
          ? `?paperSize=${encodeURIComponent(paperSize)}`
          : "";
      return request(
        "GET",
        `/v1/books/${encodeURIComponent(bookId)}/runs/${encodeURIComponent(runId)}/printable-pdf${query}`,
        { pdf: true }
      );
    },

    /**
     * POST /v1/books/:bookId/checkout → { orderId, checkoutUrl, mode, paidPageCount, totalCents, currency }
     *
     * @param {string} bookId
     * @param {object} [data]
     * @param {{ currency?: "usd" | "eur", locale?: "en" | "fr" }} [options]
     */
    createCheckoutSession: (bookId, data = {}, options) => {
      const payload = {
        ...data,
        ...(options?.currency !== undefined
          ? { currency: options.currency }
          : {}),
        ...(options?.locale !== undefined ? { locale: options.locale } : {}),
      };
      return request(
        "POST",
        `/v1/books/${encodeURIComponent(bookId)}/checkout`,
        {
          body: payload,
          withIdempotency: true,
        }
      );
    },

    /** GET /v1/books/:bookId/orders → { orders: BookOrderSummary[] } */
    listBookOrders: bookId =>
      request("GET", `/v1/books/${encodeURIComponent(bookId)}/orders`),

    /** GET /v1/books/:bookId/share → { share: { shareId, shareToken, shareUrl, createdAt } | null } */
    getBookShare: bookId =>
      request("GET", `/v1/books/${encodeURIComponent(bookId)}/share`),

    /** POST /v1/books/:bookId/share → { share: { shareId, shareToken, shareUrl, createdAt } } */
    createBookShare: (bookId, { rotate = false } = {}) =>
      request("POST", `/v1/books/${encodeURIComponent(bookId)}/share`, {
        body: rotate ? { rotate: true } : {},
      }),

    /** DELETE /v1/books/:bookId/share → { revoked: true } */
    revokeBookShare: bookId =>
      request("DELETE", `/v1/books/${encodeURIComponent(bookId)}/share`),

    /**
     * POST /v1/books/:bookId/draft-orders → forwardable gift checkout draft order
     *
     * @param {string} bookId
     * @param {{ runId?: string, mode: "preview_only" | "full_book", currency?: "usd" | "eur", locale?: "en" | "fr" }} data
     */
    createDraftOrder: (bookId, data) =>
      request("POST", `/v1/books/${encodeURIComponent(bookId)}/draft-orders`, {
        body: data,
        withIdempotency: true,
      }),

    /**
     * POST /v1/gift-vouchers/checkout → { voucherId, checkoutUrl, pageCount, totalCents, currency, locale }
     *
     * @param {object} payload
     * @param {{ idempotencyKey?: string }} [options]
     */
    createGiftVoucherCheckout: (payload, { idempotencyKey } = {}) =>
      request("POST", "/v1/gift-vouchers/checkout", {
        body: payload,
        withIdempotency: true,
        idempotencyKey,
      }),

    /** GET /v1/gift-vouchers/sent → { vouchers: BuyerGiftVoucher[] } */
    listSentGiftVouchers: () => request("GET", "/v1/gift-vouchers/sent"),

    /** GET /v1/gift-vouchers/sent/:voucherId → BuyerGiftVoucher */
    getSentGiftVoucher: voucherId =>
      request("GET", `/v1/gift-vouchers/sent/${encodeURIComponent(voucherId)}`),

    /** POST /v1/gift-vouchers/sent/:voucherId/resend → BuyerGiftVoucher */
    resendSentGiftVoucherEmail: voucherId =>
      request(
        "POST",
        `/v1/gift-vouchers/sent/${encodeURIComponent(voucherId)}/resend`
      ),

    /** POST /v1/gift-vouchers/:tokenOrCode/claim → RecipientGiftVoucher */
    claimGiftVoucher: tokenOrCode =>
      request(
        "POST",
        `/v1/gift-vouchers/${encodeURIComponent(tokenOrCode)}/claim`
      ),

    /** GET /v1/gift-vouchers/mine → { vouchers: RecipientGiftVoucher[] } */
    listMyGiftVouchers: () => request("GET", "/v1/gift-vouchers/mine"),

    /**
     * POST /v1/books/:bookId/redeem-gift → $0 paid order & optional remainderRunId
     *
     * @param {string} bookId
     * @param {{ voucherId: string, mode: "preview_only" | "full_book", runId?: string }} payload
     * @param {{ idempotencyKey?: string }} [options]
     */
    redeemGiftVoucherOnBook: (bookId, payload, { idempotencyKey } = {}) =>
      request("POST", `/v1/books/${encodeURIComponent(bookId)}/redeem-gift`, {
        body: payload,
        withIdempotency: true,
        idempotencyKey,
      }),

    /**
     * Direct photo upload to R2 (local mode: through Worker; other envs: presigned URL).
     * @param {string} uploadUrl
     * @param {Record<string,string>} requiredHeaders
     * @param {File} file
     */
    uploadPhoto: async (uploadUrl, requiredHeaders, file) => {
      const target = new URL(uploadUrl, BASE_URL);
      const isWorkerUpload =
        target.origin === new URL(BASE_URL).origin &&
        UPLOAD_CONTENT_PATH.test(target.pathname);
      const headers = { "Content-Type": file.type, ...requiredHeaders };
      if (isWorkerUpload) {
        const token = await getToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(isWorkerUpload ? target.href : uploadUrl, {
        method: "PUT",
        headers,
        body: file,
      });
      if (isWorkerUpload && res.status === 401) throw new UnauthorizedError();
      if (!res.ok)
        throw new ApiError(res.status, `Upload failed: HTTP ${res.status}`);
      return res;
    },

    /** GET /v1/books/:bookId/runs → { runs: BookRunSummary[] } — note: the
     * Worker returns raw snake_case columns here (the one endpoint that
     * does), so this method maps them to camelCase before returning. */
    listBookRuns: async (bookId, { liveLineageOnly = false } = {}) => {
      const query = liveLineageOnly ? "?lineage=live" : "";
      const result = await request("GET", `/v1/books/${bookId}/runs${query}`);
      return {
        runs: result.runs.map(run => ({
          runId: run.run_id,
          bookId: run.book_id,
          status: run.status,
          runKind: run.runKind ?? run.run_kind ?? "primary",
          parentRunId: run.parentRunId ?? run.parent_run_id ?? null,
          stylePackVersion: run.style_pack_version,
          costCeilingMicros: run.cost_ceiling_micros,
          costSpentMicros: run.cost_spent_micros,
          createdAt: run.created_at,
          updatedAt: run.updated_at,
          completedAt: run.completed_at,
        })),
      };
    },

    /** POST /v1/books/:bookId/pages/:pageId/reviews → { reviewId, pageId, candidateId, decision } */
    reviewCandidate: (bookId, pageId, data) =>
      request("POST", `/v1/books/${bookId}/pages/${pageId}/reviews`, {
        body: data,
        withIdempotency: true,
      }),

    /** POST /v1/books/:bookId/pages/:pageId/regenerations → { bookId, sourcePageId, runId, pageId } */
    regeneratePage: (bookId, pageId) =>
      request("POST", `/v1/books/${bookId}/pages/${pageId}/regenerations`, {
        withIdempotency: true,
      }),

    /** POST /v1/books/:bookId/pages/:pageId/photo-replacements → { bookId, runId, pageId, sourcePageId, upload } */
    createPhotoReplacement: (bookId, pageId, data) =>
      request(
        "POST",
        `/v1/books/${bookId}/pages/${pageId}/photo-replacements`,
        {
          body: data,
          withIdempotency: true,
        }
      ),

    /** GET /v1/artifacts/:id/access → { access: SignedArtifactRequest } — still
     * requires the Bearer token even once you have the URL back. */
    getArtifactAccess: artifactId =>
      request("GET", `/v1/artifacts/${artifactId}/access`),

    /**
     * Fetches the bytes behind a getArtifactAccess() result. Local mode
     * returns a relative, same-origin URL that still requires the Bearer
     * token (resolved against BASE_URL here); other environments return an
     * already-signed, already-authorized external URL that must NOT get an
     * Authorization header attached.
     */
    fetchArtifactBlob: async access => {
      const isRelative = access.url.startsWith("/");
      const url = isRelative ? `${BASE_URL}${access.url}` : access.url;
      const headers = { ...access.headers };
      if (isRelative) {
        const token = await getToken();
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(url, { method: access.method, headers });
      if (res.status === 401) throw new UnauthorizedError();
      if (!res.ok) {
        throw new ApiError(
          res.status,
          `Failed to fetch artifact: HTTP ${res.status}`
        );
      }
      return res.blob();
    },
  };
}
