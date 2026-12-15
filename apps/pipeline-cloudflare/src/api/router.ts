import {
  AuthenticationError,
  JwtAuthenticator,
  SessionAuthenticator,
  type Principal,
} from "./auth.js";
import {
  ApiProblem,
  MAX_PHOTOS_PER_RUN,
  MIN_PHOTOS,
  PipelineApi,
  type ApiResponse,
  type BookRunLauncher,
} from "./pipelineApi.js";
import { R2Presigner } from "./r2Presigner.js";
import { DEFAULT_INITIAL_CANDIDATE_COUNT } from "../domain/generationPolicy.js";
import { listLocalEditions } from "./editionCatalog.js";
import { HttpMetaCapiClient, type MetaCapiClient } from "./metaCapi.js";
import {
  HttpStripeClient,
  verifyStripeWebhookSignature,
  type StripeClient,
  type StripeWebhookEvent,
} from "./stripe.js";
import { CloudflareEmailClient, type EmailClient } from "./email.js";

const MAX_JSON_BYTES = 64 * 1024;

const CORS_ALLOWED_ORIGINS = [
  "http://127.0.0.1:4176",
  "https://studio.pictobook.app",
];

const corsHeaders = (origin: string): Record<string, string> => {
  if (!CORS_ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Authorization, Content-Type, Idempotency-Key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
};

const addCors = (
  response: Response,
  cors: Record<string, string>
): Response => {
  if (Object.keys(cors).length === 0) return response;
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(cors)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const withNoStore = (response: Response): Response => {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

export type HandleApiRequestOptions = {
  stripeClient?: StripeClient | null;
  metaCapiClient?: MetaCapiClient | null;
  launcher?: BookRunLauncher;
  waitUntil?: (promise: Promise<unknown>) => void;
  emailClient?: EmailClient | null;
  now?: () => Date;
};

const createPipelineApi = (
  env: RuntimeEnv,
  options: HandleApiRequestOptions = {}
): PipelineApi => {
  const localCustomerApi = env.LOCAL_CUSTOMER_API === "true";
  const printablePdfEnabled = env.PRINTABLE_PDF_ENABLED === "true";
  const stripeClient =
    options.stripeClient !== undefined
      ? options.stripeClient
      : env.STRIPE_SECRET_KEY
        ? new HttpStripeClient(env.STRIPE_SECRET_KEY)
        : null;
  const metaPixelId = env.META_PIXEL_ID?.trim();
  const metaCapiAccessToken = env.META_CAPI_ACCESS_TOKEN?.trim();
  const metaCapiClient =
    options.metaCapiClient !== undefined
      ? options.metaCapiClient
      : metaPixelId && metaCapiAccessToken
        ? new HttpMetaCapiClient(metaPixelId, metaCapiAccessToken)
        : null;
  const emailClient =
    options.emailClient !== undefined
      ? options.emailClient
      : localCustomerApi
        ? null
        : env.EMAIL
          ? new CloudflareEmailClient(
              env.EMAIL,
              env.EMAIL_FROM || "gifts@pictobook.app"
            )
          : null;
  return new PipelineApi(
    env.PIPELINE_DB,
    env.PIPELINE_ARTIFACTS,
    localCustomerApi
      ? new R2Presigner("local", "local", "http://127.0.0.1", "local")
      : new R2Presigner(
          requiredEnv(env, "R2_ACCESS_KEY_ID"),
          requiredEnv(env, "R2_SECRET_ACCESS_KEY"),
          requiredEnv(env, "R2_ENDPOINT"),
          requiredEnv(env, "R2_BUCKET")
        ),
    options.launcher ?? workflowLauncher(env),
    options.now,
    {
      provider: env.IMAGE_PROVIDER === "gemini" ? "gemini" : "mock",
      model:
        env.IMAGE_PROVIDER === "gemini"
          ? env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1"
          : "mock-coloring-page-v1",
      styleJudgeModel:
        env.IMAGE_PROVIDER === "gemini"
          ? env.GEMINI_VISION_MODEL || "gemini-3.8-flash"
          : "mock-style-v1",
      candidateCostMicros:
        parsePositiveInteger(env.GEMINI_CANDIDATE_COST_MICROS) ?? 0,
      styleJudgeCostMicros:
        parsePositiveInteger(env.GEMINI_STYLE_JUDGE_COST_MICROS) ?? 0,
      initialCandidateCount:
        parsePositiveInteger(env.PIPELINE_INITIAL_CANDIDATE_COUNT) ??
        DEFAULT_INITIAL_CANDIDATE_COUNT,
      apiKeyConfigured: Boolean(env.GEMINI_API_KEY),
    },
    localCustomerApi,
    parsePositiveInteger(env.MIN_PHOTOS_PER_RUN) ?? MIN_PHOTOS,
    parsePositiveInteger(env.MAX_PHOTOS_PER_RUN) ?? MAX_PHOTOS_PER_RUN,
    printablePdfEnabled,
    parsePositiveInteger(env.MAX_BOOKS_PER_USER),
    stripeClient,
    env.APP_BASE_URL || "https://studio.pictobook.app",
    emailClient,
    metaCapiClient
  );
};

export const handleApiRequest = async (
  request: Request,
  env: RuntimeEnv,
  options: HandleApiRequestOptions = {}
): Promise<Response | null> => {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/v1/")) return null;

  const origin = request.headers.get("origin") ?? "";
  const cors = corsHeaders(origin);

  // Handle CORS preflight before auth
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  try {
    // Stripe webhooks are authenticated by HMAC-SHA256 signature, never Clerk JWT.
    if (request.method === "POST" && url.pathname === "/v1/webhooks/stripe") {
      const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
      if (!webhookSecret) {
        return problem(503, "stripe_webhook_not_configured");
      }
      const rawBody = await request.text();
      const signatureHeader = request.headers.get("stripe-signature");
      const valid = await verifyStripeWebhookSignature(
        rawBody,
        signatureHeader,
        webhookSecret
      );
      if (!valid) {
        return problem(400, "invalid_stripe_signature");
      }
      let event: StripeWebhookEvent;
      try {
        event = JSON.parse(rawBody) as StripeWebhookEvent;
      } catch {
        return problem(400, "invalid_json");
      }
      const api = createPipelineApi(env, options);
      const response = await api.handleStripeWebhookEvent(event, {
        waitUntil: options.waitUntil,
      });
      return Response.json(response.body, { status: response.status });
    }

    // Public token-gated routes (no Clerk JWT or alpha allowlist required).
    const shareArtifact = url.pathname.match(
      /^\/v1\/shares\/([^/]+)\/artifacts\/([^/]+)$/
    );
    if (request.method === "GET" && shareArtifact) {
      const api = createPipelineApi(env, options);
      const response = await api.readSharedBookArtifact(
        decodePathValue(shareArtifact[1]),
        decodePathValue(shareArtifact[2])
      );
      return addCors(withNoStore(response), cors);
    }

    const sharePreview = url.pathname.match(/^\/v1\/shares\/([^/]+)$/);
    if (request.method === "GET" && sharePreview) {
      const api = createPipelineApi(env, options);
      const response = await api.getSharedBookPreview(
        decodePathValue(sharePreview[1])
      );
      return addCors(
        withNoStore(Response.json(response.body, { status: response.status })),
        cors
      );
    }

    const giftOrderArtifact = url.pathname.match(
      /^\/v1\/gift-orders\/([^/]+)\/artifacts\/([^/]+)$/
    );
    if (request.method === "GET" && giftOrderArtifact) {
      const api = createPipelineApi(env, options);
      const response = await api.readGiftOrderArtifact(
        decodePathValue(giftOrderArtifact[1]),
        decodePathValue(giftOrderArtifact[2])
      );
      return addCors(withNoStore(response), cors);
    }

    const giftOrderCheckout = url.pathname.match(
      /^\/v1\/gift-orders\/([^/]+)\/checkout$/
    );
    if (request.method === "POST" && giftOrderCheckout) {
      const body = await readJson<{
        expectedVersionHash?: unknown;
        acceptUpdatedVersion?: unknown;
        payerName?: unknown;
        giftMessage?: unknown;
        locale?: unknown;
        successUrl?: unknown;
        cancelUrl?: unknown;
      }>(request);
      const api = createPipelineApi(env, options);
      const response = await api.createGiftOrderCheckout(
        decodePathValue(giftOrderCheckout[1]),
        body
      );
      return addCors(
        withNoStore(Response.json(response.body, { status: response.status })),
        cors
      );
    }

    const giftOrderGet = url.pathname.match(/^\/v1\/gift-orders\/([^/]+)$/);
    if (request.method === "GET" && giftOrderGet) {
      const api = createPipelineApi(env, options);
      const response = await api.getGiftOrder(decodePathValue(giftOrderGet[1]));
      return addCors(
        withNoStore(Response.json(response.body, { status: response.status })),
        cors
      );
    }

    const publicGiftVoucherGet = url.pathname.match(
      /^\/v1\/gift-vouchers\/([^/]+)$/
    );
    if (
      request.method === "GET" &&
      publicGiftVoucherGet &&
      publicGiftVoucherGet[1] !== "sent" &&
      publicGiftVoucherGet[1] !== "mine"
    ) {
      const api = createPipelineApi(env, options);
      const response = await api.getPublicGiftVoucher(
        decodePathValue(publicGiftVoucherGet[1])
      );
      return addCors(
        withNoStore(Response.json(response.body, { status: response.status })),
        cors
      );
    }

    const localCustomerApi = env.LOCAL_CUSTOMER_API === "true";
    const authorization = request.headers.get("authorization") ?? "";
    const isOpaqueLocalToken =
      localCustomerApi && /^Bearer [A-Za-z0-9_-]{32,200}$/.test(authorization);
    const principal = isOpaqueLocalToken
      ? await new SessionAuthenticator(env.PIPELINE_DB).authenticate(request)
      : await new JwtAuthenticator(env.CLERK_JWKS_URL).authenticate(request);
    const alphaAllowedUserIds = parseAllowlist(env.ALPHA_ALLOWED_USER_IDS);
    const alphaAllowedEmails = parseEmailAllowlist(env.ALPHA_ALLOWED_EMAILS);
    const envAlphaAllowlistConfigured =
      alphaAllowedUserIds.size > 0 || alphaAllowedEmails.size > 0;
    const adminAllowedEmails = parseEmailAllowlist(env.ADMIN_ALLOWED_EMAILS);
    const publicSignupEnabled = env.PUBLIC_SIGNUP_ENABLED === "true";
    const principalEmail = principal.email?.trim().toLowerCase();
    const isAdmin =
      adminAllowedEmails.size > 0 &&
      principalEmail !== undefined &&
      adminAllowedEmails.has(principalEmail);

    const isGiftVoucherClaimRoute =
      request.method === "POST" &&
      /^\/v1\/gift-vouchers\/[^/]+\/claim$/.test(url.pathname);

    if (url.pathname.startsWith("/v1/admin/")) {
      if (!isAdmin) {
        throw new ApiProblem(403, "admin_access_required");
      }
    } else if (!isAdmin && !publicSignupEnabled && !isGiftVoucherClaimRoute) {
      if (envAlphaAllowlistConfigured) {
        const allowedById = alphaAllowedUserIds.has(principal.userId);
        const allowedByEmail =
          principalEmail !== undefined &&
          alphaAllowedEmails.has(principalEmail);
        if (!allowedById && !allowedByEmail) {
          const invited = principalEmail
            ? await env.PIPELINE_DB.prepare(
                "SELECT 1 FROM alpha_invites WHERE email = ?"
              )
                .bind(principalEmail)
                .first()
            : null;
          if (!invited) {
            const hasGiftVoucher = await env.PIPELINE_DB.prepare(
              `SELECT 1 FROM gift_vouchers
               WHERE claimed_by_user_id = ? AND status IN ('claimed', 'redeemed')
               LIMIT 1`
            )
              .bind(principal.userId)
              .first();
            if (!hasGiftVoucher) {
              throw new ApiProblem(403, "alpha_access_required");
            }
          }
        }
      } else {
        const hasInvites = await env.PIPELINE_DB.prepare(
          "SELECT 1 FROM alpha_invites LIMIT 1"
        ).first();
        if (hasInvites) {
          const invited = principalEmail
            ? await env.PIPELINE_DB.prepare(
                "SELECT 1 FROM alpha_invites WHERE email = ?"
              )
                .bind(principalEmail)
                .first()
            : null;
          if (!invited) {
            const hasGiftVoucher = await env.PIPELINE_DB.prepare(
              `SELECT 1 FROM gift_vouchers
               WHERE claimed_by_user_id = ? AND status IN ('claimed', 'redeemed')
               LIMIT 1`
            )
              .bind(principal.userId)
              .first();
            if (!hasGiftVoucher) {
              throw new ApiProblem(403, "alpha_access_required");
            }
          }
        }
      }
    }
    const api = createPipelineApi(env, options);
    const response = await route(
      request,
      url,
      principal,
      api,
      envAlphaAllowlistConfigured
    );
    if (response instanceof Response) return addCors(response, cors);
    return addCors(
      Response.json(response.body, { status: response.status }),
      cors
    );
  } catch (error) {
    const publicVoucherMatch = url.pathname.match(
      /^\/v1\/gift-vouchers\/([^/]+)$/
    );
    const isPublicTokenRoute =
      url.pathname.startsWith("/v1/shares/") ||
      url.pathname.startsWith("/v1/gift-orders/") ||
      (request.method === "GET" &&
        publicVoucherMatch !== null &&
        publicVoucherMatch[1] !== "sent" &&
        publicVoucherMatch[1] !== "mine");
    const finalize = (res: Response): Response =>
      addCors(isPublicTokenRoute ? withNoStore(res) : res, cors);
    if (error instanceof AuthenticationError) {
      return finalize(problem(401, "authentication_required"));
    }
    if (error instanceof ApiProblem) {
      return finalize(problem(error.status, error.code, error.details));
    }
    console.error(
      JSON.stringify({
        message: "customer API request failed",
        method: request.method,
        path: url.pathname,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return finalize(problem(500, "internal_error"));
  }
};

const route = async (
  request: Request,
  url: URL,
  principal: Principal,
  api: PipelineApi,
  envAlphaAllowlistConfigured: boolean
): Promise<ApiResponse | Response> => {
  if (request.method === "GET" && url.pathname === "/v1/pipeline-config") {
    return api.getPipelineConfig(principal);
  }

  if (request.method === "GET" && url.pathname === "/v1/admin/books/costs") {
    return api.getAdminBookCosts();
  }

  if (request.method === "GET" && url.pathname === "/v1/admin/alpha-invites") {
    return api.listAdminAlphaInvites(envAlphaAllowlistConfigured);
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/alpha-invites") {
    const body = await readJson<{ email?: unknown; note?: unknown }>(request);
    return api.addAdminAlphaInvite(principal, body);
  }

  const alphaInviteDelete = url.pathname.match(
    /^\/v1\/admin\/alpha-invites\/([^/]+)$/
  );
  if (request.method === "DELETE" && alphaInviteDelete) {
    return api.removeAdminAlphaInvite(decodePathValue(alphaInviteDelete[1]));
  }

  if (request.method === "GET" && url.pathname === "/v1/admin/book-limits") {
    return api.listAdminBookLimits();
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/book-limits") {
    const body = await readJson<{
      email?: unknown;
      maxBooks?: unknown;
      note?: unknown;
    }>(request);
    return api.setAdminBookLimit(principal, body);
  }

  const bookLimitDelete = url.pathname.match(
    /^\/v1\/admin\/book-limits\/([^/]+)$/
  );
  if (request.method === "DELETE" && bookLimitDelete) {
    return api.removeAdminBookLimit(decodePathValue(bookLimitDelete[1]));
  }

  if (request.method === "GET" && url.pathname === "/v1/admin/gift-vouchers") {
    const result = await api.listAdminGiftVouchers();
    return withNoStore(Response.json(result.body, { status: result.status }));
  }

  const adminGiftVoucherRevoke = url.pathname.match(
    /^\/v1\/admin\/gift-vouchers\/([^/]+)\/revoke$/
  );
  if (request.method === "POST" && adminGiftVoucherRevoke) {
    const result = await api.revokeAdminGiftVoucher(
      safePathId(adminGiftVoucherRevoke[1])
    );
    return withNoStore(Response.json(result.body, { status: result.status }));
  }

  if (
    request.method === "POST" &&
    url.pathname === "/v1/gift-vouchers/checkout"
  ) {
    const body = await readJson<{
      pageCount?: unknown;
      currency?: unknown;
      locale?: unknown;
      buyerName?: unknown;
      recipientName?: unknown;
      recipientEmail?: unknown;
      giftMessage?: unknown;
      successUrl?: unknown;
      cancelUrl?: unknown;
    }>(request);
    return api.createGiftVoucherCheckout(
      principal,
      idempotencyKey(request),
      body
    );
  }

  if (request.method === "GET" && url.pathname === "/v1/gift-vouchers/sent") {
    const result = await api.listSentGiftVouchers(principal);
    return withNoStore(Response.json(result.body, { status: result.status }));
  }

  const sentGiftVoucherGet = url.pathname.match(
    /^\/v1\/gift-vouchers\/sent\/([^/]+)$/
  );
  if (request.method === "GET" && sentGiftVoucherGet) {
    const result = await api.getSentGiftVoucher(
      principal,
      safePathId(sentGiftVoucherGet[1])
    );
    return withNoStore(Response.json(result.body, { status: result.status }));
  }

  const sentGiftVoucherResend = url.pathname.match(
    /^\/v1\/gift-vouchers\/sent\/([^/]+)\/resend$/
  );
  if (request.method === "POST" && sentGiftVoucherResend) {
    const result = await api.resendSentGiftVoucherEmail(
      principal,
      safePathId(sentGiftVoucherResend[1])
    );
    return withNoStore(Response.json(result.body, { status: result.status }));
  }

  if (request.method === "GET" && url.pathname === "/v1/gift-vouchers/mine") {
    return api.listMyGiftVouchers(principal);
  }

  const claimGiftVoucher = url.pathname.match(
    /^\/v1\/gift-vouchers\/([^/]+)\/claim$/
  );
  if (request.method === "POST" && claimGiftVoucher) {
    return api.claimGiftVoucher(
      principal,
      decodePathValue(claimGiftVoucher[1])
    );
  }

  if (request.method === "GET" && url.pathname === "/v1/catalog/editions") {
    return { status: 200, body: { ...listLocalEditions() } };
  }

  const uploadContent = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/upload-intents\/([^/]+)\/content$/
  );
  if (request.method === "PUT" && uploadContent) {
    return api
      .acceptLocalUpload(
        principal,
        safePathId(uploadContent[1]),
        safePathId(uploadContent[2]),
        safePathId(uploadContent[3]),
        request
      )
      .then(response =>
        Response.json(response.body, { status: response.status })
      );
  }

  const artifactContent = url.pathname.match(
    /^\/v1\/artifacts\/([^/]+)\/content$/
  );
  if (request.method === "GET" && artifactContent) {
    return api.readLocalArtifact(
      principal,
      decodePathValue(artifactContent[1])
    );
  }

  const uploadRefresh = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/upload-intents\/([^/]+)\/refresh$/
  );
  if (request.method === "POST" && uploadRefresh) {
    await readJson(request);
    return api.refreshUploadIntent(
      principal,
      idempotencyKey(request),
      safePathId(uploadRefresh[1]),
      safePathId(uploadRefresh[2]),
      safePathId(uploadRefresh[3]),
      url.origin
    );
  }

  const photoOrder = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/photo-order$/
  );
  if (request.method === "PATCH" && photoOrder) {
    const body = await readJson<{ photoIds?: string[] }>(request);
    if (
      !Array.isArray(body.photoIds) ||
      body.photoIds.some(id => typeof id !== "string")
    ) {
      throw new ApiProblem(400, "invalid_photo_order");
    }
    return api.updatePhotoOrder(
      principal,
      idempotencyKey(request),
      safePathId(photoOrder[1]),
      safePathId(photoOrder[2]),
      body.photoIds
    );
  }

  if (request.method === "GET" && url.pathname === "/v1/books") {
    return api.listBooks(principal);
  }

  const bookMatch = url.pathname.match(/^\/v1\/books\/([^/]+)$/);
  if (request.method === "PATCH" && bookMatch) {
    const body = await readJson<{
      title?: string | null;
      childName?: string | null;
      childAge?: number | null;
      coverPageId?: string | null;
      coverTemplate?: string | null;
      coverColorMode?: string | null;
      dedicationNote?: string | null;
      dedicationFrom?: string | null;
    }>(request);
    return api.updateBook(
      principal,
      idempotencyKey(request),
      safePathId(bookMatch[1]),
      body
    );
  }

  const bookCheckout = url.pathname.match(/^\/v1\/books\/([^/]+)\/checkout$/);
  if (request.method === "POST" && bookCheckout) {
    const body = await readJson<{
      runId?: string;
      mode?: string;
      successUrl?: string;
      cancelUrl?: string;
      currency?: unknown;
      locale?: unknown;
      marketingConsent?: unknown;
      fbp?: unknown;
      fbc?: unknown;
    }>(request);
    const key =
      request.headers.get("idempotency-key") ??
      `checkout-${crypto.randomUUID()}`;
    return api.createBookCheckout(principal, key, safePathId(bookCheckout[1]), {
      runId: body.runId === undefined ? undefined : safePathId(body.runId),
      mode: body.mode,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
      currency: body.currency,
      locale: body.locale,
      marketingConsent: body.marketingConsent,
      fbp: body.fbp,
      fbc: body.fbc,
      clientUserAgent: request.headers.get("user-agent") ?? undefined,
    });
  }

  const bookOrders = url.pathname.match(/^\/v1\/books\/([^/]+)\/orders$/);
  if (request.method === "GET" && bookOrders) {
    return api.listBookOrders(principal, safePathId(bookOrders[1]));
  }

  const bookShare = url.pathname.match(/^\/v1\/books\/([^/]+)\/share$/);
  if (bookShare) {
    if (request.method === "GET") {
      return api.getBookShare(principal, safePathId(bookShare[1]));
    }
    if (request.method === "POST") {
      const body = await readJson<{ rotate?: unknown }>(request);
      return api.createOrRotateBookShare(principal, safePathId(bookShare[1]), {
        rotate: body.rotate === true,
      });
    }
    if (request.method === "DELETE") {
      return api.revokeBookShare(principal, safePathId(bookShare[1]));
    }
  }

  const bookDraftOrders = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/draft-orders$/
  );
  if (request.method === "POST" && bookDraftOrders) {
    const body = await readJson<{
      runId?: string;
      mode?: string;
      currency?: unknown;
      locale?: unknown;
    }>(request);
    return api.createGiftDraftOrder(
      principal,
      idempotencyKey(request),
      safePathId(bookDraftOrders[1]),
      {
        runId: body.runId === undefined ? undefined : safePathId(body.runId),
        mode: body.mode,
        currency: body.currency,
        locale: body.locale,
      }
    );
  }

  const bookRedeemGift = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/redeem-gift$/
  );
  if (request.method === "POST" && bookRedeemGift) {
    const body = await readJson<{
      voucherId?: unknown;
      mode?: unknown;
      runId?: string;
    }>(request);
    return api.redeemGiftVoucherOnBook(
      principal,
      idempotencyKey(request),
      safePathId(bookRedeemGift[1]),
      {
        voucherId: body.voucherId,
        mode: body.mode,
        runId: body.runId === undefined ? undefined : safePathId(body.runId),
      }
    );
  }

  const bookRuns = url.pathname.match(/^\/v1\/books\/([^/]+)\/runs$/);
  if (request.method === "GET" && bookRuns) {
    return api.listBookRuns(
      principal,
      safePathId(bookRuns[1]),
      url.searchParams.get("lineage") === "live"
    );
  }

  if (request.method === "GET" && url.pathname === "/v1/canonical-references") {
    return api.listCanonicalReferences(
      principal,
      url.searchParams.get("stylePackVersion") ?? undefined
    );
  }

  if (request.method === "POST" && url.pathname === "/v1/books") {
    const body = await readJson<{
      title?: string;
      childName?: string;
      childAge?: number;
    }>(request);
    return api.createBook(principal, idempotencyKey(request), body);
  }

  const runs = url.pathname.match(/^\/v1\/books\/([^/]+)\/runs$/);
  if (request.method === "POST" && runs) {
    const body = await readJson<{
      photos?: Array<{
        contentType: "image/jpeg" | "image/png" | "image/webp";
        byteSize: number;
        sha256: string;
      }>;
      stylePackVersion?: string;
      costCeilingMicros?: number;
    }>(request);
    return api.createBookRun(
      principal,
      idempotencyKey(request),
      safePathId(runs[1]),
      {
        photos: body.photos ?? [],
        stylePackVersion: body.stylePackVersion,
        costCeilingMicros: body.costCeilingMicros,
      }
    );
  }

  const run = url.pathname.match(/^\/v1\/books\/([^/]+)\/runs\/([^/]+)$/);
  if (request.method === "GET" && run) {
    return api.getBookRun(principal, safePathId(run[1]), safePathId(run[2]));
  }

  const runPages = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/pages$/
  );
  if (request.method === "POST" && runPages) {
    const body = await readJson<{
      photos?: Array<{
        contentType: "image/jpeg" | "image/png" | "image/webp";
        byteSize: number;
        sha256: string;
      }>;
    }>(request);
    return api.addBookRunPages(
      principal,
      idempotencyKey(request),
      safePathId(runPages[1]),
      safePathId(runPages[2]),
      {
        photos: body.photos ?? [],
      }
    );
  }

  const pageInclusion = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/pages\/([^/]+)\/inclusion$/
  );
  if (request.method === "PATCH" && pageInclusion) {
    const body = await readJson<{ included?: boolean }>(request);
    if (typeof body?.included !== "boolean") {
      throw new ApiProblem(400, "invalid_page_inclusion");
    }
    return api.setPageInclusion(
      principal,
      idempotencyKey(request),
      safePathId(pageInclusion[1]),
      safePathId(pageInclusion[2]),
      safePathId(pageInclusion[3]),
      body.included
    );
  }

  const printablePdf = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/printable-pdf$/
  );
  if (request.method === "GET" && printablePdf) {
    const rawPaperSize = url.searchParams.get("paperSize");
    return api.downloadPrintablePdf(
      principal,
      safePathId(printablePdf[1]),
      safePathId(printablePdf[2]),
      rawPaperSize === null ? undefined : rawPaperSize
    );
  }

  const start = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/runs\/([^/]+)\/start$/
  );
  if (request.method === "POST" && start) {
    await readJson(request);
    return api.startBookRun(
      principal,
      idempotencyKey(request),
      safePathId(start[1]),
      safePathId(start[2])
    );
  }

  const reviews = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/pages\/([^/]+)\/reviews$/
  );
  if (request.method === "POST" && reviews) {
    const body = await readJson<{
      candidateId?: string;
      decision?: "approved" | "rejected" | "changes_requested";
      notes?: string;
      originalPageId?: string;
    }>(request);
    if (!body.candidateId || !body.decision) {
      throw new ApiProblem(400, "invalid_review");
    }
    if (
      body.originalPageId !== undefined &&
      (typeof body.originalPageId !== "string" || body.decision !== "approved")
    ) {
      throw new ApiProblem(400, "invalid_review");
    }
    return api.reviewCandidate(
      principal,
      idempotencyKey(request),
      safePathId(reviews[1]),
      safePathId(reviews[2]),
      {
        candidateId: safePathId(body.candidateId),
        decision: body.decision,
        notes: body.notes,
        originalPageId:
          body.originalPageId === undefined
            ? undefined
            : safePathId(body.originalPageId),
      }
    );
  }

  const regenerations = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/pages\/([^/]+)\/regenerations$/
  );
  if (request.method === "POST" && regenerations) {
    const body = await readJson<{ costCeilingMicros?: number }>(request);
    return api.regeneratePage(
      principal,
      idempotencyKey(request),
      safePathId(regenerations[1]),
      safePathId(regenerations[2]),
      body.costCeilingMicros
    );
  }

  const photoReplacements = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/pages\/([^/]+)\/photo-replacements$/
  );
  if (request.method === "POST" && photoReplacements) {
    const body = await readJson<{
      contentType?: string;
      byteSize?: number;
      sha256?: string;
    }>(request);
    if (!body.contentType || !body.byteSize || !body.sha256) {
      throw new ApiProblem(400, "invalid_photo_replacement");
    }
    return api.createPhotoReplacement(
      principal,
      idempotencyKey(request),
      safePathId(photoReplacements[1]),
      safePathId(photoReplacements[2]),
      body as {
        contentType: "image/jpeg" | "image/png" | "image/webp";
        byteSize: number;
        sha256: string;
      }
    );
  }

  const canonical = url.pathname.match(
    /^\/v1\/books\/([^/]+)\/candidates\/([^/]+)\/canonical-promotions$/
  );
  if (request.method === "POST" && canonical) {
    const body = await readJson<{
      reviewId?: string;
      stylePackVersion?: string;
    }>(request);
    if (!body.reviewId || !body.stylePackVersion) {
      throw new ApiProblem(400, "invalid_canonical_promotion");
    }
    return api.promoteCanonical(
      principal,
      idempotencyKey(request),
      safePathId(canonical[1]),
      safePathId(canonical[2]),
      {
        reviewId: safePathId(body.reviewId),
        stylePackVersion: safePathId(body.stylePackVersion),
      }
    );
  }

  const artifact = url.pathname.match(/^\/v1\/artifacts\/([^/]+)\/access$/);
  if (request.method === "GET" && artifact) {
    return api.getArtifactAccess(principal, decodePathValue(artifact[1]));
  }

  throw new ApiProblem(404, "route_not_found");
};

const workflowLauncher = (
  env: Pick<Env, "PRODUCTION_BOOK_RUN_WORKFLOW">
): BookRunLauncher => ({
  async start(runId) {
    try {
      await env.PRODUCTION_BOOK_RUN_WORKFLOW.create({
        id: runId,
        params: { runId },
      });
    } catch (error) {
      const status = await (
        await env.PRODUCTION_BOOK_RUN_WORKFLOW.get(runId)
      ).status();
      if (status.status === "unknown") throw error;
    }
  },
});

const readJson = async <
  T extends Record<string, unknown> = Record<string, unknown>,
>(
  request: Request
): Promise<T> => {
  if (!request.body) return {} as T;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new ApiProblem(413, "request_too_large");
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  if (text.trim() === "") return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiProblem(400, "invalid_json");
  }
};

const idempotencyKey = (request: Request): string => {
  const key = request.headers.get("idempotency-key");
  if (!key) throw new ApiProblem(400, "idempotency_key_required");
  return key;
};

const safePathId = (value: string | undefined): string => {
  const decoded = decodePathValue(value);
  if (!/^[a-z0-9][a-z0-9_.-]{0,99}$/.test(decoded) || decoded.includes("..")) {
    throw new ApiProblem(400, "invalid_identifier");
  }
  return decoded;
};

const decodePathValue = (value: string | undefined): string => {
  try {
    return decodeURIComponent(value ?? "");
  } catch {
    throw new ApiProblem(400, "invalid_identifier");
  }
};

const requiredEnv = (
  env: RuntimeEnv,
  name:
    | "R2_ACCESS_KEY_ID"
    | "R2_SECRET_ACCESS_KEY"
    | "R2_ENDPOINT"
    | "R2_BUCKET"
): string => {
  const value = env[name];
  if (typeof value !== "string" || !value) {
    throw new Error(`${String(name)} is required`);
  }
  return value;
};

const problem = (
  status: number,
  code: string,
  details?: Record<string, unknown>
): Response =>
  Response.json(
    {
      type: `/errors/${code}`,
      title: code,
      status,
      code,
      ...(details ?? {}),
    },
    { status }
  );

type RuntimeSecrets = {
  CLERK_JWKS_URL: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  GEMINI_API_KEY?: string;
  IMAGE_PROVIDER?: string;
  GEMINI_IMAGE_MODEL?: string;
  GEMINI_CANDIDATE_COST_MICROS?: string;
  GEMINI_VISION_MODEL?: string;
  GEMINI_STYLE_JUDGE_COST_MICROS?: string;
  PIPELINE_INITIAL_CANDIDATE_COUNT?: string;
  PIPELINE_PAGE_CONCURRENCY?: string;
  LOCAL_CUSTOMER_API?: string;
  PRINTABLE_PDF_ENABLED?: string;
  MIN_PHOTOS_PER_RUN?: string;
  MAX_PHOTOS_PER_RUN?: string;
  ALPHA_ALLOWED_USER_IDS?: string;
  ALPHA_ALLOWED_EMAILS?: string;
  ADMIN_ALLOWED_EMAILS?: string;
  MAX_BOOKS_PER_USER?: string;
  PUBLIC_SIGNUP_ENABLED?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  APP_BASE_URL?: string;
  META_PIXEL_ID?: string;
  META_CAPI_ACCESS_TOKEN?: string;
  EMAIL?: SendEmail;
  EMAIL_FROM?: string;
};

export type RuntimeEnv = Omit<Env, "EMAIL" | "EMAIL_FROM"> & RuntimeSecrets;

const parsePositiveInteger = (value: string | undefined): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

const parseAllowlist = (value: string | undefined): Set<string> =>
  new Set(
    (value ?? "")
      .split(",")
      .map(entry => entry.trim())
      .filter(entry => entry.length > 0)
  );

const parseEmailAllowlist = (value: string | undefined): Set<string> =>
  new Set(
    (value ?? "")
      .split(",")
      .map(entry => entry.trim().toLowerCase())
      .filter(entry => entry.length > 0)
  );
