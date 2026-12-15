import {
  isCoverColorMode,
  isCoverTemplateId,
  type CoverColorMode,
  type CoverTemplateId,
} from "@pictobook/shared/covers";
import { objectKeys } from "../domain/objectKeys.js";
import { resolveImageModelForStylePack } from "../domain/stylePacks.js";
import type { BookRunKind } from "../domain/records.js";
import {
  DEFAULT_INITIAL_CANDIDATE_COUNT,
  MAX_INITIAL_CANDIDATE_COUNT,
  MAX_REPAIR_ROUNDS,
  MIN_INITIAL_CANDIDATE_COUNT,
  REPAIR_CANDIDATE_COUNT,
  maximumCandidateCount,
  maximumPageCostMicros,
} from "../domain/generationPolicy.js";
import { R2ArtifactStore } from "../storage/r2ArtifactStore.js";
import {
  createPrintablePdf,
  DEFAULT_PAPER_SIZE,
  normalizePaperSize,
  PrintablePdfError,
  type PaperSize,
} from "./printablePdf.js";
import { sha256Hex, type Principal } from "./auth.js";
import {
  BASE_INCLUDED_PAGES,
  BASE_PRICE_CENTS,
  DEFAULT_CHECKOUT_CURRENCY,
  DEFAULT_CHECKOUT_LOCALE,
  EXTRA_PAGE_CENTS,
  MAX_BOOK_PAGES,
  calculateBookPriceCents,
  calculateRegenerationLimit,
  normalizeCheckoutCurrency,
  normalizeCheckoutLocale,
  type CheckoutCurrency,
  type CheckoutLocale,
} from "./pricing.js";
import type { ArtifactSigner, SignedArtifactRequest } from "./r2Presigner.js";
import { updatePhotoOrder as persistPhotoOrder } from "./photoOrderOperation.js";
import {
  sanitizeMetaIdentifier,
  sanitizeMetaUserAgent,
  type MetaCapiClient,
} from "./metaCapi.js";
import type {
  CreateCheckoutSessionResult,
  StripeCheckoutLineItem,
  StripeClient,
  StripeWebhookEvent,
} from "./stripe.js";
import {
  d1UploadIntentRefreshStore,
  refreshLocalUploadIntent,
  UploadIntentRefreshError,
} from "./uploadIntentRefresh.js";
import {
  computeBookVersionHash,
  countQueuedPhotosForPrimaryRun,
  generateUrlSafeToken,
  resolveLiveBookPreview,
  type LiveBookPreviewPage,
} from "./bookVersion.js";
import {
  GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_MAX,
  GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_WINDOW_MS,
  generateVoucherCode,
  generateVoucherToken,
  normalizeVoucherLookup,
  validateGiftVoucherPageCount,
  validateOptionalGiftEmail,
  validateOptionalGiftText,
  type GiftVoucherStatus,
} from "./giftVouchers.js";
import {
  renderBuyerGiftConfirmationEmail,
  renderRecipientGiftEmail,
  sanitizeEmailError,
  type EmailClient,
} from "./email.js";

const SCHEMA_VERSION = "2026-11-10";
const UPLOAD_EXPIRY_SECONDS = 15 * 60;
const DOWNLOAD_EXPIRY_SECONDS = 5 * 60;
const GIFT_CHECKOUT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
const GIFT_VOUCHER_RESEND_MAX = 3;
const GIFT_VOUCHER_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_PHOTOS = 30;
export const MIN_PHOTOS = 5;
// Per-run page count is a product/pricing rule, not a safety limit; MAX_PHOTOS
// is the hard ceiling that validatePhotos enforces regardless of configuration.
export const MAX_PHOTOS_PER_RUN = 30;
export const PREVIEW_PAGE_COUNT = BASE_INCLUDED_PAGES;
export { MAX_BOOK_PAGES };

export type OrderMode = "preview_only" | "full_book";
export type OrderStatus = "pending" | "paid" | "failed" | "refunded";

export type OrderSummary = {
  orderId: string;
  mode: OrderMode;
  status: OrderStatus;
  paidPageCount: number;
  totalCents: number;
  currency: string;
  remainderRunId: string | null;
  paidAt: string | null;
};

export type ApiResponse = { status: number; body: Record<string, unknown> };

export type LatestRunSummary = {
  runId: string;
  status: string;
  totalPageCount: number;
  includedPageCount: number;
  readyPageCount: number;
  humanApprovedPageCount: number;
  reviewComplete: boolean;
  uploadExpired: boolean;
  createdAt: string;
  completedAt: string | null;
};

export type BookRunLauncher = { start(runId: string): Promise<void> };
export type GenerationProviderConfig = {
  provider: "mock" | "gemini";
  model: string;
  styleJudgeModel: string;
  candidateCostMicros: number;
  styleJudgeCostMicros: number;
  initialCandidateCount: number;
  apiKeyConfigured: boolean;
};

export class ApiProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message = code,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiProblem";
  }
}

type PhotoUploadInput = {
  contentType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  sha256: string;
};

type UploadIntentRow = {
  upload_intent_id: string;
  book_id: string;
  run_id: string;
  photo_id: string;
  artifact_id: string;
  object_key: string;
  content_type: string;
  byte_size: number;
  sha256: string;
  expires_at: string;
  completed_at: string | null;
  created_at: string;
};

type GiftVoucherRow = {
  voucher_id: string;
  buyer_user_id: string;
  voucher_token: string;
  voucher_code: string;
  status: GiftVoucherStatus;
  page_count: number;
  base_included_pages: number;
  base_cents: number;
  extra_page_cents: number;
  total_cents: number;
  currency: CheckoutCurrency;
  locale: CheckoutLocale;
  buyer_name: string | null;
  buyer_email: string | null;
  recipient_name: string | null;
  recipient_email: string | null;
  gift_message: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  buyer_email_sent_at: string | null;
  recipient_email_sent_at: string | null;
  recipient_email_resend_count: number;
  recipient_email_last_error: string | null;
  claimed_by_user_id: string | null;
  claimed_at: string | null;
  redeemed_book_id: string | null;
  redeemed_order_id: string | null;
  redeemed_at: string | null;
  created_at: string;
  updated_at: string;
};

export class PipelineApi {
  private readonly artifacts: R2ArtifactStore;

  constructor(
    private readonly database: D1Database,
    private readonly bucket: R2Bucket,
    private readonly signer: ArtifactSigner,
    private readonly launcher: BookRunLauncher,
    private readonly now: () => Date = () => new Date(),
    private readonly generation: GenerationProviderConfig = {
      provider: "mock",
      model: "mock-coloring-page-v1",
      styleJudgeModel: "mock-style-v1",
      candidateCostMicros: 1000,
      styleJudgeCostMicros: 0,
      initialCandidateCount: DEFAULT_INITIAL_CANDIDATE_COUNT,
      apiKeyConfigured: false,
    },
    private readonly localCustomerApi = false,
    private readonly minPhotosPerRun = MIN_PHOTOS,
    private readonly maxPhotosPerRun = MAX_PHOTOS_PER_RUN,
    private readonly printablePdfEnabled = false,
    private readonly maxBooksPerUser: number | null = null,
    private readonly stripe: StripeClient | null = null,
    private readonly appBaseUrl = "https://studio.pictobook.app",
    private readonly emailClient: EmailClient | null = null,
    private readonly metaCapi: MetaCapiClient | null = null
  ) {
    this.artifacts = new R2ArtifactStore(bucket, database);
  }

  async getPipelineConfig(principal?: Principal): Promise<ApiResponse> {
    const maxCandidatesPerPage = maximumCandidateCount(
      this.generation.initialCandidateCount
    );
    const maxBooksPerUser = await this.resolveMaxBooksPerUser(principal);
    return {
      status: 200,
      body: {
        provider: this.generation.provider,
        model: this.generation.model,
        styleJudgeModel: this.generation.styleJudgeModel,
        initialCandidateCount: this.generation.initialCandidateCount,
        repairCandidateCount: REPAIR_CANDIDATE_COUNT,
        maxRepairRounds: MAX_REPAIR_ROUNDS,
        maxCandidatesPerPage,
        maxCostPerPageMicros: this.maximumCostPerPageMicros(),
        minPhotosPerRun: this.minPhotosPerRun,
        maxPhotosPerRun: this.maxPhotosPerRun,
        previewPageCount: PREVIEW_PAGE_COUNT,
        maxBookPages: MAX_BOOK_PAGES,
        basePriceCents: BASE_PRICE_CENTS,
        extraPageCents: EXTRA_PAGE_CENTS,
        maxBooksPerUser,
      },
    };
  }

  private async resolveMaxBooksPerUser(
    principal?: Principal
  ): Promise<number | null> {
    let baseLimit: number | null = this.maxBooksPerUser;
    const email = principal?.email?.trim().toLowerCase();
    if (email) {
      const override = await this.database
        .prepare(`SELECT max_books FROM user_book_limits WHERE email = ?`)
        .bind(email)
        .first<{ max_books: number }>();
      if (
        override &&
        typeof override.max_books === "number" &&
        Number.isInteger(override.max_books) &&
        override.max_books >= 1
      ) {
        baseLimit = override.max_books;
      }
    }
    if (baseLimit === null) {
      return null;
    }
    if (principal?.userId) {
      const giftBonus = await this.database
        .prepare(
          `SELECT count(*) AS count
           FROM gift_vouchers
           WHERE claimed_by_user_id = ? AND status = 'claimed'`
        )
        .bind(principal.userId)
        .first<{ count: number }>();
      const bonus = Number(giftBonus?.count ?? 0);
      if (bonus > 0) {
        return baseLimit + bonus;
      }
    }
    return baseLimit;
  }

  async getAdminBookCosts(): Promise<ApiResponse> {
    const [booksResult, runsResult, attemptsResult] = await Promise.all([
      this.database
        .prepare(
          `SELECT book_id, title, child_name, owner_id, created_at
           FROM books
           ORDER BY created_at DESC, rowid DESC`
        )
        .all<{
          book_id: string;
          title: string | null;
          child_name: string | null;
          owner_id: string;
          created_at: string;
        }>(),
      this.database
        .prepare(
          `SELECT r.run_id,
                  r.book_id,
                  r.status,
                  CASE
                    WHEN r.run_kind <> 'primary' THEN r.run_kind
                    ELSE coalesce(reg.kind, r.run_kind)
                  END AS regeneration_kind,
                  r.cost_spent_micros,
                  r.cost_ceiling_micros,
                  r.created_at,
                  r.completed_at,
                  (SELECT count(*) FROM pages p WHERE p.run_id = r.run_id) AS page_count
           FROM book_runs r
           LEFT JOIN book_run_regenerations reg ON reg.new_run_id = r.run_id
           ORDER BY r.created_at DESC, r.rowid DESC`
        )
        .all<{
          run_id: string;
          book_id: string;
          status: string;
          regeneration_kind: BookRunKind;
          cost_spent_micros: number;
          cost_ceiling_micros: number;
          created_at: string;
          completed_at: string | null;
          page_count: number;
        }>(),
      this.database
        .prepare(
          `SELECT run_id,
                  model,
                  count(*) AS attempts,
                  coalesce(sum(coalesce(actual_cost_micros, 0)), 0) AS cost_micros,
                  count(usage_cost_micros) AS usage_recorded_attempts,
                  sum(usage_cost_micros) AS usage_cost_micros,
                  coalesce(sum(coalesce(input_tokens, 0)), 0) AS input_tokens,
                  coalesce(sum(coalesce(output_tokens, 0)), 0) AS output_tokens,
                  coalesce(sum(coalesce(thinking_tokens, 0)), 0) AS thinking_tokens,
                  sum(latency_ms) AS latency_sum_ms,
                  count(latency_ms) AS latency_count
           FROM provider_attempts
           GROUP BY run_id, model
           ORDER BY cost_micros DESC, coalesce(usage_cost_micros, 0) DESC, model ASC`
        )
        .all<{
          run_id: string;
          model: string;
          attempts: number;
          cost_micros: number;
          usage_recorded_attempts: number;
          usage_cost_micros: number | null;
          input_tokens: number;
          output_tokens: number;
          thinking_tokens: number;
          latency_sum_ms: number | null;
          latency_count: number;
        }>(),
    ]);

    const attemptsByRunId = new Map<
      string,
      Array<{
        model: string;
        attempts: number;
        costMicros: number;
        usageCostMicros: number | null;
        inputTokens: number;
        outputTokens: number;
        thinkingTokens: number;
      }>
    >();
    const usageCostByRunId = new Map<string, number>();
    const summaryByModelMap = new Map<
      string,
      {
        model: string;
        attempts: number;
        costMicros: number;
        usageCostMicros: number | null;
        inputTokens: number;
        outputTokens: number;
        thinkingTokens: number;
        latencySumMs: number;
        latencyCount: number;
      }
    >();
    let totalAttempts = 0;
    let usageRecordedAttempts = 0;
    let totalUsageCostMicrosSum = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalThinkingTokens = 0;

    for (const row of attemptsResult.results) {
      const attempts = Number(row.attempts);
      const costMicros = Number(row.cost_micros);
      const rowUsageRecorded = Number(row.usage_recorded_attempts);
      const rowUsageCostMicros =
        rowUsageRecorded > 0 && row.usage_cost_micros !== null
          ? Number(row.usage_cost_micros)
          : null;
      const inputTokens = Number(row.input_tokens);
      const outputTokens = Number(row.output_tokens);
      const thinkingTokens = Number(row.thinking_tokens);
      const latencySumMs =
        row.latency_sum_ms !== null ? Number(row.latency_sum_ms) : 0;
      const latencyCount = Number(row.latency_count);

      totalAttempts += attempts;
      usageRecordedAttempts += rowUsageRecorded;
      if (rowUsageCostMicros !== null) {
        totalUsageCostMicrosSum += rowUsageCostMicros;
        usageCostByRunId.set(
          row.run_id,
          (usageCostByRunId.get(row.run_id) ?? 0) + rowUsageCostMicros
        );
      }
      totalInputTokens += inputTokens;
      totalOutputTokens += outputTokens;
      totalThinkingTokens += thinkingTokens;

      const runModels = attemptsByRunId.get(row.run_id) ?? [];
      runModels.push({
        model: row.model,
        attempts,
        costMicros,
        usageCostMicros: rowUsageCostMicros,
        inputTokens,
        outputTokens,
        thinkingTokens,
      });
      attemptsByRunId.set(row.run_id, runModels);

      const existing = summaryByModelMap.get(row.model);
      if (existing) {
        existing.attempts += attempts;
        existing.costMicros += costMicros;
        if (rowUsageCostMicros !== null) {
          existing.usageCostMicros =
            (existing.usageCostMicros ?? 0) + rowUsageCostMicros;
        }
        existing.inputTokens += inputTokens;
        existing.outputTokens += outputTokens;
        existing.thinkingTokens += thinkingTokens;
        existing.latencySumMs += latencySumMs;
        existing.latencyCount += latencyCount;
      } else {
        summaryByModelMap.set(row.model, {
          model: row.model,
          attempts,
          costMicros,
          usageCostMicros: rowUsageCostMicros,
          inputTokens,
          outputTokens,
          thinkingTokens,
          latencySumMs,
          latencyCount,
        });
      }
    }

    const runsByBookId = new Map<
      string,
      Array<{
        runId: string;
        status: string;
        regenerationKind: BookRunKind;
        costSpentMicros: number;
        costCeilingMicros: number;
        usageCostMicros: number | null;
        createdAt: string;
        completedAt: string | null;
        attemptsByModel: Array<{
          model: string;
          attempts: number;
          costMicros: number;
          usageCostMicros: number | null;
          inputTokens: number;
          outputTokens: number;
          thinkingTokens: number;
        }>;
      }>
    >();
    const pageCountByBookId = new Map<string, number>();
    const costByBookId = new Map<string, number>();
    const usageCostByBookId = new Map<string, number>();

    for (const row of runsResult.results) {
      const costSpentMicros = Number(row.cost_spent_micros);
      const costCeilingMicros = Number(row.cost_ceiling_micros);
      const pageCount = Number(row.page_count);
      const runUsageCostMicros = usageCostByRunId.has(row.run_id)
        ? usageCostByRunId.get(row.run_id)!
        : null;

      const bookRuns = runsByBookId.get(row.book_id) ?? [];
      bookRuns.push({
        runId: row.run_id,
        status: row.status,
        regenerationKind: row.regeneration_kind,
        costSpentMicros,
        costCeilingMicros,
        usageCostMicros: runUsageCostMicros,
        createdAt: row.created_at,
        completedAt: row.completed_at,
        attemptsByModel: attemptsByRunId.get(row.run_id) ?? [],
      });
      runsByBookId.set(row.book_id, bookRuns);

      pageCountByBookId.set(
        row.book_id,
        (pageCountByBookId.get(row.book_id) ?? 0) + pageCount
      );
      costByBookId.set(
        row.book_id,
        (costByBookId.get(row.book_id) ?? 0) + costSpentMicros
      );
      if (runUsageCostMicros !== null) {
        usageCostByBookId.set(
          row.book_id,
          (usageCostByBookId.get(row.book_id) ?? 0) + runUsageCostMicros
        );
      }
    }

    let totalCostMicros = 0;
    const books = booksResult.results.map(book => {
      const runs = runsByBookId.get(book.book_id) ?? [];
      const bookCostMicros = costByBookId.get(book.book_id) ?? 0;
      const bookUsageCostMicros = usageCostByBookId.has(book.book_id)
        ? usageCostByBookId.get(book.book_id)!
        : null;
      totalCostMicros += bookCostMicros;
      return {
        bookId: book.book_id,
        title: book.title,
        childName: book.child_name,
        ownerId: book.owner_id,
        createdAt: book.created_at,
        runCount: runs.length,
        pageCount: pageCountByBookId.get(book.book_id) ?? 0,
        totalCostMicros: bookCostMicros,
        totalUsageCostMicros: bookUsageCostMicros,
        runs,
      };
    });

    const byModel = Array.from(summaryByModelMap.values())
      .map(entry => ({
        model: entry.model,
        attempts: entry.attempts,
        costMicros: entry.costMicros,
        usageCostMicros: entry.usageCostMicros,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
        thinkingTokens: entry.thinkingTokens,
        avgLatencyMs:
          entry.latencyCount > 0
            ? Math.round(entry.latencySumMs / entry.latencyCount)
            : null,
      }))
      .sort(
        (a, b) =>
          b.costMicros - a.costMicros ||
          (b.usageCostMicros ?? 0) - (a.usageCostMicros ?? 0) ||
          a.model.localeCompare(b.model)
      );

    return {
      status: 200,
      body: {
        costBasis:
          usageRecordedAttempts > 0
            ? "usage_and_estimates"
            : "configured_estimates",
        summary: {
          totalBooks: books.length,
          totalRuns: runsResult.results.length,
          totalCostMicros,
          totalUsageCostMicros:
            usageRecordedAttempts > 0 ? totalUsageCostMicrosSum : null,
          totalAttempts,
          usageRecordedAttempts,
          totalInputTokens,
          totalOutputTokens,
          totalThinkingTokens,
          byModel,
        },
        books,
      },
    };
  }

  async listAdminAlphaInvites(
    envAllowlistConfigured: boolean
  ): Promise<ApiResponse> {
    const result = await this.database
      .prepare(
        `SELECT email, note, invited_by, created_at
         FROM alpha_invites
         ORDER BY created_at DESC, rowid DESC`
      )
      .all<{
        email: string;
        note: string | null;
        invited_by: string;
        created_at: string;
      }>();

    return {
      status: 200,
      body: {
        invites: result.results.map(row => ({
          email: row.email,
          note: row.note,
          invitedBy: row.invited_by,
          createdAt: row.created_at,
        })),
        envAllowlistConfigured,
      },
    };
  }

  async addAdminAlphaInvite(
    principal: Principal,
    input: { email?: unknown; note?: unknown }
  ): Promise<ApiResponse> {
    const email = normalizeInviteEmail(input.email);
    const note = normalizeInviteNote(input.note);
    const invitedBy = principal.email?.trim().toLowerCase() || principal.userId;
    const createdAt = this.isoNow();

    await this.database
      .prepare(
        `INSERT INTO alpha_invites (email, note, invited_by, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           note = excluded.note,
           invited_by = excluded.invited_by,
           created_at = excluded.created_at`
      )
      .bind(email, note, invitedBy, createdAt)
      .run();

    return {
      status: 201,
      body: {
        invite: {
          email,
          note,
          invitedBy,
          createdAt,
        },
      },
    };
  }

  async removeAdminAlphaInvite(rawEmail: string): Promise<ApiResponse> {
    const email = rawEmail.trim().toLowerCase();
    if (!email) {
      throw new ApiProblem(404, "invite_not_found");
    }
    const result = await this.database
      .prepare(`DELETE FROM alpha_invites WHERE email = ?`)
      .bind(email)
      .run();
    if ((result.meta.changes ?? 0) === 0) {
      throw new ApiProblem(404, "invite_not_found");
    }
    return {
      status: 200,
      body: {
        deleted: true,
        email,
      },
    };
  }

  async listAdminBookLimits(): Promise<ApiResponse> {
    const result = await this.database
      .prepare(
        `SELECT email, max_books, note, updated_by, created_at, updated_at
         FROM user_book_limits
         ORDER BY updated_at DESC, rowid DESC`
      )
      .all<{
        email: string;
        max_books: number;
        note: string | null;
        updated_by: string;
        created_at: string;
        updated_at: string;
      }>();

    return {
      status: 200,
      body: {
        defaultMaxBooksPerUser: this.maxBooksPerUser,
        limits: result.results.map(row => ({
          email: row.email,
          maxBooks: row.max_books,
          note: row.note,
          updatedBy: row.updated_by,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        })),
      },
    };
  }

  async setAdminBookLimit(
    principal: Principal,
    input: { email?: unknown; maxBooks?: unknown; note?: unknown }
  ): Promise<ApiResponse> {
    const email = normalizeInviteEmail(input.email);
    const maxBooks = normalizeMaxBooks(input.maxBooks);
    const note = normalizeInviteNote(input.note);
    const updatedBy = principal.email?.trim().toLowerCase() || principal.userId;
    const now = this.isoNow();

    await this.database
      .prepare(
        `INSERT INTO user_book_limits
           (email, max_books, note, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           max_books = excluded.max_books,
           note = excluded.note,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .bind(email, maxBooks, note, updatedBy, now, now)
      .run();

    const saved = await this.database
      .prepare(
        `SELECT email, max_books, note, updated_by, created_at, updated_at
         FROM user_book_limits
         WHERE email = ?`
      )
      .bind(email)
      .first<{
        email: string;
        max_books: number;
        note: string | null;
        updated_by: string;
        created_at: string;
        updated_at: string;
      }>();

    return {
      status: 201,
      body: {
        limit: {
          email: saved?.email ?? email,
          maxBooks: saved?.max_books ?? maxBooks,
          note: saved?.note ?? note,
          updatedBy: saved?.updated_by ?? updatedBy,
          createdAt: saved?.created_at ?? now,
          updatedAt: saved?.updated_at ?? now,
        },
      },
    };
  }

  async removeAdminBookLimit(rawEmail: string): Promise<ApiResponse> {
    const email = rawEmail.trim().toLowerCase();
    if (!email) {
      throw new ApiProblem(404, "book_limit_not_found");
    }
    const result = await this.database
      .prepare(`DELETE FROM user_book_limits WHERE email = ?`)
      .bind(email)
      .run();
    if ((result.meta.changes ?? 0) === 0) {
      throw new ApiProblem(404, "book_limit_not_found");
    }
    return {
      status: 200,
      body: {
        deleted: true,
        email,
      },
    };
  }

  createBook(
    principal: Principal,
    key: string,
    input: {
      title?: string | null;
      childName?: string | null;
      childAge?: number | null;
    } = {}
  ): Promise<ApiResponse> {
    return this.mutate(principal, key, "create_book", async stable => {
      const normalized = normalizeBookPersonalization(input);
      const effectiveMaxBooks = await this.resolveMaxBooksPerUser(principal);
      if (effectiveMaxBooks !== null) {
        const existing = await this.database
          .prepare(
            `SELECT count(*) AS count
             FROM books b
             WHERE b.owner_id = ?
               AND b.status <> 'cancelled'
               AND NOT EXISTS (
                 SELECT 1 FROM orders o
                 WHERE o.book_id = b.book_id AND o.status = 'paid'
               )`
          )
          .bind(principal.userId)
          .first<{ count: number }>();
        if ((existing?.count ?? 0) >= effectiveMaxBooks) {
          throw new ApiProblem(403, "book_limit_reached");
        }
      }
      const bookId = `book-${stable}`;
      const now = this.isoNow();
      await this.database
        .prepare(
          `INSERT INTO books
             (book_id, owner_id, status, title, child_name, child_age, created_at, updated_at)
           VALUES (?, ?, 'draft', ?, ?, ?, ?, ?) ON CONFLICT(book_id) DO NOTHING`
        )
        .bind(
          bookId,
          principal.userId,
          normalized.title ?? null,
          normalized.childName ?? null,
          normalized.childAge ?? null,
          now,
          now
        )
        .run();
      return { status: 201, body: { bookId, status: "draft" } };
    });
  }

  updateBook(
    principal: Principal,
    key: string,
    bookId: string,
    input: BookPersonalizationInput
  ): Promise<ApiResponse> {
    return this.mutate(principal, key, `update_book:${bookId}`, async () => {
      const existing = await this.database
        .prepare(
          `SELECT book_id, status, title, child_name, child_age,
                  cover_page_id, cover_template, cover_color_mode,
                  dedication_note, dedication_from
           FROM books WHERE book_id = ? AND owner_id = ?`
        )
        .bind(bookId, principal.userId)
        .first<{
          book_id: string;
          status: string;
          title: string | null;
          child_name: string | null;
          child_age: number | null;
          cover_page_id: string | null;
          cover_template: string | null;
          cover_color_mode: string | null;
          dedication_note: string | null;
          dedication_from: string | null;
        }>();
      if (!existing) throw new ApiProblem(404, "book_not_found");
      const normalized = normalizeBookPersonalization(input);
      const nextTitle =
        normalized.title !== undefined ? normalized.title : existing.title;
      const nextChildName =
        normalized.childName !== undefined
          ? normalized.childName
          : existing.child_name;
      const nextChildAge =
        normalized.childAge !== undefined
          ? normalized.childAge
          : existing.child_age;
      const nextCoverPageId =
        normalized.coverPageId !== undefined
          ? normalized.coverPageId
          : existing.cover_page_id;
      const nextCoverTemplate =
        normalized.coverTemplate !== undefined
          ? normalized.coverTemplate
          : existing.cover_template;
      const nextCoverColorMode =
        normalized.coverColorMode !== undefined
          ? normalized.coverColorMode
          : existing.cover_color_mode;
      const nextDedicationNote =
        normalized.dedicationNote !== undefined
          ? normalized.dedicationNote
          : existing.dedication_note;
      const nextDedicationFrom =
        normalized.dedicationFrom !== undefined
          ? normalized.dedicationFrom
          : existing.dedication_from;
      const now = this.isoNow();
      await this.database
        .prepare(
          `UPDATE books
           SET title            = ?,
               child_name       = ?,
               child_age        = ?,
               cover_page_id    = ?,
               cover_template   = ?,
               cover_color_mode = ?,
               dedication_note  = ?,
               dedication_from  = ?,
               updated_at       = ?
           WHERE book_id = ? AND owner_id = ?`
        )
        .bind(
          nextTitle,
          nextChildName,
          nextChildAge,
          nextCoverPageId,
          nextCoverTemplate,
          nextCoverColorMode,
          nextDedicationNote,
          nextDedicationFrom,
          now,
          bookId,
          principal.userId
        )
        .run();
      return {
        status: 200,
        body: {
          bookId: existing.book_id,
          status: existing.status,
          title: nextTitle,
          childName: nextChildName,
          childAge: nextChildAge,
          coverPageId: nextCoverPageId,
          coverTemplate: nextCoverTemplate,
          coverColorMode: nextCoverColorMode,
          dedicationNote: nextDedicationNote,
          dedicationFrom: nextDedicationFrom,
        },
      };
    });
  }

  async listBooks(principal: Principal): Promise<ApiResponse> {
    const nowIso = this.isoNow();
    const [result, lineageResult, queuedResult, ordersResult] =
      await Promise.all([
        this.database
          .prepare(
            `SELECT b.book_id, b.status, b.title, b.child_name, b.child_age,
                  b.cover_page_id, b.cover_template, b.cover_color_mode,
                  b.dedication_note, b.dedication_from,
                  b.created_at, b.updated_at,
                  (SELECT count(*) FROM book_runs r WHERE r.book_id = b.book_id) AS run_count
           FROM books b WHERE b.owner_id = ? ORDER BY b.updated_at DESC LIMIT 100`
          )
          .bind(principal.userId)
          .all<{
            book_id: string;
            status: string;
            title: string | null;
            child_name: string | null;
            child_age: number | null;
            cover_page_id: string | null;
            cover_template: string | null;
            cover_color_mode: string | null;
            dedication_note: string | null;
            dedication_from: string | null;
            created_at: string;
            updated_at: string;
            run_count: number;
          }>(),
        this.database
          .prepare(
            `WITH owner_books AS (
             SELECT book_id
             FROM books
             WHERE owner_id = ?1
             ORDER BY updated_at DESC
             LIMIT 100
           ),
           ranked_primary_runs AS (
             SELECT r.run_id,
                    r.book_id,
                    r.status,
                    r.created_at,
                    r.completed_at,
                    r.rowid AS run_order,
                    ROW_NUMBER() OVER (
                      PARTITION BY r.book_id
                      ORDER BY r.created_at DESC, r.rowid DESC
                    ) AS rn
             FROM book_runs r
             WHERE r.book_id IN (SELECT book_id FROM owner_books)
               AND r.run_kind = 'primary'
               AND NOT EXISTS (
                 SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
               )
           ),
           latest_primary_runs AS (
             SELECT run_id, book_id, status, created_at, completed_at, run_order
             FROM ranked_primary_runs
             WHERE rn = 1
           ),
           eligible_runs AS (
             SELECT lp.run_id,
                    lp.book_id,
                    lp.status,
                    lp.created_at,
                    lp.completed_at,
                    lp.run_order,
                    NULL AS source_page_id,
                    NULL AS source_run_id,
                    1 AS is_primary,
                    1 AS is_slot_root,
                    EXISTS (
                      SELECT 1
                      FROM upload_intents ui
                      JOIN photos up ON up.photo_id = ui.photo_id
                      WHERE ui.run_id = lp.run_id
                        AND up.source_artifact_id IS NULL
                        AND ui.expires_at <= ?2
                    ) AS upload_expired
             FROM latest_primary_runs lp
             UNION ALL
             SELECT r.run_id,
                    r.book_id,
                    r.status,
                    r.created_at,
                    r.completed_at,
                    r.rowid AS run_order,
                    NULL AS source_page_id,
                    NULL AS source_run_id,
                    0 AS is_primary,
                    1 AS is_slot_root,
                    0 AS upload_expired
             FROM book_runs r
             JOIN latest_primary_runs lp ON lp.run_id = r.parent_run_id
             WHERE r.run_kind = 'page_addition'
               AND NOT EXISTS (
                 SELECT 1
                 FROM upload_intents ui
                 JOIN photos up ON up.photo_id = ui.photo_id
                 WHERE ui.run_id = r.run_id
                   AND up.source_artifact_id IS NULL
                   AND ui.expires_at <= ?2
               )
             UNION ALL
             SELECT r.run_id,
                    r.book_id,
                    r.status,
                    r.created_at,
                    r.completed_at,
                    r.rowid AS run_order,
                    l.source_page_id,
                    l.source_run_id,
                    0 AS is_primary,
                    0 AS is_slot_root,
                    0 AS upload_expired
             FROM book_runs r
             JOIN latest_primary_runs lp ON lp.book_id = r.book_id
             JOIN book_run_regenerations l ON l.new_run_id = r.run_id
             WHERE NOT EXISTS (
               SELECT 1
               FROM upload_intents ui
               JOIN photos up ON up.photo_id = ui.photo_id
               WHERE ui.run_id = r.run_id
                 AND up.source_artifact_id IS NULL
                 AND ui.expires_at <= ?2
             )
           )
           SELECT r.book_id,
                  r.run_id,
                  r.status,
                  r.created_at,
                  r.completed_at,
                  r.is_primary,
                  r.is_slot_root,
                  r.upload_expired,
                  r.source_page_id,
                  r.source_run_id,
                  p.page_id,
                  p.included,
                  p.state,
                  p.approval_source
           FROM eligible_runs r
           LEFT JOIN pages p ON p.run_id = r.run_id
           ORDER BY r.created_at DESC, r.run_order ASC`
          )
          .bind(principal.userId, nowIso)
          .all<BookLatestRunLineageRow>(),
        this.database
          .prepare(
            `WITH owner_books AS (
               SELECT book_id
               FROM books
               WHERE owner_id = ?1
               ORDER BY updated_at DESC
               LIMIT 100
             ),
             ranked_primary_runs AS (
               SELECT r.run_id,
                      r.book_id,
                      ROW_NUMBER() OVER (
                        PARTITION BY r.book_id
                        ORDER BY r.created_at DESC, r.rowid DESC
                      ) AS rn
               FROM book_runs r
               WHERE r.book_id IN (SELECT book_id FROM owner_books)
                 AND r.run_kind = 'primary'
                 AND NOT EXISTS (
                   SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
                 )
             )
             SELECT lp.book_id, count(*) AS queued_photo_count
             FROM ranked_primary_runs lp
             JOIN photos ph ON ph.run_id = lp.run_id
             WHERE lp.rn = 1
               AND ph.source_artifact_id IS NOT NULL
               AND NOT EXISTS (
                 SELECT 1 FROM pages p
                 WHERE p.run_id = ph.run_id AND p.photo_id = ph.photo_id
               )
               AND NOT EXISTS (
                 SELECT 1
                 FROM book_runs cr
                 JOIN photos cph ON cph.run_id = cr.run_id
                 WHERE cr.parent_run_id = ph.run_id
                   AND cr.run_kind = 'page_addition'
                   AND cph.source_artifact_id = ph.source_artifact_id
               )
             GROUP BY lp.book_id`
          )
          .bind(principal.userId)
          .all<{ book_id: string; queued_photo_count: number }>(),
        this.database
          .prepare(
            `SELECT o.order_id, o.book_id, o.mode, o.status, o.paid_page_count,
                    o.total_cents, o.currency, o.remainder_run_id, o.paid_at
             FROM orders o
             JOIN books b ON b.book_id = o.book_id
             WHERE b.owner_id = ?1
               AND o.status IN ('paid', 'pending')
             ORDER BY CASE o.status WHEN 'paid' THEN 0 ELSE 1 END ASC,
                      o.created_at DESC, o.rowid DESC`
          )
          .bind(principal.userId)
          .all<OrderSummaryRow & { book_id: string }>(),
      ]);
    const latestRunByBookId = buildLatestRunSummaries(lineageResult.results);
    const queuedByBookId = new Map(
      queuedResult.results.map(row => [
        row.book_id,
        Number(row.queued_photo_count),
      ])
    );
    const orderByBookId = new Map<string, OrderSummary>();
    for (const row of ordersResult.results) {
      if (!orderByBookId.has(row.book_id)) {
        orderByBookId.set(row.book_id, mapOrderSummary(row));
      }
    }
    const books = result.results.map(b => ({
      bookId: b.book_id,
      status: b.status,
      title: b.title,
      childName: b.child_name,
      childAge: b.child_age,
      coverPageId: b.cover_page_id,
      coverTemplate: b.cover_template,
      coverColorMode: b.cover_color_mode,
      dedicationNote: b.dedication_note,
      dedicationFrom: b.dedication_from,
      createdAt: b.created_at,
      updatedAt: b.updated_at,
      runCount: b.run_count,
      queuedPhotoCount: queuedByBookId.get(b.book_id) ?? 0,
      previewPageCount: PREVIEW_PAGE_COUNT,
      maxBookPages: MAX_BOOK_PAGES,
      regenerationLimit: calculateRegenerationLimit(
        orderByBookId.get(b.book_id) ?? null
      ),
      order: orderByBookId.get(b.book_id) ?? null,
      latestRun: latestRunByBookId.get(b.book_id) ?? null,
    }));
    return { status: 200, body: { books } };
  }

  async listBookRuns(
    principal: Principal,
    bookId: string,
    liveLineageOnly = false
  ): Promise<ApiResponse> {
    await this.requireOwnedBook(principal.userId, bookId);
    const runs = await this.database
      .prepare(
        `SELECT r.run_id, r.book_id, r.status, r.run_kind, r.parent_run_id,
                r.style_pack_version, r.cost_ceiling_micros,
                r.cost_spent_micros, r.created_at, r.updated_at, r.completed_at
         FROM book_runs r
         WHERE r.book_id = ?
         ${
           liveLineageOnly
             ? `
           AND (
             r.run_kind IN ('page_addition', 'candidate_regeneration', 'photo_replacement')
             OR EXISTS (
               SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
             )
           )
           AND NOT EXISTS (
             SELECT 1 FROM upload_intents ui JOIN photos up ON up.photo_id = ui.photo_id
             WHERE ui.run_id = r.run_id AND up.source_artifact_id IS NULL AND ui.expires_at <= ?
           )
         `
             : ""
         }
         ORDER BY r.created_at DESC, r.rowid ASC
         ${liveLineageOnly ? "" : "LIMIT 100"}`
      )
      .bind(...(liveLineageOnly ? [bookId, this.isoNow()] : [bookId]))
      .all<Record<string, unknown>>();
    return {
      status: 200,
      body: {
        runs: runs.results.map(run => ({
          ...run,
          runKind: run["run_kind"] as BookRunKind,
          parentRunId: (run["parent_run_id"] as string | null) ?? null,
        })),
      },
    };
  }

  updatePhotoOrder(
    principal: Principal,
    key: string,
    bookId: string,
    runId: string,
    photoIds: string[]
  ): Promise<ApiResponse> {
    return this.mutate(principal, key, `photo_order:${runId}`, async () => ({
      status: 200,
      body: await persistPhotoOrder(
        this.database,
        principal.userId,
        bookId,
        runId,
        photoIds,
        this.isoNow(),
        this.minPhotosPerRun,
        this.maxPhotosPerRun
      ),
    }));
  }

  refreshUploadIntent(
    principal: Principal,
    key: string,
    bookId: string,
    runId: string,
    uploadIntentId: string,
    origin: string
  ): Promise<ApiResponse> {
    if (!this.localCustomerApi) {
      throw new ApiProblem(404, "route_not_found");
    }
    return this.mutate(
      principal,
      key,
      `refresh_upload_intent:${uploadIntentId}`,
      async () => {
        try {
          return {
            status: 200,
            body: await refreshLocalUploadIntent(
              d1UploadIntentRefreshStore(this.database),
              {
                ownerId: principal.userId,
                bookId,
                runId,
                uploadIntentId,
                origin,
                now: this.now(),
              }
            ),
          };
        } catch (error) {
          if (error instanceof UploadIntentRefreshError) {
            throw new ApiProblem(error.status, error.code);
          }
          throw error;
        }
      }
    );
  }

  async listCanonicalReferences(
    principal: Principal,
    stylePackVersion?: string
  ): Promise<ApiResponse> {
    const refs = await this.database
      .prepare(
        `SELECT cr.canonical_reference_id, cr.candidate_id, cr.style_pack_version,
              cr.style_pack_revision, cr.artifact_id, cr.promoted_at
       FROM canonical_references cr
       JOIN candidates c ON c.candidate_id = cr.candidate_id
       JOIN pages p ON p.page_id = c.page_id
       JOIN book_runs r ON r.run_id = p.run_id
       JOIN books b ON b.book_id = r.book_id
       WHERE b.owner_id = ? AND cr.retired_at IS NULL
         AND (? IS NULL OR cr.style_pack_version = ?)
       ORDER BY cr.style_pack_version, cr.style_pack_revision DESC LIMIT 200`
      )
      .bind(
        principal.userId,
        stylePackVersion ?? null,
        stylePackVersion ?? null
      )
      .all();
    return { status: 200, body: { canonicalReferences: refs.results } };
  }

  createBookRun(
    principal: Principal,
    key: string,
    bookId: string,
    input: {
      photos: PhotoUploadInput[];
      stylePackVersion?: string;
      costCeilingMicros?: number;
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `create_book_run:${bookId}`,
      async stable => {
        await this.requireOwnedBook(principal.userId, bookId);
        this.assertGenerationProviderAvailable();
        validatePhotos(input.photos);
        if (
          input.photos.length < this.minPhotosPerRun ||
          input.photos.length > this.maxPhotosPerRun
        ) {
          throw new ApiProblem(400, "invalid_photo_count");
        }
        const runId = `run-${stable}`;
        const now = this.isoNow();
        const previewCount = Math.min(input.photos.length, PREVIEW_PAGE_COUNT);
        const defaultPerPageCeiling = this.maximumCostPerPageMicros();
        const costCeiling = Math.min(
          input.costCeilingMicros ?? previewCount * defaultPerPageCeiling,
          previewCount * defaultPerPageCeiling
        );
        if (!Number.isSafeInteger(costCeiling) || costCeiling < 0) {
          throw new ApiProblem(400, "invalid_cost_ceiling");
        }
        const stylePackVersion =
          input.stylePackVersion ?? "pictobook-preschool-v0.1";
        if (!isSafeId(stylePackVersion)) {
          throw new ApiProblem(400, "invalid_style_pack_version");
        }
        const statements: D1PreparedStatement[] = [
          this.database
            .prepare(
              `INSERT INTO book_runs
             (run_id, book_id, status, run_kind, parent_run_id, style_pack_version, cost_ceiling_micros,
              cost_spent_micros, created_at, updated_at, completed_at)
             VALUES (?, ?, 'created', 'primary', NULL, ?, ?, 0, ?, ?, NULL)
             ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(runId, bookId, stylePackVersion, costCeiling, now, now),
          this.database
            .prepare(
              `INSERT INTO book_run_execution_configs
             (run_id, provider, model, style_judge_model, execution_profile,
              candidate_cost_micros, style_judge_cost_micros,
              initial_candidate_count, created_at)
             VALUES (?, ?, ?, ?, 'mock_pass_after_repair', ?, ?, ?, ?)
             ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(
              runId,
              this.generation.provider,
              resolveImageModelForStylePack(
                stylePackVersion,
                this.generation.provider,
                this.generation.model
              ),
              this.generation.styleJudgeModel,
              this.generation.candidateCostMicros,
              this.generation.styleJudgeCostMicros,
              this.generation.initialCandidateCount,
              now
            ),
        ];
        const intents: UploadIntentRow[] = [];
        for (let index = 0; index < input.photos.length; index += 1) {
          const photo = input.photos[index]!;
          const ordinal = index + 1;
          const photoId = `photo-${ordinal}-${stable}`;
          const pageId = `page-${ordinal}-${stable}`;
          const artifactId = `source:${photoId}`;
          const objectKey = objectKeys.sourcePhoto({
            bookId,
            runId,
            photoId,
            revision: "v1",
          });
          const intent: UploadIntentRow = {
            upload_intent_id: `upload-${ordinal}-${stable}`,
            book_id: bookId,
            run_id: runId,
            photo_id: photoId,
            artifact_id: artifactId,
            object_key: objectKey,
            content_type: photo.contentType,
            byte_size: photo.byteSize,
            sha256: photo.sha256,
            expires_at: new Date(
              this.now().getTime() + UPLOAD_EXPIRY_SECONDS * 1000
            ).toISOString(),
            completed_at: null,
            created_at: now,
          };
          intents.push(intent);
          statements.push(
            this.database
              .prepare(
                `INSERT INTO photos
               (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
               VALUES (?, ?, ?, NULL, 'pending', ?) ON CONFLICT(photo_id) DO NOTHING`
              )
              .bind(photoId, runId, ordinal, now)
          );
          if (ordinal <= PREVIEW_PAGE_COUNT) {
            statements.push(
              this.database
                .prepare(
                  `INSERT INTO pages
                 (page_id, run_id, photo_id, state, initial_candidate_count,
                  repair_round_count, approved_candidate_id, approval_source,
                  terminal_reason, created_at, updated_at)
                 VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)
                 ON CONFLICT(page_id) DO NOTHING`
                )
                .bind(pageId, runId, photoId, now, now)
            );
          }
          statements.push(
            this.database
              .prepare(
                `INSERT INTO upload_intents
               (upload_intent_id, owner_id, book_id, run_id, photo_id, artifact_id,
                object_key, content_type, byte_size, sha256, expires_at,
                completed_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
               ON CONFLICT(upload_intent_id) DO NOTHING`
              )
              .bind(
                intent.upload_intent_id,
                principal.userId,
                bookId,
                runId,
                photoId,
                artifactId,
                objectKey,
                photo.contentType,
                photo.byteSize,
                photo.sha256,
                intent.expires_at,
                now
              )
          );
        }
        await this.database.batch(statements);
        const uploads = await Promise.all(
          intents.map(intent => this.signIntent(intent))
        );
        return { status: 201, body: { bookId, runId, uploads } };
      }
    );
  }

  addBookRunPages(
    principal: Principal,
    key: string,
    bookId: string,
    primaryRunId: string,
    input: {
      photos: PhotoUploadInput[];
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `add_book_run_pages:${primaryRunId}`,
      async stable => {
        const primaryRun = await this.database
          .prepare(
            `SELECT r.run_id, r.run_kind, r.style_pack_version
             FROM book_runs r
             JOIN books b ON b.book_id = r.book_id
             WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
          )
          .bind(primaryRunId, bookId, principal.userId)
          .first<{
            run_id: string;
            run_kind: BookRunKind;
            style_pack_version: string;
          }>();
        if (!primaryRun) throw new ApiProblem(404, "run_not_found");
        if (primaryRun.run_kind !== "primary") {
          throw new ApiProblem(409, "run_not_primary");
        }
        const paidOrder = await this.database
          .prepare(
            `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
          )
          .bind(bookId)
          .first<{ order_id: string }>();
        if (paidOrder) {
          throw new ApiProblem(409, "book_already_paid");
        }
        this.assertGenerationProviderAvailable();
        validatePhotos(input.photos);

        const now = this.isoNow();
        const [countRow, queuedPhotoCount] = await Promise.all([
          this.database
            .prepare(
              `SELECT count(*) AS count
               FROM pages p
               JOIN book_runs r ON r.run_id = p.run_id
               WHERE p.included = 1
                 AND (
                   r.run_id = ?1
                   OR (
                     r.run_kind = 'page_addition'
                     AND r.parent_run_id = ?1
                     AND NOT EXISTS (
                       SELECT 1
                       FROM upload_intents ui
                       JOIN photos up ON up.photo_id = ui.photo_id
                       WHERE ui.run_id = r.run_id
                         AND up.source_artifact_id IS NULL
                         AND ui.expires_at <= ?2
                     )
                   )
                 )`
            )
            .bind(primaryRunId, now)
            .first<{ count: number }>(),
          this.countQueuedPhotos(primaryRunId),
        ]);
        const currentIncludedCount = Number(countRow?.count ?? 0);
        if (
          currentIncludedCount + queuedPhotoCount + input.photos.length >
          this.maxPhotosPerRun
        ) {
          throw new ApiProblem(400, "too_many_photos");
        }

        const childRunId = `run-${stable}`;
        const costCeiling =
          input.photos.length * this.maximumCostPerPageMicros();
        const statements: D1PreparedStatement[] = [
          this.database
            .prepare(
              `INSERT INTO book_runs
             (run_id, book_id, status, run_kind, parent_run_id, style_pack_version, cost_ceiling_micros,
              cost_spent_micros, created_at, updated_at, completed_at)
             VALUES (?, ?, 'created', 'page_addition', ?, ?, ?, 0, ?, ?, NULL)
             ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(
              childRunId,
              bookId,
              primaryRunId,
              primaryRun.style_pack_version,
              costCeiling,
              now,
              now
            ),
          this.database
            .prepare(
              `INSERT INTO book_run_execution_configs
             (run_id, provider, model, style_judge_model, execution_profile,
              candidate_cost_micros, style_judge_cost_micros,
              initial_candidate_count, created_at)
             VALUES (?, ?, ?, ?, 'mock_pass_after_repair', ?, ?, ?, ?)
             ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(
              childRunId,
              this.generation.provider,
              resolveImageModelForStylePack(
                primaryRun.style_pack_version,
                this.generation.provider,
                this.generation.model
              ),
              this.generation.styleJudgeModel,
              this.generation.candidateCostMicros,
              this.generation.styleJudgeCostMicros,
              this.generation.initialCandidateCount,
              now
            ),
        ];

        const intents: UploadIntentRow[] = [];
        const createdPages: Array<{
          pageId: string;
          photoId: string;
          state: string;
        }> = [];
        for (let index = 0; index < input.photos.length; index += 1) {
          const photo = input.photos[index]!;
          const ordinal = index + 1;
          const photoId = `photo-${ordinal}-${stable}`;
          const pageId = `page-${ordinal}-${stable}`;
          const artifactId = `source:${photoId}`;
          const objectKey = objectKeys.sourcePhoto({
            bookId,
            runId: childRunId,
            photoId,
            revision: "v1",
          });
          const intent: UploadIntentRow = {
            upload_intent_id: `upload-${ordinal}-${stable}`,
            book_id: bookId,
            run_id: childRunId,
            photo_id: photoId,
            artifact_id: artifactId,
            object_key: objectKey,
            content_type: photo.contentType,
            byte_size: photo.byteSize,
            sha256: photo.sha256,
            expires_at: new Date(
              this.now().getTime() + UPLOAD_EXPIRY_SECONDS * 1000
            ).toISOString(),
            completed_at: null,
            created_at: now,
          };
          intents.push(intent);
          createdPages.push({ pageId, photoId, state: "created" });
          statements.push(
            this.database
              .prepare(
                `INSERT INTO photos
               (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
               VALUES (?, ?, ?, NULL, 'pending', ?) ON CONFLICT(photo_id) DO NOTHING`
              )
              .bind(photoId, childRunId, ordinal, now),
            this.database
              .prepare(
                `INSERT INTO pages
               (page_id, run_id, photo_id, state, initial_candidate_count,
                repair_round_count, approved_candidate_id, approval_source,
                terminal_reason, created_at, updated_at)
               VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)
               ON CONFLICT(page_id) DO NOTHING`
              )
              .bind(pageId, childRunId, photoId, now, now),
            this.database
              .prepare(
                `INSERT INTO upload_intents
               (upload_intent_id, owner_id, book_id, run_id, photo_id, artifact_id,
                object_key, content_type, byte_size, sha256, expires_at,
                completed_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
               ON CONFLICT(upload_intent_id) DO NOTHING`
              )
              .bind(
                intent.upload_intent_id,
                principal.userId,
                bookId,
                childRunId,
                photoId,
                artifactId,
                objectKey,
                photo.contentType,
                photo.byteSize,
                photo.sha256,
                intent.expires_at,
                now
              )
          );
        }

        await this.database.batch(statements);
        const uploadIntents = await Promise.all(
          intents.map(intent => this.signIntent(intent))
        );
        return {
          status: 201,
          body: {
            bookId,
            runId: childRunId,
            parentRunId: primaryRunId,
            runKind: "page_addition",
            pages: createdPages,
            uploadIntents,
          },
        };
      }
    );
  }

  startBookRun(
    principal: Principal,
    key: string,
    bookId: string,
    runId: string
  ): Promise<ApiResponse> {
    return this.mutate(principal, key, `start_book_run:${runId}`, async () => {
      await this.requireOwnedRun(principal.userId, bookId, runId);
      const result = await this.database
        .prepare(
          "SELECT * FROM upload_intents WHERE run_id = ? ORDER BY photo_id"
        )
        .bind(runId)
        .all<UploadIntentRow>();
      if (result.results.length === 0) {
        throw new ApiProblem(409, "run_has_no_uploads");
      }
      const now = this.isoNow();
      const UPLOAD_CHECK_CONCURRENCY = 6;
      const verifiedIntents: Array<{
        intent: UploadIntentRow;
        object: R2Object;
      }> = [];
      for (
        let offset = 0;
        offset < result.results.length;
        offset += UPLOAD_CHECK_CONCURRENCY
      ) {
        const chunk = result.results.slice(
          offset,
          offset + UPLOAD_CHECK_CONCURRENCY
        );
        const objects = await Promise.all(
          chunk.map(intent => this.bucket.head(intent.object_key))
        );
        for (let i = 0; i < chunk.length; i += 1) {
          const intent = chunk[i]!;
          const object = objects[i];
          if (!object) throw new ApiProblem(409, "upload_missing");
          if (
            object.size !== intent.byte_size ||
            object.httpMetadata?.contentType !== intent.content_type ||
            metadataValue(object.customMetadata, "artifactId", "artifactid") !==
              intent.artifact_id ||
            metadataValue(object.customMetadata, "sha256", "sha256") !==
              intent.sha256
          ) {
            throw new ApiProblem(409, "upload_metadata_mismatch");
          }
          verifiedIntents.push({ intent, object });
        }
      }

      for (
        let offset = 0;
        offset < verifiedIntents.length;
        offset += UPLOAD_CHECK_CONCURRENCY
      ) {
        const chunk = verifiedIntents.slice(
          offset,
          offset + UPLOAD_CHECK_CONCURRENCY
        );
        await Promise.all(
          chunk.map(({ intent, object }) =>
            this.artifacts.registerExternalImmutable({
              artifactId: intent.artifact_id,
              runId,
              objectKey: intent.object_key,
              artifactKind: "source_photo",
              schemaVersion: SCHEMA_VERSION,
              sha256: intent.sha256,
              byteSize: intent.byte_size,
              mimeType: intent.content_type,
              retentionClass: "source",
              createdAt: intent.created_at,
              verifiedObject: object,
            })
          )
        );
      }

      const updateStatements: D1PreparedStatement[] = [];
      for (const { intent } of verifiedIntents) {
        updateStatements.push(
          this.database
            .prepare(
              "UPDATE photos SET source_artifact_id = ? WHERE photo_id = ? AND source_artifact_id IS NULL"
            )
            .bind(intent.artifact_id, intent.photo_id),
          this.database
            .prepare(
              "UPDATE upload_intents SET completed_at = coalesce(completed_at, ?) WHERE upload_intent_id = ?"
            )
            .bind(now, intent.upload_intent_id)
        );
      }
      await this.database.batch(updateStatements);
      await this.launcher.start(runId);
      return { status: 202, body: { bookId, runId, status: "started" } };
    });
  }

  async getBookRun(
    principal: Principal,
    bookId: string,
    runId: string
  ): Promise<ApiResponse> {
    const runBookRow = await this.database
      .prepare(
        `SELECT r.run_id, r.book_id, r.status, r.run_kind, r.parent_run_id,
                r.style_pack_version, r.created_at, r.completed_at,
                b.title AS book_title, b.child_name AS book_child_name,
                b.child_age AS book_child_age, b.cover_page_id AS book_cover_page_id,
                b.cover_template AS book_cover_template,
                b.cover_color_mode AS book_cover_color_mode,
                b.dedication_note AS book_dedication_note,
                b.dedication_from AS book_dedication_from
         FROM book_runs r
         JOIN books b ON b.book_id = r.book_id
         WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
      )
      .bind(runId, bookId, principal.userId)
      .first<{
        run_id: string;
        book_id: string;
        status: string;
        run_kind: BookRunKind | null;
        parent_run_id: string | null;
        style_pack_version: string;
        created_at: string;
        completed_at: string | null;
        book_title: string | null;
        book_child_name: string | null;
        book_child_age: number | null;
        book_cover_page_id: string | null;
        book_cover_template: string | null;
        book_cover_color_mode: string | null;
        book_dedication_note: string | null;
        book_dedication_from: string | null;
      }>();
    if (!runBookRow) throw new ApiProblem(404, "run_not_found");

    const [
      pagesResult,
      candidatesResult,
      qaResultsResult,
      lineageResult,
      photosResult,
      artifactsResult,
      uploadIntentsResult,
      queuedPhotosResult,
      latestOrderResult,
    ] = await this.database.batch<Record<string, unknown>>([
      this.database
        .prepare(
          `SELECT page_id, included, photo_id, state, terminal_reason,
                  approved_candidate_id, approval_source
           FROM pages WHERE run_id = ? ORDER BY page_id`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT c.candidate_id, c.page_id, c.generation_kind, c.clean_artifact_id, c.thumb_artifact_id
           FROM candidates c JOIN pages p ON p.page_id = c.page_id
           WHERE p.run_id = ? ORDER BY c.page_id, c.ordinal`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT q.candidate_id, q.qa_kind, q.status, q.overall_score
           FROM qa_results q
           JOIN candidates c ON c.candidate_id = q.candidate_id
           JOIN pages p ON p.page_id = c.page_id
           WHERE p.run_id = ? ORDER BY q.candidate_id, q.qa_kind`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT kind, source_page_id FROM book_run_regenerations WHERE new_run_id = ?`
        )
        .bind(runId),
      this.database
        .prepare("SELECT * FROM photos WHERE run_id = ? ORDER BY ordinal")
        .bind(runId),
      this.database
        .prepare(
          `SELECT artifact_id, page_id, artifact_kind, mime_type, byte_size, created_at
           FROM artifacts WHERE run_id = ? AND deleted_at IS NULL ORDER BY created_at`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT ui.expires_at AS expires_at, ph.source_artifact_id AS source_artifact_id
           FROM upload_intents ui
           JOIN photos ph ON ph.photo_id = ui.photo_id
           WHERE ui.run_id = ?`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT count(*) AS count
           FROM photos ph
           WHERE ph.run_id = ?1
             AND ph.source_artifact_id IS NOT NULL
             AND NOT EXISTS (
               SELECT 1 FROM pages p
               WHERE p.run_id = ph.run_id AND p.photo_id = ph.photo_id
             )
             AND NOT EXISTS (
               SELECT 1
               FROM book_runs cr
               JOIN photos cph ON cph.run_id = cr.run_id
               WHERE cr.parent_run_id = ph.run_id
                 AND cr.run_kind = 'page_addition'
                 AND cph.source_artifact_id = ph.source_artifact_id
             )`
        )
        .bind(runId),
      this.database
        .prepare(
          `SELECT order_id, mode, status, paid_page_count, total_cents,
                  currency, remainder_run_id, paid_at
           FROM orders
           WHERE book_id = ? AND status IN ('paid', 'pending')
           ORDER BY CASE status WHEN 'paid' THEN 0 ELSE 1 END ASC,
                    created_at DESC, rowid DESC
           LIMIT 1`
        )
        .bind(bookId),
    ]);

    const pages = pagesResult.results;
    const candidates = candidatesResult.results;
    const qaResults = qaResultsResult.results;
    const lineage =
      (lineageResult.results[0] as
        | {
            kind: "candidate_regeneration" | "photo_replacement";
            source_page_id: string;
          }
        | undefined) ?? null;
    const uploadIntents = uploadIntentsResult.results as Array<{
      expires_at: string;
      source_artifact_id: string | null;
    }>;

    const nowIso = this.isoNow();
    // A required photo's upload intent expired without ever completing
    // (closed tab, network drop, the 15-minute window passed). startBookRun
    // requires every upload intent to be complete before it can launch, so
    // this run is a dead end once any one of them has expired unresolved.
    const uploadExpired = uploadIntents.some(
      row => row.source_artifact_id === null && row.expires_at <= nowIso
    );

    const readyPageCount = pages.filter(p => p["state"] === "approved").length;

    const photoOrdinals = new Map(
      photosResult.results.map(photo => [
        photo["photo_id"],
        Number(photo["ordinal"]),
      ])
    );
    pages.sort(
      (left, right) =>
        (photoOrdinals.get(left["photo_id"]) ?? 0) -
        (photoOrdinals.get(right["photo_id"]) ?? 0)
    );
    const mappedPages = pages.map(page => {
      const pageId = page["page_id"] as string;
      const pageCandidates = candidates
        .filter(c => c["page_id"] === pageId)
        .map(candidate => {
          const candidateId = candidate["candidate_id"] as string;
          const printQaRow = qaResults.find(
            q => q["candidate_id"] === candidateId && q["qa_kind"] === "print"
          );
          const styleQaRow = qaResults.find(
            q => q["candidate_id"] === candidateId && q["qa_kind"] === "style"
          );
          return {
            candidateId,
            generationKind: candidate["generation_kind"],
            artifactId:
              (candidate["clean_artifact_id"] as string | null) ?? null,
            thumbnailArtifactId:
              (candidate["thumb_artifact_id"] as string | null) ?? null,
            printQa: printQaRow
              ? {
                  status: printQaRow["status"],
                  score: (printQaRow["overall_score"] as number | null) ?? null,
                }
              : { status: "pending", score: null },
            styleQa: styleQaRow
              ? {
                  status: styleQaRow["status"],
                  score: (styleQaRow["overall_score"] as number | null) ?? null,
                }
              : { status: "pending", score: null },
          };
        });
      return {
        pageId,
        included: page["included"] !== 0,
        photoId: page["photo_id"],
        state: page["state"],
        terminalReason: (page["terminal_reason"] as string | null) ?? null,
        approvedCandidateId:
          (page["approved_candidate_id"] as string | null) ?? null,
        approvalSource: (page["approval_source"] as string | null) ?? null,
        replacesPageId: lineage?.source_page_id ?? null,
        candidates: pageCandidates,
      };
    });

    const runKind: BookRunKind =
      runBookRow.run_kind ?? lineage?.kind ?? "primary";
    const parentRunId = runBookRow.parent_run_id ?? null;
    const isPrimaryRun = runKind === "primary" && !lineage;

    const queuedPhotoCount = isPrimaryRun
      ? Number(queuedPhotosResult.results[0]?.["count"] ?? 0)
      : 0;
    const latestOrderRow = latestOrderResult.results[0] as
      | OrderSummaryRow
      | undefined;
    const order = latestOrderRow ? mapOrderSummary(latestOrderRow) : null;

    return {
      status: 200,
      body: {
        runId: runBookRow.run_id,
        bookId: runBookRow.book_id,
        status: runBookRow.status,
        runKind,
        parentRunId,
        stylePackVersion: runBookRow.style_pack_version,
        createdAt: runBookRow.created_at,
        completedAt: runBookRow.completed_at ?? null,
        regenerationKind: lineage?.kind ?? null,
        uploadExpired,
        printablePdfEnabled:
          (this.printablePdfEnabled || order?.status === "paid") &&
          isPrimaryRun,
        readyPageCount,
        totalPageCount: pages.length,
        queuedPhotoCount,
        previewPageCount: PREVIEW_PAGE_COUNT,
        maxBookPages: MAX_BOOK_PAGES,
        regenerationLimit: calculateRegenerationLimit(order),
        order,
        book: {
          bookId: runBookRow.book_id,
          title: runBookRow.book_title,
          childName: runBookRow.book_child_name,
          childAge: runBookRow.book_child_age,
          coverPageId: runBookRow.book_cover_page_id,
          coverTemplate: runBookRow.book_cover_template,
          coverColorMode: runBookRow.book_cover_color_mode,
          dedicationNote: runBookRow.book_dedication_note,
          dedicationFrom: runBookRow.book_dedication_from,
        },
        pages: mappedPages,
        photos: photosResult.results.map(p => snakeToCamel(p)),
        artifacts: artifactsResult.results.map(a => snakeToCamel(a)),
      },
    };
  }

  setPageInclusion(
    principal: Principal,
    key: string,
    bookId: string,
    runId: string,
    pageId: string,
    included: boolean
  ): Promise<ApiResponse> {
    const operation = `page-inclusion:${bookId}:${runId}:${pageId}:${included}`;
    return this.mutate(principal, key, operation, async () => {
      const body = { pageId, included };
      // Commit the choice and its replay result together. A duplicate that
      // enters this batch after another request completed the key must not
      // reapply the choice to the page.
      const [, , saved] = await this.database.batch<{
        response_json: string;
      }>([
        this.database
          .prepare(
            `UPDATE pages SET included = ?1
             WHERE page_id = ?2
             AND EXISTS (
               SELECT 1 FROM book_runs pr JOIN books b ON b.book_id = pr.book_id
               WHERE pr.run_id = ?3 AND pr.book_id = ?4 AND b.owner_id = ?5
                 AND pr.run_kind = 'primary'
                 AND NOT EXISTS (
                   SELECT 1 FROM book_run_regenerations WHERE new_run_id = pr.run_id
                 )
             )
             AND (
               run_id = ?3
               OR EXISTS (
                 SELECT 1 FROM book_runs cr
                 WHERE cr.run_id = pages.run_id
                   AND cr.book_id = ?4
                   AND cr.run_kind = 'page_addition'
                   AND cr.parent_run_id = ?3
               )
             )
             AND EXISTS (
               SELECT 1 FROM api_idempotency
               WHERE owner_id = ?5 AND idempotency_key = ?6 AND operation = ?7
                 AND response_status IS NULL
             )`
          )
          .bind(
            included ? 1 : 0,
            pageId,
            runId,
            bookId,
            principal.userId,
            key,
            operation
          ),
        this.database
          .prepare(
            `UPDATE api_idempotency
             SET response_status = 200, response_json = ?, completed_at = ?
             WHERE owner_id = ? AND idempotency_key = ? AND operation = ?
               AND response_status IS NULL AND changes() = 1`
          )
          .bind(
            JSON.stringify(body),
            this.isoNow(),
            principal.userId,
            key,
            operation
          ),
        this.database
          .prepare(
            `SELECT response_json FROM api_idempotency
             WHERE owner_id = ? AND idempotency_key = ? AND operation = ?
               AND response_status = 200`
          )
          .bind(principal.userId, key, operation),
      ]);
      if (!saved?.results[0]) throw new ApiProblem(404, "page_not_found");
      return { status: 200, body };
    });
  }

  async downloadPrintablePdf(
    principal: Principal,
    bookId: string,
    runId: string,
    rawPaperSize?: unknown
  ): Promise<Response> {
    let paperSize: PaperSize = DEFAULT_PAPER_SIZE;
    if (rawPaperSize !== undefined) {
      const normalized = normalizePaperSize(rawPaperSize);
      if (!normalized) {
        throw new ApiProblem(400, "invalid_paper_size");
      }
      paperSize = normalized;
    }
    const paidOrder = await this.database
      .prepare(
        `SELECT order_id, mode, remainder_run_id
         FROM orders
         WHERE book_id = ? AND user_id = ? AND status = 'paid'
         ORDER BY paid_at DESC, created_at DESC, rowid DESC
         LIMIT 1`
      )
      .bind(bookId, principal.userId)
      .first<{
        order_id: string;
        mode: OrderMode;
        remainder_run_id: string | null;
      }>();
    if (!this.printablePdfEnabled && !paidOrder) {
      throw new ApiProblem(404, "not_found");
    }
    if (!this.printablePdfEnabled && paidOrder?.mode === "full_book") {
      const remainingQueued = await this.countQueuedPhotos(runId);
      if (remainingQueued > 0) {
        throw new ApiProblem(409, "printable_pdf_not_ready");
      }
    }
    try {
      const pdf = await createPrintablePdf(
        this.database,
        this.bucket,
        principal.userId,
        bookId,
        runId,
        this.isoNow(),
        this.localCustomerApi,
        paperSize
      );
      const filename =
        paperSize === "a4" ? "pictobook-a4.pdf" : "pictobook.pdf";
      return new Response(pdf, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      if (error instanceof PrintablePdfError) {
        throw new ApiProblem(error.status, error.code);
      }
      throw error;
    }
  }

  createBookCheckout(
    principal: Principal,
    key: string,
    bookId: string,
    input: {
      runId?: string;
      mode?: string;
      successUrl?: string;
      cancelUrl?: string;
      currency?: unknown;
      locale?: unknown;
      marketingConsent?: unknown;
      fbp?: unknown;
      fbc?: unknown;
      clientUserAgent?: unknown;
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `create_book_checkout:${bookId}`,
      async stable => {
        if (input.mode !== "preview_only" && input.mode !== "full_book") {
          throw new ApiProblem(400, "invalid_checkout_mode");
        }
        const mode: OrderMode = input.mode;
        let currency: CheckoutCurrency = DEFAULT_CHECKOUT_CURRENCY;
        if (input.currency !== undefined) {
          const normalizedCurrency = normalizeCheckoutCurrency(input.currency);
          if (!normalizedCurrency) {
            throw new ApiProblem(400, "invalid_checkout_currency");
          }
          currency = normalizedCurrency;
        }
        let locale: CheckoutLocale = DEFAULT_CHECKOUT_LOCALE;
        if (input.locale !== undefined) {
          const normalizedLocale = normalizeCheckoutLocale(input.locale);
          if (!normalizedLocale) {
            throw new ApiProblem(400, "invalid_checkout_locale");
          }
          locale = normalizedLocale;
        }
        if (!this.stripe) {
          throw new ApiProblem(503, "stripe_not_configured");
        }
        await this.requireOwnedBook(principal.userId, bookId);

        const primaryRun = input.runId
          ? await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
              )
              .bind(input.runId, bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>()
          : await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.book_id = ? AND b.owner_id = ?
                   AND r.run_kind = 'primary'
                   AND NOT EXISTS (
                     SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
                   )
                 ORDER BY r.created_at DESC, r.rowid DESC
                 LIMIT 1`
              )
              .bind(bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>();

        if (!primaryRun) throw new ApiProblem(404, "run_not_found");
        if (primaryRun.run_kind !== "primary") {
          throw new ApiProblem(409, "run_not_primary");
        }
        const primaryRunId = primaryRun.run_id;

        const existingPaid = await this.database
          .prepare(
            `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
          )
          .bind(bookId)
          .first<{ order_id: string }>();
        if (existingPaid) {
          throw new ApiProblem(409, "already_paid");
        }

        const reviewState = await this.inspectPrimaryRunReviewState(
          bookId,
          primaryRunId
        );
        if (
          reviewState.includedPageCount < 1 ||
          reviewState.humanApprovedPageCount !== reviewState.includedPageCount
        ) {
          throw new ApiProblem(409, "preview_not_approved");
        }

        const queuedPhotoCount = await this.countQueuedPhotos(primaryRunId);
        const paidPageCount =
          mode === "preview_only"
            ? reviewState.includedPageCount
            : reviewState.includedPageCount + queuedPhotoCount;
        if (paidPageCount < 1 || paidPageCount > MAX_BOOK_PAGES) {
          throw new ApiProblem(400, "too_many_pages");
        }
        const totalCents = calculateBookPriceCents(paidPageCount);
        const orderId = `order-${stable}`;
        const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
        const defaultSuccessUrl = `${baseUrl}/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(primaryRunId)}&checkout=success&orderId=${encodeURIComponent(orderId)}`;
        const defaultCancelUrl = `${baseUrl}/books/new/preview?bookId=${encodeURIComponent(bookId)}&runId=${encodeURIComponent(primaryRunId)}&checkout=cancelled`;

        const successUrl = normalizeCheckoutRedirectUrl(
          input.successUrl,
          defaultSuccessUrl,
          orderId
        );
        const cancelUrl = normalizeCheckoutRedirectUrl(
          input.cancelUrl,
          defaultCancelUrl,
          orderId
        );

        const baseLineItemName =
          locale === "fr"
            ? `Livre de coloriage imprimable Pictobook (${BASE_INCLUDED_PAGES} pages)`
            : `Pictobook Printable Coloring Book (${BASE_INCLUDED_PAGES} pages)`;
        const extraLineItemName =
          locale === "fr"
            ? "Pages de coloriage supplémentaires"
            : "Additional Coloring Pages";

        const lineItems: StripeCheckoutLineItem[] = [
          {
            name: baseLineItemName,
            unitAmountCents: BASE_PRICE_CENTS,
            quantity: 1,
            currency,
          },
        ];
        if (mode === "full_book" && paidPageCount > BASE_INCLUDED_PAGES) {
          lineItems.push({
            name: extraLineItemName,
            unitAmountCents: EXTRA_PAGE_CENTS,
            quantity: paidPageCount - BASE_INCLUDED_PAGES,
            currency,
          });
        }

        const now = this.isoNow();
        await this.database
          .prepare(
            `INSERT INTO orders
               (order_id, user_id, book_id, run_id, mode, status, paid_page_count,
                base_included_pages, base_cents, extra_page_cents, total_cents,
                currency, stripe_checkout_session_id, stripe_payment_intent_id,
                remainder_run_id, created_at, paid_at)
             VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, NULL)
             ON CONFLICT(order_id) DO NOTHING`
          )
          .bind(
            orderId,
            principal.userId,
            bookId,
            primaryRunId,
            mode,
            paidPageCount,
            BASE_INCLUDED_PAGES,
            BASE_PRICE_CENTS,
            EXTRA_PAGE_CENTS,
            totalCents,
            currency,
            now
          )
          .run();

        const marketingConsent = input.marketingConsent === true;
        const fbp = marketingConsent
          ? sanitizeMetaIdentifier(input.fbp)
          : undefined;
        const fbc = marketingConsent
          ? sanitizeMetaIdentifier(input.fbc)
          : undefined;
        const clientUserAgent = marketingConsent
          ? sanitizeMetaUserAgent(input.clientUserAgent)
          : undefined;

        const session = await this.stripe.createCheckoutSession({
          orderId,
          bookId,
          runId: primaryRunId,
          userId: principal.userId,
          customerEmail: principal.email,
          mode,
          lineItems,
          successUrl,
          cancelUrl,
          locale,
          idempotencyKey: orderId,
          marketingConsent,
          fbp,
          fbc,
          clientUserAgent,
        });

        await this.database
          .prepare(
            `UPDATE orders
             SET stripe_checkout_session_id = ?
             WHERE order_id = ? AND stripe_checkout_session_id IS NULL`
          )
          .bind(session.sessionId, orderId)
          .run();

        return {
          status: 201,
          body: {
            orderId,
            checkoutUrl: session.url,
            mode,
            paidPageCount,
            totalCents,
            currency,
          },
        };
      }
    );
  }

  async listBookOrders(
    principal: Principal,
    bookId: string
  ): Promise<ApiResponse> {
    await this.requireOwnedBook(principal.userId, bookId);
    const result = await this.database
      .prepare(
        `SELECT order_id, book_id, run_id, mode, status, paid_page_count,
                base_included_pages, base_cents, extra_page_cents, total_cents,
                currency, remainder_run_id, created_at, paid_at,
                is_gift, checkout_token, checkout_expires_at, book_version_hash,
                payer_name, payer_email, gift_message, gift_voucher_id
         FROM orders
         WHERE book_id = ? AND user_id = ?
         ORDER BY created_at DESC, rowid DESC`
      )
      .bind(bookId, principal.userId)
      .all<{
        order_id: string;
        book_id: string;
        run_id: string;
        mode: OrderMode;
        status: OrderStatus;
        paid_page_count: number;
        base_included_pages: number;
        base_cents: number;
        extra_page_cents: number;
        total_cents: number;
        currency: string;
        remainder_run_id: string | null;
        created_at: string;
        paid_at: string | null;
        is_gift: number;
        checkout_token: string | null;
        checkout_expires_at: string | null;
        book_version_hash: string | null;
        payer_name: string | null;
        payer_email: string | null;
        gift_message: string | null;
        gift_voucher_id: string | null;
      }>();

    const now = this.isoNow();
    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");

    return {
      status: 200,
      body: {
        orders: result.results.map(row => {
          const isActivePendingGift =
            row.checkout_token !== null &&
            row.status === "pending" &&
            (row.checkout_expires_at === null || row.checkout_expires_at > now);
          return {
            orderId: row.order_id,
            bookId: row.book_id,
            runId: row.run_id,
            mode: row.mode,
            status: row.status,
            paidPageCount: Number(row.paid_page_count),
            baseIncludedPages: Number(row.base_included_pages),
            baseCents: Number(row.base_cents),
            extraPageCents: Number(row.extra_page_cents),
            totalCents: Number(row.total_cents),
            currency: row.currency,
            remainderRunId: row.remainder_run_id,
            createdAt: row.created_at,
            paidAt: row.paid_at,
            isGift: row.is_gift === 1,
            checkoutToken: row.checkout_token ?? null,
            checkoutUrl: isActivePendingGift
              ? `${baseUrl}/g/${row.checkout_token}`
              : null,
            checkoutExpiresAt: row.checkout_expires_at ?? null,
            bookVersionHash: row.book_version_hash ?? null,
            payerName: row.payer_name ?? null,
            payerEmail: row.payer_email ?? null,
            giftMessage: row.gift_message ?? null,
            giftVoucherId: row.gift_voucher_id ?? null,
          };
        }),
      },
    };
  }

  async getBookShare(
    principal: Principal,
    bookId: string
  ): Promise<ApiResponse> {
    await this.requireOwnedBook(principal.userId, bookId);
    const active = await this.database
      .prepare(
        `SELECT s.share_id, s.share_token, s.created_at
         FROM book_shares s
         WHERE s.book_id = ? AND s.owner_id = ? AND s.revoked_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.book_id = s.book_id AND o.status = 'paid'
           )
         LIMIT 1`
      )
      .bind(bookId, principal.userId)
      .first<{ share_id: string; share_token: string; created_at: string }>();

    if (!active) {
      return { status: 200, body: { share: null } };
    }

    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    return {
      status: 200,
      body: {
        share: {
          shareId: active.share_id,
          shareToken: active.share_token,
          shareUrl: `${baseUrl}/b/${active.share_token}`,
          createdAt: active.created_at,
        },
      },
    };
  }

  async createOrRotateBookShare(
    principal: Principal,
    bookId: string,
    options: { rotate?: boolean } = {}
  ): Promise<ApiResponse> {
    await this.requireOwnedBook(principal.userId, bookId);
    const existingPaid = await this.database
      .prepare(
        `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
      )
      .bind(bookId)
      .first<{ order_id: string }>();
    if (existingPaid) {
      throw new ApiProblem(409, "already_paid");
    }
    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    const rotate = options.rotate === true;

    const existing = await this.database
      .prepare(
        `SELECT share_id, share_token, created_at
         FROM book_shares
         WHERE book_id = ? AND owner_id = ? AND revoked_at IS NULL
         LIMIT 1`
      )
      .bind(bookId, principal.userId)
      .first<{ share_id: string; share_token: string; created_at: string }>();

    if (existing && !rotate) {
      return {
        status: 200,
        body: {
          share: {
            shareId: existing.share_id,
            shareToken: existing.share_token,
            shareUrl: `${baseUrl}/b/${existing.share_token}`,
            createdAt: existing.created_at,
          },
        },
      };
    }

    const now = this.isoNow();
    const shareId = `share-${crypto.randomUUID()}`;
    const shareToken = generateUrlSafeToken(24);

    if (existing && rotate) {
      await this.database.batch([
        this.database
          .prepare(
            `UPDATE book_shares
             SET revoked_at = ?
             WHERE share_id = ? AND revoked_at IS NULL`
          )
          .bind(now, existing.share_id),
        this.database
          .prepare(
            `INSERT INTO book_shares
               (share_id, book_id, owner_id, share_token, created_at, revoked_at)
             VALUES (?, ?, ?, ?, ?, NULL)`
          )
          .bind(shareId, bookId, principal.userId, shareToken, now),
      ]);
    } else {
      try {
        await this.database
          .prepare(
            `INSERT INTO book_shares
               (share_id, book_id, owner_id, share_token, created_at, revoked_at)
             VALUES (?, ?, ?, ?, ?, NULL)`
          )
          .bind(shareId, bookId, principal.userId, shareToken, now)
          .run();
      } catch {
        const raced = await this.database
          .prepare(
            `SELECT share_id, share_token, created_at
             FROM book_shares
             WHERE book_id = ? AND owner_id = ? AND revoked_at IS NULL
             LIMIT 1`
          )
          .bind(bookId, principal.userId)
          .first<{
            share_id: string;
            share_token: string;
            created_at: string;
          }>();
        if (raced) {
          return {
            status: 200,
            body: {
              share: {
                shareId: raced.share_id,
                shareToken: raced.share_token,
                shareUrl: `${baseUrl}/b/${raced.share_token}`,
                createdAt: raced.created_at,
              },
            },
          };
        }
        throw new ApiProblem(409, "share_conflict");
      }
    }

    return {
      status: 201,
      body: {
        share: {
          shareId,
          shareToken,
          shareUrl: `${baseUrl}/b/${shareToken}`,
          createdAt: now,
        },
      },
    };
  }

  async revokeBookShare(
    principal: Principal,
    bookId: string
  ): Promise<ApiResponse> {
    await this.requireOwnedBook(principal.userId, bookId);
    await this.database
      .prepare(
        `UPDATE book_shares
         SET revoked_at = ?
         WHERE book_id = ? AND owner_id = ? AND revoked_at IS NULL`
      )
      .bind(this.isoNow(), bookId, principal.userId)
      .run();
    return { status: 200, body: { revoked: true } };
  }

  createGiftDraftOrder(
    principal: Principal,
    key: string,
    bookId: string,
    input: {
      runId?: string;
      mode?: string;
      currency?: unknown;
      locale?: unknown;
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `create_gift_draft_order:${bookId}`,
      async stable => {
        if (input.mode !== "preview_only" && input.mode !== "full_book") {
          throw new ApiProblem(400, "invalid_checkout_mode");
        }
        const mode: OrderMode = input.mode;
        let currency: CheckoutCurrency = DEFAULT_CHECKOUT_CURRENCY;
        if (input.currency !== undefined) {
          const normalizedCurrency = normalizeCheckoutCurrency(input.currency);
          if (!normalizedCurrency) {
            throw new ApiProblem(400, "invalid_checkout_currency");
          }
          currency = normalizedCurrency;
        }
        if (input.locale !== undefined) {
          const normalizedLocale = normalizeCheckoutLocale(input.locale);
          if (!normalizedLocale) {
            throw new ApiProblem(400, "invalid_checkout_locale");
          }
        }
        await this.requireOwnedBook(principal.userId, bookId);

        const primaryRun = input.runId
          ? await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
              )
              .bind(input.runId, bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>()
          : await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.book_id = ? AND b.owner_id = ?
                   AND r.run_kind = 'primary'
                   AND NOT EXISTS (
                     SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
                   )
                 ORDER BY r.created_at DESC, r.rowid DESC
                 LIMIT 1`
              )
              .bind(bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>();

        if (!primaryRun) throw new ApiProblem(404, "run_not_found");
        if (primaryRun.run_kind !== "primary") {
          throw new ApiProblem(409, "run_not_primary");
        }
        const primaryRunId = primaryRun.run_id;

        const existingPaid = await this.database
          .prepare(
            `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
          )
          .bind(bookId)
          .first<{ order_id: string }>();
        if (existingPaid) {
          throw new ApiProblem(409, "already_paid");
        }

        const nowDate = this.now();
        const now = nowDate.toISOString();
        const preview = await resolveLiveBookPreview(
          this.database,
          bookId,
          now,
          primaryRunId
        );
        if (
          !preview ||
          preview.includedPageCount < 1 ||
          preview.humanApprovedPageCount !== preview.includedPageCount
        ) {
          throw new ApiProblem(409, "preview_not_approved");
        }

        const paidPageCount =
          mode === "preview_only"
            ? preview.includedPageCount
            : preview.includedPageCount + preview.queuedPhotoCount;
        if (paidPageCount < 1 || paidPageCount > MAX_BOOK_PAGES) {
          throw new ApiProblem(400, "too_many_pages");
        }

        const totalCents = calculateBookPriceCents(paidPageCount);
        const bookVersionHash = await computeBookVersionHash(preview);
        const orderId = `order-${stable}`;
        const checkoutToken = generateUrlSafeToken(24);
        const checkoutExpiresAt = new Date(
          nowDate.getTime() + GIFT_CHECKOUT_EXPIRY_MS
        ).toISOString();

        await this.database
          .prepare(
            `INSERT INTO orders
               (order_id, user_id, book_id, run_id, mode, status, paid_page_count,
                base_included_pages, base_cents, extra_page_cents, total_cents,
                currency, stripe_checkout_session_id, stripe_payment_intent_id,
                remainder_run_id, created_at, paid_at,
                checkout_token, checkout_expires_at, is_gift, book_version_hash,
                payer_name, payer_email, gift_message)
             VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, NULL,
                     ?, ?, 1, ?, NULL, NULL, NULL)
             ON CONFLICT(order_id) DO NOTHING`
          )
          .bind(
            orderId,
            principal.userId,
            bookId,
            primaryRunId,
            mode,
            paidPageCount,
            BASE_INCLUDED_PAGES,
            BASE_PRICE_CENTS,
            EXTRA_PAGE_CENTS,
            totalCents,
            currency,
            now,
            checkoutToken,
            checkoutExpiresAt,
            bookVersionHash
          )
          .run();

        const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
        return {
          status: 201,
          body: {
            orderId,
            checkoutToken,
            checkoutUrl: `${baseUrl}/g/${checkoutToken}`,
            expiresAt: checkoutExpiresAt,
            mode,
            paidPageCount,
            queuedPhotoCount: preview.queuedPhotoCount,
            totalCents,
            currency,
            bookVersionHash,
          },
        };
      }
    );
  }

  async getSharedBookPreview(shareToken: string): Promise<ApiResponse> {
    if (!isValidPublicToken(shareToken)) {
      throw new ApiProblem(404, "share_not_found");
    }
    const share = await this.database
      .prepare(
        `SELECT s.book_id
         FROM book_shares s
         WHERE s.share_token = ? AND s.revoked_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.book_id = s.book_id AND o.status = 'paid'
           )
         LIMIT 1`
      )
      .bind(shareToken)
      .first<{ book_id: string }>();
    if (!share) {
      throw new ApiProblem(404, "share_not_found");
    }

    const preview = await resolveLiveBookPreview(
      this.database,
      share.book_id,
      this.isoNow()
    );
    if (!preview) {
      throw new ApiProblem(404, "share_not_found");
    }

    const pages = await this.buildPublicPreviewPages(
      preview.pages,
      `/v1/shares/${encodeURIComponent(shareToken)}/artifacts`
    );

    return {
      status: 200,
      body: {
        title: preview.title,
        childName: preview.childName,
        coverTemplate: preview.coverTemplate,
        coverColorMode: preview.coverColorMode,
        dedicationNote: preview.dedicationNote,
        dedicationFrom: preview.dedicationFrom,
        pageCount: pages.length,
        queuedPhotoCount: preview.queuedPhotoCount,
        pages,
      },
    };
  }

  async readSharedBookArtifact(
    shareToken: string,
    artifactId: string
  ): Promise<Response> {
    if (!this.localCustomerApi) throw new ApiProblem(404, "route_not_found");
    if (!isValidPublicToken(shareToken)) {
      throw new ApiProblem(404, "share_not_found");
    }
    const share = await this.database
      .prepare(
        `SELECT s.book_id
         FROM book_shares s
         WHERE s.share_token = ? AND s.revoked_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM orders o
             WHERE o.book_id = s.book_id AND o.status = 'paid'
           )
         LIMIT 1`
      )
      .bind(shareToken)
      .first<{ book_id: string }>();
    if (!share) {
      throw new ApiProblem(404, "share_not_found");
    }

    const preview = await resolveLiveBookPreview(
      this.database,
      share.book_id,
      this.isoNow()
    );
    if (!preview) {
      throw new ApiProblem(404, "share_not_found");
    }

    return this.serveScopedLocalArtifact(preview.pages, artifactId);
  }

  async getGiftOrder(checkoutToken: string): Promise<ApiResponse> {
    if (!isValidPublicToken(checkoutToken)) {
      throw new ApiProblem(404, "gift_order_not_found");
    }
    const order = await this.database
      .prepare(
        `SELECT o.order_id, o.book_id, o.run_id, o.mode, o.status,
                o.paid_page_count, o.base_included_pages, o.base_cents,
                o.extra_page_cents, o.total_cents, o.currency,
                o.checkout_expires_at, o.book_version_hash, o.paid_at,
                b.title AS book_title
         FROM orders o
         JOIN books b ON b.book_id = o.book_id
         WHERE o.checkout_token = ?
         LIMIT 1`
      )
      .bind(checkoutToken)
      .first<{
        order_id: string;
        book_id: string;
        run_id: string;
        mode: OrderMode;
        status: OrderStatus;
        paid_page_count: number;
        base_included_pages: number;
        base_cents: number;
        extra_page_cents: number;
        total_cents: number;
        currency: string;
        checkout_expires_at: string | null;
        book_version_hash: string | null;
        paid_at: string | null;
        book_title: string | null;
      }>();
    if (!order) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    if (order.status === "paid") {
      return {
        status: 200,
        body: {
          status: "paid",
          paidAt: order.paid_at,
          bookTitle: order.book_title,
          totalCents: Number(order.total_cents),
          currency: order.currency,
        },
      };
    }

    const otherPaid = await this.database
      .prepare(
        `SELECT paid_at, total_cents, currency
         FROM orders
         WHERE book_id = ? AND status = 'paid'
         LIMIT 1`
      )
      .bind(order.book_id)
      .first<{
        paid_at: string | null;
        total_cents: number;
        currency: string;
      }>();
    if (otherPaid) {
      return {
        status: 200,
        body: {
          status: "paid",
          paidAt: otherPaid.paid_at,
          bookTitle: order.book_title,
          totalCents: Number(otherPaid.total_cents),
          currency: otherPaid.currency,
        },
      };
    }

    const now = this.isoNow();
    if (
      order.status !== "pending" ||
      (order.checkout_expires_at !== null && order.checkout_expires_at <= now)
    ) {
      return {
        status: 200,
        body: {
          status: "expired",
          expiresAt: order.checkout_expires_at,
          bookTitle: order.book_title,
        },
      };
    }

    const preview = await resolveLiveBookPreview(
      this.database,
      order.book_id,
      now,
      order.run_id
    );
    if (!preview) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    const currentVersionHash = await computeBookVersionHash(preview);
    const currentPaidPageCount =
      order.mode === "preview_only"
        ? preview.includedPageCount
        : preview.includedPageCount + preview.queuedPhotoCount;
    const currentTotalCents = calculateBookPriceCents(currentPaidPageCount);
    const pages = await this.buildPublicPreviewPages(
      preview.pages,
      `/v1/gift-orders/${encodeURIComponent(checkoutToken)}/artifacts`
    );

    return {
      status: 200,
      body: {
        status: "pending",
        mode: order.mode,
        currency: order.currency,
        expiresAt: order.checkout_expires_at,
        readyForCheckout:
          preview.includedPageCount >= 1 &&
          preview.humanApprovedPageCount === preview.includedPageCount,
        book: {
          title: preview.title,
          childName: preview.childName,
          coverTemplate: preview.coverTemplate,
          coverColorMode: preview.coverColorMode,
          dedicationNote: preview.dedicationNote,
          dedicationFrom: preview.dedicationFrom,
          previewPageCount: pages.length,
          queuedPhotoCount: preview.queuedPhotoCount,
          totalPageCount: pages.length + preview.queuedPhotoCount,
          pages,
        },
        pricing: {
          paidPageCount: currentPaidPageCount,
          baseIncludedPages: Number(order.base_included_pages),
          baseCents: Number(order.base_cents),
          extraPageCents: Number(order.extra_page_cents),
          totalCents: currentTotalCents,
          currency: order.currency,
        },
        versionStatus: {
          hasChanged:
            order.book_version_hash !== null &&
            currentVersionHash !== order.book_version_hash,
          originalPageCount: Number(order.paid_page_count),
          currentPageCount: currentPaidPageCount,
          originalTotalCents: Number(order.total_cents),
          currentTotalCents,
          originalVersionHash: order.book_version_hash,
          currentVersionHash,
        },
      },
    };
  }

  async readGiftOrderArtifact(
    checkoutToken: string,
    artifactId: string
  ): Promise<Response> {
    if (!this.localCustomerApi) throw new ApiProblem(404, "route_not_found");
    if (!isValidPublicToken(checkoutToken)) {
      throw new ApiProblem(404, "gift_order_not_found");
    }
    const now = this.isoNow();
    const order = await this.database
      .prepare(
        `SELECT book_id, run_id, status, checkout_expires_at
         FROM orders
         WHERE checkout_token = ?
         LIMIT 1`
      )
      .bind(checkoutToken)
      .first<{
        book_id: string;
        run_id: string;
        status: OrderStatus;
        checkout_expires_at: string | null;
      }>();
    if (
      !order ||
      order.status !== "pending" ||
      (order.checkout_expires_at !== null && order.checkout_expires_at <= now)
    ) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    const otherPaid = await this.database
      .prepare(
        `SELECT 1 AS paid FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
      )
      .bind(order.book_id)
      .first();
    if (otherPaid) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    const preview = await resolveLiveBookPreview(
      this.database,
      order.book_id,
      now,
      order.run_id
    );
    if (!preview) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    return this.serveScopedLocalArtifact(preview.pages, artifactId);
  }

  async createGiftOrderCheckout(
    checkoutToken: string,
    input: {
      expectedVersionHash?: unknown;
      acceptUpdatedVersion?: unknown;
      payerName?: unknown;
      giftMessage?: unknown;
      locale?: unknown;
      successUrl?: unknown;
      cancelUrl?: unknown;
    }
  ): Promise<ApiResponse> {
    if (!isValidPublicToken(checkoutToken)) {
      throw new ApiProblem(404, "gift_order_not_found");
    }
    if (!this.stripe) {
      throw new ApiProblem(503, "stripe_not_configured");
    }
    if (
      typeof input.expectedVersionHash !== "string" ||
      input.expectedVersionHash.trim().length === 0
    ) {
      throw new ApiProblem(400, "invalid_version_hash");
    }
    const expectedVersionHash = input.expectedVersionHash.trim();
    const acceptUpdatedVersion = input.acceptUpdatedVersion === true;
    const payerName = normalizeOptionalText(
      input.payerName as string | null | undefined,
      80,
      "invalid_payer_name"
    );
    const giftMessage = normalizeOptionalText(
      input.giftMessage as string | null | undefined,
      240,
      "invalid_gift_message"
    );
    let locale: CheckoutLocale = DEFAULT_CHECKOUT_LOCALE;
    if (input.locale !== undefined) {
      const normalizedLocale = normalizeCheckoutLocale(input.locale);
      if (!normalizedLocale) {
        throw new ApiProblem(400, "invalid_checkout_locale");
      }
      locale = normalizedLocale;
    }

    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    const defaultSuccessUrl = `${baseUrl}/g/${encodeURIComponent(checkoutToken)}?checkout=success`;
    const defaultCancelUrl = `${baseUrl}/g/${encodeURIComponent(checkoutToken)}?checkout=cancelled`;
    const successUrl = normalizeGiftCheckoutRedirectUrl(
      input.successUrl,
      defaultSuccessUrl,
      baseUrl,
      checkoutToken,
      this.localCustomerApi
    );
    const cancelUrl = normalizeGiftCheckoutRedirectUrl(
      input.cancelUrl,
      defaultCancelUrl,
      baseUrl,
      checkoutToken,
      this.localCustomerApi
    );

    const order = await this.database
      .prepare(
        `SELECT order_id, user_id, book_id, run_id, mode, status,
                paid_page_count, total_cents, currency,
                checkout_expires_at, book_version_hash
         FROM orders
         WHERE checkout_token = ?
         LIMIT 1`
      )
      .bind(checkoutToken)
      .first<{
        order_id: string;
        user_id: string;
        book_id: string;
        run_id: string;
        mode: OrderMode;
        status: OrderStatus;
        paid_page_count: number;
        total_cents: number;
        currency: string;
        checkout_expires_at: string | null;
        book_version_hash: string | null;
      }>();
    if (!order) {
      throw new ApiProblem(404, "gift_order_not_found");
    }

    if (order.status === "paid") {
      throw new ApiProblem(409, "already_paid");
    }
    const existingPaid = await this.database
      .prepare(
        `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
      )
      .bind(order.book_id)
      .first<{ order_id: string }>();
    if (existingPaid) {
      throw new ApiProblem(409, "already_paid");
    }

    const nowDate = this.now();
    const now = nowDate.toISOString();
    if (
      order.status !== "pending" ||
      (order.checkout_expires_at !== null && order.checkout_expires_at <= now)
    ) {
      throw new ApiProblem(410, "gift_order_expired");
    }

    const preview = await resolveLiveBookPreview(
      this.database,
      order.book_id,
      now,
      order.run_id
    );
    if (
      !preview ||
      preview.includedPageCount < 1 ||
      preview.humanApprovedPageCount !== preview.includedPageCount
    ) {
      throw new ApiProblem(409, "preview_not_approved");
    }

    const currentVersionHash = await computeBookVersionHash(preview);
    const hasChangedSinceDraft =
      order.book_version_hash !== null &&
      currentVersionHash !== order.book_version_hash;
    if (
      expectedVersionHash !== currentVersionHash ||
      (hasChangedSinceDraft && !acceptUpdatedVersion)
    ) {
      throw new ApiProblem(409, "book_version_changed");
    }

    const paidPageCount =
      order.mode === "preview_only"
        ? preview.includedPageCount
        : preview.includedPageCount + preview.queuedPhotoCount;
    if (paidPageCount < 1 || paidPageCount > MAX_BOOK_PAGES) {
      throw new ApiProblem(400, "too_many_pages");
    }
    const totalCents = calculateBookPriceCents(paidPageCount);

    const updateResult = await this.database
      .prepare(
        `UPDATE orders
         SET book_version_hash = ?,
             paid_page_count = ?,
             total_cents = ?,
             payer_name = ?,
             gift_message = ?
         WHERE order_id = ?
           AND status = 'pending'
           AND NOT EXISTS (
             SELECT 1 FROM orders WHERE book_id = ? AND status = 'paid'
           )`
      )
      .bind(
        currentVersionHash,
        paidPageCount,
        totalCents,
        payerName ?? null,
        giftMessage ?? null,
        order.order_id,
        order.book_id
      )
      .run();
    if ((updateResult.meta?.changes ?? 0) === 0) {
      throw new ApiProblem(409, "already_paid");
    }

    const baseLineItemName =
      locale === "fr"
        ? `Livre de coloriage imprimable Pictobook (${BASE_INCLUDED_PAGES} pages)`
        : `Pictobook Printable Coloring Book (${BASE_INCLUDED_PAGES} pages)`;
    const extraLineItemName =
      locale === "fr"
        ? "Pages de coloriage supplémentaires"
        : "Additional Coloring Pages";

    const lineItems: StripeCheckoutLineItem[] = [
      {
        name: baseLineItemName,
        unitAmountCents: BASE_PRICE_CENTS,
        quantity: 1,
        currency: order.currency,
      },
    ];
    if (paidPageCount > BASE_INCLUDED_PAGES) {
      lineItems.push({
        name: extraLineItemName,
        unitAmountCents: EXTRA_PAGE_CENTS,
        quantity: paidPageCount - BASE_INCLUDED_PAGES,
        currency: order.currency,
      });
    }

    const session = await this.stripe.createCheckoutSession({
      orderId: order.order_id,
      bookId: order.book_id,
      runId: order.run_id,
      userId: order.user_id,
      customerEmail: undefined,
      isGift: true,
      mode: order.mode,
      lineItems,
      successUrl,
      cancelUrl,
      locale,
      idempotencyKey: `${order.order_id}-${currentVersionHash.slice(0, 12)}-${nowDate.getTime()}`,
    });

    await this.database
      .prepare(
        `UPDATE orders
         SET stripe_checkout_session_id = ?
         WHERE order_id = ? AND status = 'pending'`
      )
      .bind(session.sessionId, order.order_id)
      .run();

    return {
      status: 200,
      body: {
        orderId: order.order_id,
        checkoutUrl: session.url,
        paidPageCount,
        totalCents,
        currency: order.currency,
      },
    };
  }

  private async buildPublicPreviewPages(
    pages: LiveBookPreviewPage[],
    localArtifactPrefix: string
  ): Promise<
    Array<{
      ordinal: number;
      previewUrl: string;
      thumbnailUrl: string | null;
    }>
  > {
    if (this.localCustomerApi) {
      return pages.map(page => ({
        ordinal: page.ordinal,
        previewUrl: `${localArtifactPrefix}/${encodeURIComponent(page.cleanArtifactId)}`,
        thumbnailUrl: page.thumbnailArtifactId
          ? `${localArtifactPrefix}/${encodeURIComponent(page.thumbnailArtifactId)}`
          : null,
      }));
    }
    return Promise.all(
      pages.map(async page => {
        const [cleanSigned, thumbSigned] = await Promise.all([
          this.signer.signDownload({
            objectKey: page.cleanObjectKey,
            expiresInSeconds: DOWNLOAD_EXPIRY_SECONDS,
          }),
          page.thumbnailObjectKey
            ? this.signer.signDownload({
                objectKey: page.thumbnailObjectKey,
                expiresInSeconds: DOWNLOAD_EXPIRY_SECONDS,
              })
            : Promise.resolve(null),
        ]);
        return {
          ordinal: page.ordinal,
          previewUrl: cleanSigned.url,
          thumbnailUrl: thumbSigned?.url ?? null,
        };
      })
    );
  }

  private async serveScopedLocalArtifact(
    pages: LiveBookPreviewPage[],
    artifactId: string
  ): Promise<Response> {
    const allowed = pages.some(
      page =>
        page.cleanArtifactId === artifactId ||
        page.thumbnailArtifactId === artifactId
    );
    if (!allowed) {
      throw new ApiProblem(404, "artifact_not_found");
    }
    const record = await this.database
      .prepare(
        `SELECT object_key, mime_type
         FROM artifacts
         WHERE artifact_id = ?
           AND artifact_kind IN ('candidate_clean', 'candidate_thumb')
           AND deleted_at IS NULL
         LIMIT 1`
      )
      .bind(artifactId)
      .first<{ object_key: string; mime_type: string }>();
    if (!record) {
      throw new ApiProblem(404, "artifact_not_found");
    }
    const object = await this.bucket.get(record.object_key);
    if (!object) {
      throw new ApiProblem(404, "artifact_not_found");
    }
    return new Response(object.body, {
      headers: {
        "Content-Type": record.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  async handleStripeWebhookEvent(
    event: StripeWebhookEvent,
    options?: { waitUntil?: (promise: Promise<unknown>) => void }
  ): Promise<ApiResponse> {
    if (
      event.type === "charge.refunded" ||
      event.type === "charge.dispute.created"
    ) {
      return this.handleStripeGiftVoucherRevocationEvent(event);
    }

    if (event.type !== "checkout.session.completed") {
      return { status: 200, body: { received: true } };
    }
    const session = event.data?.object;
    if (!session) {
      return { status: 200, body: { received: true } };
    }
    if (
      session.payment_status &&
      session.payment_status !== "paid" &&
      session.payment_status !== "no_payment_required"
    ) {
      return { status: 200, body: { received: true } };
    }

    const sessionId = typeof session.id === "string" ? session.id : null;
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : typeof session.payment_intent?.id === "string"
          ? session.payment_intent.id
          : null;

    if (session.metadata?.checkoutKind === "gift_voucher") {
      return this.handleGiftVoucherCheckoutCompleted(
        session,
        sessionId,
        paymentIntentId
      );
    }

    const metadataOrderId =
      typeof session.metadata?.orderId === "string"
        ? session.metadata.orderId
        : null;

    let order: {
      order_id: string;
      book_id: string;
      run_id: string;
      mode: OrderMode;
      status: OrderStatus;
      total_cents: number;
      currency: string;
      remainder_run_id: string | null;
    } | null = null;

    if (sessionId) {
      order = await this.database
        .prepare(
          `SELECT order_id, book_id, run_id, mode, status, total_cents, currency, remainder_run_id
           FROM orders
           WHERE stripe_checkout_session_id = ?
           LIMIT 1`
        )
        .bind(sessionId)
        .first();
    }
    if (!order && metadataOrderId) {
      order = await this.database
        .prepare(
          `SELECT order_id, book_id, run_id, mode, status, total_cents, currency, remainder_run_id
           FROM orders
           WHERE order_id = ?
           LIMIT 1`
        )
        .bind(metadataOrderId)
        .first();
    }
    if (!order) {
      if (sessionId) {
        const voucherBySession = await this.database
          .prepare(
            `SELECT voucher_id FROM gift_vouchers WHERE stripe_checkout_session_id = ? LIMIT 1`
          )
          .bind(sessionId)
          .first<{ voucher_id: string }>();
        if (voucherBySession) {
          return this.handleGiftVoucherCheckoutCompleted(
            session,
            sessionId,
            paymentIntentId
          );
        }
      }
      return { status: 200, body: { received: true } };
    }

    const now = this.isoNow();
    const payerEmail =
      typeof session.customer_details?.email === "string" &&
      session.customer_details.email.trim().length > 0
        ? session.customer_details.email.trim().toLowerCase()
        : null;
    const payerName =
      typeof session.customer_details?.name === "string" &&
      session.customer_details.name.trim().length > 0
        ? session.customer_details.name.trim().slice(0, 80)
        : null;
    const [transitionResult] = await this.database.batch([
      this.database
        .prepare(
          `UPDATE orders
           SET status = 'paid',
               paid_at = coalesce(paid_at, ?),
               stripe_payment_intent_id = coalesce(stripe_payment_intent_id, ?),
               stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ?),
               payer_email = coalesce(payer_email, ?),
               payer_name = coalesce(payer_name, ?)
           WHERE order_id = ?
             AND status = 'pending'
             AND NOT EXISTS (
               SELECT 1 FROM orders o2
               WHERE o2.book_id = orders.book_id
                 AND o2.status = 'paid'
                 AND o2.order_id <> orders.order_id
             )`
        )
        .bind(
          now,
          paymentIntentId,
          sessionId,
          payerEmail,
          payerName,
          order.order_id
        ),
      this.database
        .prepare(
          `UPDATE book_shares
           SET revoked_at = coalesce(revoked_at, ?)
           WHERE book_id = ?
             AND revoked_at IS NULL
             AND EXISTS (
               SELECT 1 FROM orders
               WHERE order_id = ? AND status = 'paid'
             )`
        )
        .bind(now, order.book_id, order.order_id),
    ]);

    const transitionedToPaid = (transitionResult?.meta.changes ?? 0) > 0;
    let backfilledPaidOrder = false;

    if (!transitionedToPaid && order.status === "paid") {
      const [backfillResult] = await this.database.batch([
        this.database
          .prepare(
            `UPDATE orders
             SET paid_at = coalesce(paid_at, ?),
                 stripe_payment_intent_id = coalesce(stripe_payment_intent_id, ?),
                 stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ?),
                 payer_email = coalesce(payer_email, ?),
                 payer_name = coalesce(payer_name, ?)
             WHERE order_id = ?
               AND status = 'paid'
               AND NOT EXISTS (
                 SELECT 1 FROM orders o2
                 WHERE o2.book_id = orders.book_id
                   AND o2.status = 'paid'
                   AND o2.order_id <> orders.order_id
               )`
          )
          .bind(
            now,
            paymentIntentId,
            sessionId,
            payerEmail,
            payerName,
            order.order_id
          ),
        this.database
          .prepare(
            `UPDATE book_shares
             SET revoked_at = coalesce(revoked_at, ?)
             WHERE book_id = ?
               AND revoked_at IS NULL
               AND EXISTS (
                 SELECT 1 FROM orders
                 WHERE order_id = ? AND status = 'paid'
               )`
          )
          .bind(now, order.book_id, order.order_id),
      ]);
      backfilledPaidOrder = (backfillResult?.meta.changes ?? 0) > 0;
    }

    if (
      (transitionedToPaid || backfilledPaidOrder) &&
      order.mode === "full_book" &&
      !order.remainder_run_id
    ) {
      await this.launchRemainderRunForOrder(
        order.book_id,
        order.run_id,
        order.order_id
      );
    }

    if (
      transitionedToPaid &&
      this.metaCapi &&
      session.metadata?.marketingConsent === "true"
    ) {
      const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
      const customerEmail =
        session.customer_details?.email ?? session.customer_email ?? undefined;
      const sendCapiPromise = this.metaCapi
        .sendPurchase({
          eventId: order.order_id,
          eventTimeSeconds: Math.floor(this.now().getTime() / 1000),
          eventSourceUrl: `${baseUrl}/books/new/preview`,
          valueCents: order.total_cents,
          currency: order.currency,
          customerEmail,
          fbp: session.metadata?.fbp,
          fbc: session.metadata?.fbc,
          clientUserAgent: session.metadata?.clientUserAgent,
          numItems: 1,
        })
        .catch(err => {
          console.warn("Meta CAPI Purchase event failed (non-blocking):", err);
        });

      if (options?.waitUntil) {
        options.waitUntil(sendCapiPromise);
      } else {
        await sendCapiPromise;
      }
    }

    return { status: 200, body: { received: true } };
  }

  private async handleGiftVoucherCheckoutCompleted(
    session: NonNullable<NonNullable<StripeWebhookEvent["data"]>["object"]>,
    sessionId: string | null,
    paymentIntentId: string | null
  ): Promise<ApiResponse> {
    const metadataVoucherId =
      typeof session.metadata?.voucherId === "string"
        ? session.metadata.voucherId
        : null;

    let voucher: { voucher_id: string; status: GiftVoucherStatus } | null =
      null;
    if (sessionId) {
      voucher = await this.database
        .prepare(
          `SELECT voucher_id, status
           FROM gift_vouchers
           WHERE stripe_checkout_session_id = ?
           LIMIT 1`
        )
        .bind(sessionId)
        .first<{ voucher_id: string; status: GiftVoucherStatus }>();
    }
    if (!voucher && metadataVoucherId) {
      voucher = await this.database
        .prepare(
          `SELECT voucher_id, status
           FROM gift_vouchers
           WHERE voucher_id = ?
           LIMIT 1`
        )
        .bind(metadataVoucherId)
        .first<{ voucher_id: string; status: GiftVoucherStatus }>();
    }
    if (!voucher) {
      return { status: 200, body: { received: true } };
    }

    const now = this.isoNow();
    const buyerEmail =
      typeof session.customer_details?.email === "string" &&
      session.customer_details.email.trim().length > 0
        ? session.customer_details.email.trim().toLowerCase()
        : null;
    const buyerName =
      typeof session.customer_details?.name === "string" &&
      session.customer_details.name.trim().length > 0
        ? session.customer_details.name.trim().slice(0, 80)
        : null;

    await this.database
      .prepare(
        `UPDATE gift_vouchers
         SET status = CASE WHEN status = 'pending_payment' THEN 'active' ELSE status END,
             paid_at = coalesce(paid_at, ?),
             stripe_payment_intent_id = coalesce(stripe_payment_intent_id, ?),
             stripe_checkout_session_id = coalesce(stripe_checkout_session_id, ?),
             buyer_email = coalesce(buyer_email, ?),
             buyer_name = coalesce(buyer_name, ?),
             updated_at = ?
         WHERE voucher_id = ?`
      )
      .bind(
        now,
        paymentIntentId,
        sessionId,
        buyerEmail,
        buyerName,
        now,
        voucher.voucher_id
      )
      .run();

    await this.sendGiftVoucherActivationEmails(voucher.voucher_id);

    return { status: 200, body: { received: true } };
  }

  private async sendGiftVoucherActivationEmails(
    voucherId: string
  ): Promise<void> {
    if (!this.emailClient) return;

    const voucher = await this.database
      .prepare(`SELECT * FROM gift_vouchers WHERE voucher_id = ? LIMIT 1`)
      .bind(voucherId)
      .first<GiftVoucherRow>();
    if (!voucher || voucher.status !== "active") return;

    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    const redeemUrl = `${baseUrl}/redeem/${encodeURIComponent(voucher.voucher_token)}`;
    const manageUrl = `${baseUrl}/gifts/${encodeURIComponent(voucher.voucher_id)}`;

    if (voucher.buyer_email && !voucher.buyer_email_sent_at) {
      let claimedTs: string | null = null;
      try {
        const claimTs = this.isoNow();
        const claim = await this.database
          .prepare(
            `UPDATE gift_vouchers
             SET buyer_email_sent_at = ?,
                 updated_at = ?
             WHERE voucher_id = ?
               AND status = 'active'
               AND buyer_email IS NOT NULL
               AND buyer_email_sent_at IS NULL`
          )
          .bind(claimTs, claimTs, voucher.voucher_id)
          .run();
        if ((claim.meta.changes ?? 0) === 1) {
          claimedTs = claimTs;
          const rendered = renderBuyerGiftConfirmationEmail({
            locale: voucher.locale,
            buyerName: voucher.buyer_name,
            recipientName: voucher.recipient_name,
            recipientEmail: voucher.recipient_email,
            pageCount: Number(voucher.page_count),
            totalCents: Number(voucher.total_cents),
            currency: voucher.currency,
            voucherCode: voucher.voucher_code,
            redeemUrl,
            manageUrl,
          });
          await this.emailClient.sendEmail({
            to: voucher.buyer_email,
            toName: voucher.buyer_name,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          });
        }
      } catch (error) {
        console.error(
          JSON.stringify({
            message: "gift voucher buyer confirmation email failed",
            voucherId: voucher.voucher_id,
            error: sanitizeEmailError(error),
          })
        );
        if (claimedTs) {
          try {
            await this.database
              .prepare(
                `UPDATE gift_vouchers
                 SET buyer_email_sent_at = NULL,
                     updated_at = ?
                 WHERE voucher_id = ? AND buyer_email_sent_at = ?`
              )
              .bind(this.isoNow(), voucher.voucher_id, claimedTs)
              .run();
          } catch (dbError) {
            console.error(
              JSON.stringify({
                message: "failed to roll back buyer email claim",
                voucherId: voucher.voucher_id,
                error: sanitizeEmailError(dbError),
              })
            );
          }
        }
      }
    }

    if (voucher.recipient_email && !voucher.recipient_email_sent_at) {
      let claimedTs: string | null = null;
      try {
        const claimTs = this.isoNow();
        const claim = await this.database
          .prepare(
            `UPDATE gift_vouchers
             SET recipient_email_sent_at = ?,
                 recipient_email_last_error = NULL,
                 updated_at = ?
             WHERE voucher_id = ?
               AND status = 'active'
               AND recipient_email IS NOT NULL
               AND recipient_email_sent_at IS NULL`
          )
          .bind(claimTs, claimTs, voucher.voucher_id)
          .run();
        if ((claim.meta.changes ?? 0) === 1) {
          claimedTs = claimTs;
          const rendered = renderRecipientGiftEmail({
            locale: voucher.locale,
            buyerName: voucher.buyer_name,
            recipientName: voucher.recipient_name,
            giftMessage: voucher.gift_message,
            pageCount: Number(voucher.page_count),
            voucherCode: voucher.voucher_code,
            redeemUrl,
          });
          await this.emailClient.sendEmail({
            to: voucher.recipient_email,
            toName: voucher.recipient_name,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          });
        }
      } catch (error) {
        const sanitizedError = sanitizeEmailError(error);
        console.error(
          JSON.stringify({
            message: "gift voucher recipient email failed",
            voucherId: voucher.voucher_id,
            error: sanitizedError,
          })
        );
        if (claimedTs) {
          try {
            await this.database
              .prepare(
                `UPDATE gift_vouchers
                 SET recipient_email_sent_at = NULL,
                     recipient_email_last_error = ?,
                     updated_at = ?
                 WHERE voucher_id = ? AND recipient_email_sent_at = ?`
              )
              .bind(
                sanitizedError,
                this.isoNow(),
                voucher.voucher_id,
                claimedTs
              )
              .run();
          } catch (dbError) {
            console.error(
              JSON.stringify({
                message: "failed to roll back recipient email claim",
                voucherId: voucher.voucher_id,
                error: sanitizeEmailError(dbError),
              })
            );
          }
        }
      }
    }
  }

  private async handleStripeGiftVoucherRevocationEvent(
    event: StripeWebhookEvent
  ): Promise<ApiResponse> {
    const obj = event.data?.object;
    if (!obj) {
      return { status: 200, body: { received: true } };
    }
    if (event.type === "charge.refunded" && obj.refunded !== true) {
      return { status: 200, body: { received: true } };
    }
    const paymentIntentId =
      typeof obj.payment_intent === "string"
        ? obj.payment_intent
        : typeof obj.payment_intent?.id === "string"
          ? obj.payment_intent.id
          : null;
    if (!paymentIntentId) {
      return { status: 200, body: { received: true } };
    }

    const voucher = await this.database
      .prepare(
        `SELECT voucher_id
         FROM gift_vouchers
         WHERE stripe_payment_intent_id = ?
         LIMIT 1`
      )
      .bind(paymentIntentId)
      .first<{ voucher_id: string }>();
    if (!voucher) {
      return { status: 200, body: { received: true } };
    }

    const targetStatus: GiftVoucherStatus =
      event.type === "charge.dispute.created" ? "disputed" : "refunded";
    const now = this.isoNow();
    await this.database.batch([
      this.database
        .prepare(
          `UPDATE gift_vouchers
           SET status = ?, updated_at = ?
           WHERE voucher_id = ?`
        )
        .bind(targetStatus, now, voucher.voucher_id),
      this.database
        .prepare(
          `UPDATE orders
           SET status = 'refunded'
           WHERE gift_voucher_id = ? AND status = 'paid'`
        )
        .bind(voucher.voucher_id),
    ]);
    return { status: 200, body: { received: true } };
  }

  private async findGiftVoucherByLookup(
    tokenOrCode: string
  ): Promise<GiftVoucherRow | null> {
    const lookup = normalizeVoucherLookup(tokenOrCode);
    if (!lookup) return null;
    if (lookup.kind === "code") {
      return this.database
        .prepare(`SELECT * FROM gift_vouchers WHERE voucher_code = ? LIMIT 1`)
        .bind(lookup.normalizedCode)
        .first<GiftVoucherRow>();
    }
    return this.database
      .prepare(`SELECT * FROM gift_vouchers WHERE voucher_token = ? LIMIT 1`)
      .bind(lookup.token)
      .first<GiftVoucherRow>();
  }

  private mapBuyerGiftVoucher(row: GiftVoucherRow): Record<string, unknown> {
    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    const revealRedeemCredentials = row.status !== "pending_payment";
    return {
      voucherId: row.voucher_id,
      status: row.status,
      pageCount: Number(row.page_count),
      baseIncludedPages: Number(row.base_included_pages),
      baseCents: Number(row.base_cents),
      extraPageCents: Number(row.extra_page_cents),
      totalCents: Number(row.total_cents),
      currency: row.currency,
      locale: row.locale,
      buyerName: row.buyer_name ?? null,
      buyerEmail: row.buyer_email ?? null,
      recipientName: row.recipient_name ?? null,
      recipientEmail: row.recipient_email ?? null,
      giftMessage: row.gift_message ?? null,
      voucherToken: revealRedeemCredentials ? row.voucher_token : null,
      voucherCode: revealRedeemCredentials ? row.voucher_code : null,
      redeemUrl: revealRedeemCredentials
        ? `${baseUrl}/redeem/${encodeURIComponent(row.voucher_token)}`
        : null,
      paidAt: row.paid_at ?? null,
      buyerEmailSentAt: row.buyer_email_sent_at ?? null,
      recipientEmailSentAt: row.recipient_email_sent_at ?? null,
      recipientEmailResendCount: Number(row.recipient_email_resend_count),
      claimedAt: row.claimed_at ?? null,
      redeemedAt: row.redeemed_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapRecipientGiftVoucher(
    row: GiftVoucherRow
  ): Record<string, unknown> {
    return {
      voucherId: row.voucher_id,
      status: row.status,
      pageCount: Number(row.page_count),
      currency: row.currency,
      locale: row.locale,
      buyerName: row.buyer_name ?? null,
      recipientName: row.recipient_name ?? null,
      giftMessage: row.gift_message ?? null,
      claimedAt: row.claimed_at ?? null,
      redeemedBookId: row.redeemed_book_id ?? null,
      redeemedOrderId: row.redeemed_order_id ?? null,
      redeemedAt: row.redeemed_at ?? null,
    };
  }

  private mapAdminGiftVoucher(row: GiftVoucherRow): Record<string, unknown> {
    return {
      voucherId: row.voucher_id,
      buyerUserId: row.buyer_user_id,
      voucherCode: row.voucher_code,
      status: row.status,
      pageCount: Number(row.page_count),
      totalCents: Number(row.total_cents),
      currency: row.currency,
      locale: row.locale,
      buyerName: row.buyer_name ?? null,
      buyerEmail: row.buyer_email ?? null,
      recipientName: row.recipient_name ?? null,
      recipientEmail: row.recipient_email ?? null,
      giftMessage: row.gift_message ?? null,
      stripeCheckoutSessionId: row.stripe_checkout_session_id ?? null,
      stripePaymentIntentId: row.stripe_payment_intent_id ?? null,
      paidAt: row.paid_at ?? null,
      buyerEmailSentAt: row.buyer_email_sent_at ?? null,
      recipientEmailSentAt: row.recipient_email_sent_at ?? null,
      recipientEmailResendCount: Number(row.recipient_email_resend_count),
      recipientEmailLastError: row.recipient_email_last_error ?? null,
      claimedByUserId: row.claimed_by_user_id ?? null,
      claimedAt: row.claimed_at ?? null,
      redeemedBookId: row.redeemed_book_id ?? null,
      redeemedOrderId: row.redeemed_order_id ?? null,
      redeemedAt: row.redeemed_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async getPublicGiftVoucher(tokenOrCode: string): Promise<ApiResponse> {
    const voucher = await this.findGiftVoucherByLookup(tokenOrCode);
    if (!voucher || voucher.status === "pending_payment") {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }
    if (voucher.status === "active" || voucher.status === "claimed") {
      return {
        status: 200,
        body: {
          voucherId: voucher.voucher_id,
          status: voucher.status,
          pageCount: Number(voucher.page_count),
          currency: voucher.currency,
          locale: voucher.locale,
          buyerName: voucher.buyer_name ?? null,
          recipientName: voucher.recipient_name ?? null,
          giftMessage: voucher.gift_message ?? null,
        },
      };
    }
    return {
      status: 200,
      body: {
        status: voucher.status,
        pageCount: Number(voucher.page_count),
        buyerName: null,
        recipientName: null,
        giftMessage: null,
      },
    };
  }

  createGiftVoucherCheckout(
    principal: Principal,
    key: string,
    input: {
      pageCount?: unknown;
      currency?: unknown;
      locale?: unknown;
      buyerName?: unknown;
      recipientName?: unknown;
      recipientEmail?: unknown;
      giftMessage?: unknown;
      successUrl?: unknown;
      cancelUrl?: unknown;
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      "create_gift_voucher_checkout",
      async stable => {
        const pageCount = validateGiftVoucherPageCount(input.pageCount);
        if (pageCount === null) {
          throw new ApiProblem(400, "invalid_gift_page_count");
        }
        let currency: CheckoutCurrency = DEFAULT_CHECKOUT_CURRENCY;
        if (input.currency !== undefined) {
          const normalizedCurrency = normalizeCheckoutCurrency(input.currency);
          if (!normalizedCurrency) {
            throw new ApiProblem(400, "invalid_checkout_currency");
          }
          currency = normalizedCurrency;
        }
        let locale: CheckoutLocale = DEFAULT_CHECKOUT_LOCALE;
        if (input.locale !== undefined) {
          const normalizedLocale = normalizeCheckoutLocale(input.locale);
          if (!normalizedLocale) {
            throw new ApiProblem(400, "invalid_checkout_locale");
          }
          locale = normalizedLocale;
        }
        const buyerName = validateOptionalGiftText(input.buyerName, 80);
        if (buyerName === undefined) {
          throw new ApiProblem(400, "invalid_buyer_name");
        }
        const recipientName = validateOptionalGiftText(input.recipientName, 80);
        if (recipientName === undefined) {
          throw new ApiProblem(400, "invalid_recipient_name");
        }
        const recipientEmail = validateOptionalGiftEmail(input.recipientEmail);
        if (recipientEmail === undefined) {
          throw new ApiProblem(400, "invalid_recipient_email");
        }
        const giftMessage = validateOptionalGiftText(input.giftMessage, 500);
        if (giftMessage === undefined) {
          throw new ApiProblem(400, "invalid_gift_message");
        }
        if (!this.stripe || !this.stripe.createGiftVoucherCheckoutSession) {
          throw new ApiProblem(503, "stripe_not_configured");
        }

        const voucherId = `voucher-${stable}`;
        const nowDate = this.now();
        const now = nowDate.toISOString();
        const windowStart = new Date(
          nowDate.getTime() - GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_WINDOW_MS
        ).toISOString();

        const recentCount = await this.database
          .prepare(
            `SELECT count(*) AS count
             FROM gift_vouchers
             WHERE buyer_user_id = ?
               AND created_at >= ?
               AND voucher_id <> ?`
          )
          .bind(principal.userId, windowStart, voucherId)
          .first<{ count: number }>();
        if (
          Number(recentCount?.count ?? 0) >=
          GIFT_VOUCHER_CHECKOUT_RATE_LIMIT_MAX
        ) {
          throw new ApiProblem(429, "gift_checkout_rate_limited");
        }

        const totalCents = calculateBookPriceCents(pageCount);
        const voucherToken = generateVoucherToken();
        const voucherCode = generateVoucherCode();
        const buyerEmail = principal.email?.trim().toLowerCase() ?? null;

        const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
        const defaultSuccessUrl = `${baseUrl}/gifts/${encodeURIComponent(voucherId)}?checkout=success`;
        const defaultCancelUrl = `${baseUrl}/gift?checkout=cancelled`;
        const successUrl = normalizeGiftVoucherRedirectUrl(
          input.successUrl,
          defaultSuccessUrl,
          this.appBaseUrl,
          voucherId,
          this.localCustomerApi
        );
        const cancelUrl = normalizeGiftVoucherRedirectUrl(
          input.cancelUrl,
          defaultCancelUrl,
          this.appBaseUrl,
          voucherId,
          this.localCustomerApi
        );

        const baseLineItemName =
          locale === "fr"
            ? `Carte cadeau livre de coloriage Pictobook (${BASE_INCLUDED_PAGES} pages)`
            : `Pictobook Coloring Book Gift Voucher (${BASE_INCLUDED_PAGES} pages)`;
        const extraLineItemName =
          locale === "fr"
            ? "Pages de coloriage supplémentaires"
            : "Additional Coloring Pages";

        const lineItems: StripeCheckoutLineItem[] = [
          {
            name: baseLineItemName,
            unitAmountCents: BASE_PRICE_CENTS,
            quantity: 1,
            currency,
          },
        ];
        if (pageCount > BASE_INCLUDED_PAGES) {
          lineItems.push({
            name: extraLineItemName,
            unitAmountCents: EXTRA_PAGE_CENTS,
            quantity: pageCount - BASE_INCLUDED_PAGES,
            currency,
          });
        }

        await this.database
          .prepare(
            `INSERT INTO gift_vouchers
               (voucher_id, buyer_user_id, voucher_token, voucher_code, status,
                page_count, base_included_pages, base_cents, extra_page_cents,
                total_cents, currency, locale, buyer_name, buyer_email,
                recipient_name, recipient_email, gift_message,
                created_at, updated_at)
             VALUES (?, ?, ?, ?, 'pending_payment',
                     ?, ?, ?, ?,
                     ?, ?, ?, ?, ?,
                     ?, ?, ?,
                     ?, ?)
             ON CONFLICT(voucher_id) DO NOTHING`
          )
          .bind(
            voucherId,
            principal.userId,
            voucherToken,
            voucherCode,
            pageCount,
            BASE_INCLUDED_PAGES,
            BASE_PRICE_CENTS,
            EXTRA_PAGE_CENTS,
            totalCents,
            currency,
            locale,
            buyerName,
            buyerEmail,
            recipientName,
            recipientEmail,
            giftMessage,
            now,
            now
          )
          .run();

        let session: CreateCheckoutSessionResult;
        try {
          session = await this.stripe.createGiftVoucherCheckoutSession({
            voucherId,
            buyerUserId: principal.userId,
            pageCount,
            customerEmail: buyerEmail ?? undefined,
            lineItems,
            successUrl,
            cancelUrl,
            locale,
            idempotencyKey: voucherId,
          });
        } catch (error) {
          await this.database
            .prepare(
              `DELETE FROM gift_vouchers
               WHERE voucher_id = ?
                 AND status = 'pending_payment'
                 AND stripe_checkout_session_id IS NULL`
            )
            .bind(voucherId)
            .run();
          throw error;
        }

        await this.database
          .prepare(
            `UPDATE gift_vouchers
             SET stripe_checkout_session_id = ?, updated_at = ?
             WHERE voucher_id = ? AND stripe_checkout_session_id IS NULL`
          )
          .bind(session.sessionId, this.isoNow(), voucherId)
          .run();

        return {
          status: 201,
          body: {
            voucherId,
            checkoutUrl: session.url,
            pageCount,
            totalCents,
            currency,
            locale,
          },
        };
      }
    );
  }

  async listSentGiftVouchers(principal: Principal): Promise<ApiResponse> {
    const result = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         WHERE buyer_user_id = ?
         ORDER BY created_at DESC, rowid DESC`
      )
      .bind(principal.userId)
      .all<GiftVoucherRow>();

    return {
      status: 200,
      body: {
        vouchers: result.results.map(row => this.mapBuyerGiftVoucher(row)),
      },
    };
  }

  async getSentGiftVoucher(
    principal: Principal,
    voucherId: string
  ): Promise<ApiResponse> {
    const row = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         WHERE voucher_id = ? AND buyer_user_id = ?
         LIMIT 1`
      )
      .bind(voucherId, principal.userId)
      .first<GiftVoucherRow>();
    if (!row) {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }
    return {
      status: 200,
      body: this.mapBuyerGiftVoucher(row),
    };
  }

  async resendSentGiftVoucherEmail(
    principal: Principal,
    voucherId: string
  ): Promise<ApiResponse> {
    const row = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         WHERE voucher_id = ? AND buyer_user_id = ?
         LIMIT 1`
      )
      .bind(voucherId, principal.userId)
      .first<GiftVoucherRow>();
    if (!row) {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }
    if (row.status !== "active") {
      throw new ApiProblem(409, "voucher_not_resendable");
    }
    if (!row.recipient_email) {
      throw new ApiProblem(400, "recipient_email_missing");
    }
    if (!this.emailClient) {
      throw new ApiProblem(503, "email_not_configured");
    }
    if (Number(row.recipient_email_resend_count) >= GIFT_VOUCHER_RESEND_MAX) {
      throw new ApiProblem(429, "resend_limit_reached");
    }

    const nowDate = this.now();
    const nowIso = nowDate.toISOString();
    const cooldownCutoffIso = new Date(
      nowDate.getTime() - GIFT_VOUCHER_RESEND_COOLDOWN_MS
    ).toISOString();

    if (
      row.recipient_email_sent_at &&
      row.recipient_email_sent_at > cooldownCutoffIso
    ) {
      throw new ApiProblem(429, "resend_cooldown_active");
    }

    const reservation = await this.database
      .prepare(
        `UPDATE gift_vouchers
         SET recipient_email_resend_count = recipient_email_resend_count + 1,
             recipient_email_sent_at = ?,
             recipient_email_last_error = NULL,
             updated_at = ?
         WHERE voucher_id = ?
           AND buyer_user_id = ?
           AND status = 'active'
           AND recipient_email IS NOT NULL
           AND recipient_email_resend_count < ?
           AND (recipient_email_sent_at IS NULL OR recipient_email_sent_at <= ?)`
      )
      .bind(
        nowIso,
        nowIso,
        voucherId,
        principal.userId,
        GIFT_VOUCHER_RESEND_MAX,
        cooldownCutoffIso
      )
      .run();

    if ((reservation.meta.changes ?? 0) === 0) {
      const latest = await this.database
        .prepare(
          `SELECT status, recipient_email, recipient_email_resend_count, recipient_email_sent_at
           FROM gift_vouchers
           WHERE voucher_id = ? AND buyer_user_id = ?
           LIMIT 1`
        )
        .bind(voucherId, principal.userId)
        .first<{
          status: GiftVoucherStatus;
          recipient_email: string | null;
          recipient_email_resend_count: number;
          recipient_email_sent_at: string | null;
        }>();
      if (!latest) {
        throw new ApiProblem(404, "gift_voucher_not_found");
      }
      if (latest.status !== "active") {
        throw new ApiProblem(409, "voucher_not_resendable");
      }
      if (!latest.recipient_email) {
        throw new ApiProblem(400, "recipient_email_missing");
      }
      if (
        Number(latest.recipient_email_resend_count) >= GIFT_VOUCHER_RESEND_MAX
      ) {
        throw new ApiProblem(429, "resend_limit_reached");
      }
      throw new ApiProblem(429, "resend_cooldown_active");
    }

    const baseUrl = this.appBaseUrl.replace(/\/+$/, "");
    const redeemUrl = `${baseUrl}/redeem/${encodeURIComponent(row.voucher_token)}`;
    const rendered = renderRecipientGiftEmail({
      locale: row.locale,
      buyerName: row.buyer_name,
      recipientName: row.recipient_name,
      giftMessage: row.gift_message,
      pageCount: Number(row.page_count),
      voucherCode: row.voucher_code,
      redeemUrl,
    });

    try {
      await this.emailClient.sendEmail({
        to: row.recipient_email,
        toName: row.recipient_name,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });
    } catch (error) {
      const sanitizedError = sanitizeEmailError(error);
      await this.database
        .prepare(
          `UPDATE gift_vouchers
           SET recipient_email_resend_count = CASE
                 WHEN recipient_email_resend_count > 0 THEN recipient_email_resend_count - 1
                 ELSE 0
               END,
               recipient_email_sent_at = ?,
               recipient_email_last_error = ?,
               updated_at = ?
           WHERE voucher_id = ? AND recipient_email_sent_at = ?`
        )
        .bind(
          row.recipient_email_sent_at,
          sanitizedError,
          this.isoNow(),
          voucherId,
          nowIso
        )
        .run();
      throw new ApiProblem(502, "email_delivery_failed");
    }

    const updated = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         WHERE voucher_id = ? AND buyer_user_id = ?
         LIMIT 1`
      )
      .bind(voucherId, principal.userId)
      .first<GiftVoucherRow>();
    if (!updated) {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }

    return {
      status: 200,
      body: this.mapBuyerGiftVoucher(updated),
    };
  }

  async claimGiftVoucher(
    principal: Principal,
    tokenOrCode: string
  ): Promise<ApiResponse> {
    const voucher = await this.findGiftVoucherByLookup(tokenOrCode);
    if (!voucher || voucher.status === "pending_payment") {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }

    const ensureAlphaInvite = async (voucherId: string, now: string) => {
      const email = principal.email?.trim().toLowerCase();
      if (!email) return;
      await this.database
        .prepare(
          `INSERT OR IGNORE INTO alpha_invites (email, note, invited_by, created_at)
           VALUES (?, ?, 'gift_voucher', ?)`
        )
        .bind(email, `gift_voucher:${voucherId}`, now)
        .run();
    };

    const now = this.isoNow();

    if (
      voucher.status === "claimed" &&
      voucher.claimed_by_user_id === principal.userId
    ) {
      await ensureAlphaInvite(voucher.voucher_id, now);
      return {
        status: 200,
        body: this.mapRecipientGiftVoucher(voucher),
      };
    }

    if (voucher.status === "claimed") {
      throw new ApiProblem(409, "voucher_already_claimed");
    }
    if (voucher.status === "redeemed") {
      throw new ApiProblem(409, "voucher_already_redeemed");
    }
    if (voucher.status !== "active") {
      throw new ApiProblem(409, "voucher_not_claimable");
    }

    const updated = await this.database
      .prepare(
        `UPDATE gift_vouchers
         SET status = 'claimed',
             claimed_by_user_id = ?,
             claimed_at = ?,
             updated_at = ?
         WHERE voucher_id = ? AND status = 'active'`
      )
      .bind(principal.userId, now, now, voucher.voucher_id)
      .run();

    if (updated.meta.changes === 0) {
      const latest = await this.database
        .prepare(`SELECT * FROM gift_vouchers WHERE voucher_id = ? LIMIT 1`)
        .bind(voucher.voucher_id)
        .first<GiftVoucherRow>();
      if (
        latest &&
        latest.status === "claimed" &&
        latest.claimed_by_user_id === principal.userId
      ) {
        await ensureAlphaInvite(latest.voucher_id, now);
        return {
          status: 200,
          body: this.mapRecipientGiftVoucher(latest),
        };
      }
      if (latest?.status === "claimed") {
        throw new ApiProblem(409, "voucher_already_claimed");
      }
      if (latest?.status === "redeemed") {
        throw new ApiProblem(409, "voucher_already_redeemed");
      }
      throw new ApiProblem(409, "voucher_not_claimable");
    }

    await ensureAlphaInvite(voucher.voucher_id, now);

    return {
      status: 200,
      body: this.mapRecipientGiftVoucher({
        ...voucher,
        status: "claimed",
        claimed_by_user_id: principal.userId,
        claimed_at: now,
        updated_at: now,
      }),
    };
  }

  async listMyGiftVouchers(principal: Principal): Promise<ApiResponse> {
    const result = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         WHERE claimed_by_user_id = ?
         ORDER BY claimed_at DESC, rowid DESC`
      )
      .bind(principal.userId)
      .all<GiftVoucherRow>();

    return {
      status: 200,
      body: {
        vouchers: result.results.map(row => this.mapRecipientGiftVoucher(row)),
      },
    };
  }

  redeemGiftVoucherOnBook(
    principal: Principal,
    key: string,
    bookId: string,
    input: {
      voucherId?: unknown;
      mode?: unknown;
      runId?: string;
    }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `redeem_gift:${bookId}`,
      async stable => {
        if (
          typeof input.voucherId !== "string" ||
          input.voucherId.trim().length === 0
        ) {
          throw new ApiProblem(400, "invalid_voucher_id");
        }
        const voucherId = input.voucherId.trim();
        if (input.mode !== "preview_only" && input.mode !== "full_book") {
          throw new ApiProblem(400, "invalid_checkout_mode");
        }
        const mode: OrderMode = input.mode;

        await this.requireOwnedBook(principal.userId, bookId);

        const primaryRun = input.runId
          ? await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
              )
              .bind(input.runId, bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>()
          : await this.database
              .prepare(
                `SELECT r.run_id, r.run_kind
                 FROM book_runs r
                 JOIN books b ON b.book_id = r.book_id
                 WHERE r.book_id = ? AND b.owner_id = ?
                   AND r.run_kind = 'primary'
                   AND NOT EXISTS (
                     SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
                   )
                 ORDER BY r.created_at DESC, r.rowid DESC
                 LIMIT 1`
              )
              .bind(bookId, principal.userId)
              .first<{ run_id: string; run_kind: BookRunKind }>();

        if (!primaryRun) throw new ApiProblem(404, "run_not_found");
        if (primaryRun.run_kind !== "primary") {
          throw new ApiProblem(409, "run_not_primary");
        }
        const primaryRunId = primaryRun.run_id;

        const existingPaid = await this.database
          .prepare(
            `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
          )
          .bind(bookId)
          .first<{ order_id: string }>();
        if (existingPaid) {
          throw new ApiProblem(409, "already_paid");
        }

        const reviewState = await this.inspectPrimaryRunReviewState(
          bookId,
          primaryRunId
        );
        if (
          reviewState.includedPageCount < 1 ||
          reviewState.humanApprovedPageCount !== reviewState.includedPageCount
        ) {
          throw new ApiProblem(409, "preview_not_approved");
        }

        const queuedPhotoCount = await this.countQueuedPhotos(primaryRunId);
        const bookPageCount =
          mode === "preview_only"
            ? reviewState.includedPageCount
            : reviewState.includedPageCount + queuedPhotoCount;

        const voucher = await this.database
          .prepare(
            `SELECT *
             FROM gift_vouchers
             WHERE voucher_id = ? AND claimed_by_user_id = ?
             LIMIT 1`
          )
          .bind(voucherId, principal.userId)
          .first<GiftVoucherRow>();
        if (!voucher) {
          throw new ApiProblem(404, "gift_voucher_not_found");
        }
        if (voucher.status === "redeemed") {
          throw new ApiProblem(409, "voucher_already_redeemed");
        }
        if (voucher.status !== "claimed") {
          throw new ApiProblem(409, "voucher_not_redeemable");
        }

        const giftPageCount = Number(voucher.page_count);
        if (bookPageCount > giftPageCount) {
          throw new ApiProblem(
            409,
            "gift_page_limit_exceeded",
            "gift_page_limit_exceeded",
            {
              error: "gift_page_limit_exceeded",
              giftPageCount,
              bookPageCount,
            }
          );
        }

        const orderId = `order-${stable}`;
        const now = this.isoNow();

        const batchResults = await this.database.batch([
          this.database
            .prepare(
              `INSERT INTO orders
                 (order_id, user_id, book_id, run_id, mode, status, paid_page_count,
                  base_included_pages, base_cents, extra_page_cents, total_cents,
                  currency, stripe_checkout_session_id, stripe_payment_intent_id,
                  remainder_run_id, created_at, paid_at, is_gift, gift_voucher_id)
               SELECT ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, 0, ?, NULL, NULL, NULL, ?, ?, 1, ?
               WHERE EXISTS (
                 SELECT 1 FROM gift_vouchers
                 WHERE voucher_id = ?
                   AND status = 'claimed'
                   AND claimed_by_user_id = ?
               )
               AND NOT EXISTS (
                 SELECT 1 FROM orders
                 WHERE book_id = ? AND status = 'paid'
               )`
            )
            .bind(
              orderId,
              principal.userId,
              bookId,
              primaryRunId,
              mode,
              giftPageCount,
              Number(voucher.base_included_pages),
              Number(voucher.base_cents),
              Number(voucher.extra_page_cents),
              voucher.currency,
              now,
              now,
              voucher.voucher_id,
              voucher.voucher_id,
              principal.userId,
              bookId
            ),
          this.database
            .prepare(
              `UPDATE gift_vouchers
               SET status = 'redeemed',
                   redeemed_book_id = ?,
                   redeemed_order_id = ?,
                   redeemed_at = ?,
                   updated_at = ?
               WHERE voucher_id = ?
                 AND status = 'claimed'
                 AND claimed_by_user_id = ?
                 AND EXISTS (
                   SELECT 1 FROM orders
                   WHERE order_id = ? AND gift_voucher_id = ?
                 )`
            )
            .bind(
              bookId,
              orderId,
              now,
              now,
              voucher.voucher_id,
              principal.userId,
              orderId,
              voucher.voucher_id
            ),
          this.database
            .prepare(
              `UPDATE book_shares
               SET revoked_at = coalesce(revoked_at, ?)
               WHERE book_id = ?
                 AND revoked_at IS NULL
                 AND EXISTS (
                   SELECT 1 FROM orders
                   WHERE order_id = ? AND book_id = ?
                 )`
            )
            .bind(now, bookId, orderId, bookId),
          this.database
            .prepare(
              `UPDATE orders
               SET status = 'failed'
               WHERE book_id = ?
                 AND status = 'pending'
                 AND order_id <> ?
                 AND EXISTS (
                   SELECT 1 FROM orders
                   WHERE order_id = ? AND book_id = ? AND status = 'paid'
                 )`
            )
            .bind(bookId, orderId, orderId, bookId),
        ]);

        const insertedOrder = (batchResults[0]?.meta.changes ?? 0) === 1;
        const updatedVoucher = (batchResults[1]?.meta.changes ?? 0) === 1;
        if (!insertedOrder || !updatedVoucher) {
          const [paidNow, latestVoucher] = await Promise.all([
            this.database
              .prepare(
                `SELECT order_id FROM orders WHERE book_id = ? AND status = 'paid' LIMIT 1`
              )
              .bind(bookId)
              .first<{ order_id: string }>(),
            this.database
              .prepare(
                `SELECT status FROM gift_vouchers WHERE voucher_id = ? LIMIT 1`
              )
              .bind(voucher.voucher_id)
              .first<{ status: GiftVoucherStatus }>(),
          ]);
          if (paidNow) {
            throw new ApiProblem(409, "already_paid");
          }
          if (latestVoucher?.status === "redeemed") {
            throw new ApiProblem(409, "voucher_already_redeemed");
          }
          throw new ApiProblem(409, "voucher_not_redeemable");
        }

        let remainderRunId: string | null = null;
        if (mode === "full_book" && queuedPhotoCount > 0) {
          remainderRunId = await this.launchRemainderRunForOrder(
            bookId,
            primaryRunId,
            orderId
          );
        }

        return {
          status: 201,
          body: {
            orderId,
            voucherId: voucher.voucher_id,
            bookId,
            runId: primaryRunId,
            mode,
            status: "paid",
            paidPageCount: giftPageCount,
            bookPageCount,
            totalCents: 0,
            currency: voucher.currency,
            remainderRunId,
            paidAt: now,
          },
        };
      }
    );
  }

  async listAdminGiftVouchers(): Promise<ApiResponse> {
    const result = await this.database
      .prepare(
        `SELECT *
         FROM gift_vouchers
         ORDER BY created_at DESC, rowid DESC`
      )
      .all<GiftVoucherRow>();

    return {
      status: 200,
      body: {
        vouchers: result.results.map(row => this.mapAdminGiftVoucher(row)),
      },
    };
  }

  async revokeAdminGiftVoucher(voucherId: string): Promise<ApiResponse> {
    const voucher = await this.database
      .prepare(`SELECT * FROM gift_vouchers WHERE voucher_id = ? LIMIT 1`)
      .bind(voucherId)
      .first<GiftVoucherRow>();
    if (!voucher) {
      throw new ApiProblem(404, "gift_voucher_not_found");
    }
    if (voucher.status === "redeemed") {
      throw new ApiProblem(409, "voucher_already_redeemed");
    }
    if (voucher.status === "refunded") {
      return {
        status: 200,
        body: this.mapAdminGiftVoucher(voucher),
      };
    }

    const now = this.isoNow();
    const result = await this.database
      .prepare(
        `UPDATE gift_vouchers
         SET status = 'refunded', updated_at = ?
         WHERE voucher_id = ? AND status <> 'redeemed'`
      )
      .bind(now, voucher.voucher_id)
      .run();
    if ((result.meta.changes ?? 0) === 0) {
      throw new ApiProblem(409, "voucher_already_redeemed");
    }

    return {
      status: 200,
      body: this.mapAdminGiftVoucher({
        ...voucher,
        status: "refunded",
        updated_at: now,
      }),
    };
  }

  async launchRemainderRunForOrder(
    bookId: string,
    primaryRunId: string,
    orderId: string
  ): Promise<string | null> {
    const existingOrder = await this.database
      .prepare(`SELECT remainder_run_id FROM orders WHERE order_id = ? LIMIT 1`)
      .bind(orderId)
      .first<{ remainder_run_id: string | null }>();
    if (existingOrder?.remainder_run_id) {
      return existingOrder.remainder_run_id;
    }

    const primaryRun = await this.database
      .prepare(
        `SELECT run_id, style_pack_version
         FROM book_runs
         WHERE run_id = ? AND book_id = ? AND run_kind = 'primary'`
      )
      .bind(primaryRunId, bookId)
      .first<{ run_id: string; style_pack_version: string }>();
    if (!primaryRun) return null;

    const queuedResult = await this.database
      .prepare(
        `SELECT ph.photo_id, ph.ordinal, ph.source_artifact_id
         FROM photos ph
         WHERE ph.run_id = ?1
           AND ph.source_artifact_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM pages p
             WHERE p.run_id = ph.run_id AND p.photo_id = ph.photo_id
           )
           AND NOT EXISTS (
             SELECT 1
             FROM book_runs cr
             JOIN photos cph ON cph.run_id = cr.run_id
             WHERE cr.parent_run_id = ph.run_id
               AND cr.run_kind = 'page_addition'
               AND cph.source_artifact_id = ph.source_artifact_id
           )
         ORDER BY ph.ordinal ASC`
      )
      .bind(primaryRunId)
      .all<{
        photo_id: string;
        ordinal: number;
        source_artifact_id: string;
      }>();

    if (queuedResult.results.length === 0) {
      return null;
    }

    const stable = (await sha256Hex(`remainder:${orderId}`)).slice(0, 32);
    const remainderRunId = `run-${stable}`;
    const now = this.isoNow();
    const costCeiling =
      queuedResult.results.length * this.maximumCostPerPageMicros();

    const statements: D1PreparedStatement[] = [
      this.database
        .prepare(
          `INSERT INTO book_runs
             (run_id, book_id, status, run_kind, parent_run_id, style_pack_version,
              cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
           VALUES (?, ?, 'created', 'page_addition', ?, ?, ?, 0, ?, ?, NULL)
           ON CONFLICT(run_id) DO NOTHING`
        )
        .bind(
          remainderRunId,
          bookId,
          primaryRunId,
          primaryRun.style_pack_version,
          costCeiling,
          now,
          now
        ),
      this.database
        .prepare(
          `INSERT INTO book_run_execution_configs
             (run_id, provider, model, style_judge_model, execution_profile,
              candidate_cost_micros, style_judge_cost_micros,
              initial_candidate_count, created_at)
           VALUES (?, ?, ?, ?, 'mock_pass_after_repair', ?, ?, ?, ?)
           ON CONFLICT(run_id) DO NOTHING`
        )
        .bind(
          remainderRunId,
          this.generation.provider,
          resolveImageModelForStylePack(
            primaryRun.style_pack_version,
            this.generation.provider,
            this.generation.model
          ),
          this.generation.styleJudgeModel,
          this.generation.candidateCostMicros,
          this.generation.styleJudgeCostMicros,
          this.generation.initialCandidateCount,
          now
        ),
    ];

    queuedResult.results.forEach((queued, index) => {
      const ordinal = index + 1;
      const photoId = `photo-${ordinal}-${stable}`;
      const pageId = `page-${ordinal}-${stable}`;
      statements.push(
        this.database
          .prepare(
            `INSERT INTO photos
               (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
             VALUES (?, ?, ?, ?, 'pending', ?)
             ON CONFLICT(photo_id) DO NOTHING`
          )
          .bind(
            photoId,
            remainderRunId,
            ordinal,
            queued.source_artifact_id,
            now
          ),
        this.database
          .prepare(
            `INSERT INTO pages
               (page_id, run_id, photo_id, state, initial_candidate_count,
                repair_round_count, approved_candidate_id, approval_source,
                terminal_reason, created_at, updated_at)
             VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)
             ON CONFLICT(page_id) DO NOTHING`
          )
          .bind(pageId, remainderRunId, photoId, now, now)
      );
    });

    statements.push(
      this.database
        .prepare(
          `UPDATE orders
           SET remainder_run_id = ?
           WHERE order_id = ? AND remainder_run_id IS NULL`
        )
        .bind(remainderRunId, orderId),
      this.database
        .prepare(
          `UPDATE books SET status = 'processing', updated_at = ? WHERE book_id = ?`
        )
        .bind(now, bookId)
    );

    await this.database.batch(statements);
    await this.launcher.start(remainderRunId);
    return remainderRunId;
  }

  private async countQueuedPhotos(primaryRunId: string): Promise<number> {
    return countQueuedPhotosForPrimaryRun(this.database, primaryRunId);
  }

  private async inspectPrimaryRunReviewState(
    bookId: string,
    primaryRunId: string
  ): Promise<{ includedPageCount: number; humanApprovedPageCount: number }> {
    const preview = await resolveLiveBookPreview(
      this.database,
      bookId,
      this.isoNow(),
      primaryRunId
    );
    return {
      includedPageCount: preview?.includedPageCount ?? 0,
      humanApprovedPageCount: preview?.humanApprovedPageCount ?? 0,
    };
  }

  reviewCandidate(
    principal: Principal,
    key: string,
    bookId: string,
    pageId: string,
    input: {
      candidateId: string;
      decision: "approved" | "rejected" | "changes_requested";
      notes?: string;
      originalPageId?: string;
    }
  ): Promise<ApiResponse> {
    const operation =
      input.originalPageId === undefined
        ? `review:${pageId}`
        : `review:${pageId}:slot:${input.originalPageId}:${input.candidateId}`;
    return this.mutate(principal, key, operation, async stable => {
      if (input.originalPageId !== undefined && input.decision !== "approved") {
        throw new ApiProblem(400, "invalid_review");
      }
      const row = await this.requireOwnedCandidate(
        principal.userId,
        bookId,
        pageId,
        input.candidateId
      );
      if (!isReviewDecision(input.decision)) {
        throw new ApiProblem(400, "invalid_review_decision");
      }
      if (input.decision === "approved") {
        return this.approveCandidate(
          principal,
          pageId,
          input.candidateId,
          stable,
          input.notes,
          bookId,
          input.originalPageId
        );
      }
      if (input.decision === "rejected" && row.state !== "needs_human_review") {
        throw new ApiProblem(409, "page_not_reviewable");
      }
      const reviewId = `review-${stable}`;
      const operationId = `review:${reviewId}`;
      const now = this.isoNow();
      await this.database.batch([
        this.database
          .prepare(
            `INSERT INTO operations
             (operation_id, run_id, page_id, operation_kind, status,
              semantic_attempt, infrastructure_retry_count, outcome_json,
              failure_class, created_at, updated_at, completed_at)
             VALUES (?, ?, ?, 'review', 'completed', 0, 0, ?, NULL, ?, ?, ?)
             ON CONFLICT(operation_id) DO NOTHING`
          )
          .bind(
            operationId,
            row.run_id,
            pageId,
            JSON.stringify({
              reviewId,
              candidateId: input.candidateId,
              decision: input.decision,
            }),
            now,
            now,
            now
          ),
        this.database
          .prepare(
            `INSERT INTO reviews
             (review_id, page_id, candidate_id, reviewer_id, decision, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(review_id) DO NOTHING`
          )
          .bind(
            reviewId,
            pageId,
            input.candidateId,
            principal.userId,
            input.decision,
            normalizeNotes(input.notes),
            now
          ),
      ]);
      if (input.decision === "rejected") {
        await this.database
          .prepare(
            `UPDATE pages SET state = 'rejected', terminal_reason = 'human_rejected',
               updated_at = ? WHERE page_id = ? AND state = 'needs_human_review'`
          )
          .bind(now, pageId)
          .run();
      }
      await this.insertAudit({
        id: `audit-${stable}`,
        runId: row.run_id,
        pageId,
        operationId,
        kind: "candidate_reviewed",
        actorId: principal.userId,
        payload: {
          reviewId,
          candidateId: input.candidateId,
          decision: input.decision,
        },
        now,
      });
      return {
        status: 201,
        body: {
          reviewId,
          pageId,
          candidateId: input.candidateId,
          decision: input.decision,
        },
      };
    });
  }

  private async approveCandidate(
    principal: Principal,
    pageId: string,
    candidateId: string,
    stableId: string,
    notes: string | undefined,
    bookId: string,
    originalPageId?: string
  ): Promise<ApiResponse> {
    const now = this.isoNow();
    const bindings = [
      pageId,
      candidateId,
      `review-${stableId}`,
      principal.userId,
      normalizeNotes(notes),
      now,
      originalPageId ?? null,
      bookId,
    ];
    // Resolve the current live descendant inside the same transaction that
    // creates the review. A concurrent exclusion, replacement, or regeneration
    // must win or lose before this batch, never between its reads and writes.
    const slotIsCurrent = `(?7 IS NULL OR EXISTS (
      WITH RECURSIVE replacements AS (
        SELECT p.page_id, p.run_id, l.source_page_id, l.source_run_id,
          ROW_NUMBER() OVER (
            PARTITION BY l.source_page_id ORDER BY r.created_at DESC, r.rowid ASC, ph.ordinal ASC
          ) AS priority
        FROM book_run_regenerations l
        JOIN book_runs r ON r.run_id = l.new_run_id AND r.book_id = ?8
        JOIN pages p ON p.run_id = r.run_id
        JOIN photos ph ON ph.photo_id = p.photo_id AND ph.run_id = p.run_id
        WHERE NOT EXISTS (
          SELECT 1 FROM upload_intents ui JOIN photos up ON up.photo_id = ui.photo_id
          WHERE ui.run_id = r.run_id AND up.source_artifact_id IS NULL AND ui.expires_at <= ?6
        )
      ), lineage(page_id, run_id) AS (
        SELECT p.page_id, p.run_id FROM pages p
        JOIN book_runs r ON r.run_id = p.run_id AND r.book_id = ?8
        JOIN books b ON b.book_id = r.book_id AND b.owner_id = ?4
        WHERE p.page_id = ?7 AND p.included = 1
          AND r.run_kind IN ('primary', 'page_addition')
          AND NOT EXISTS (
            SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = p.run_id
          )
        UNION
        SELECT child.page_id, child.run_id FROM lineage parent
        JOIN replacements child ON child.source_page_id = parent.page_id
          AND child.source_run_id = parent.run_id AND child.priority = 1
      )
      SELECT 1 FROM lineage page
      WHERE page.page_id = ?1 AND NOT EXISTS (
        SELECT 1 FROM replacements child WHERE child.source_page_id = page.page_id
      )
    ))`;
    const eligiblePage = `(p.state = 'needs_human_review' OR
      (p.state = 'approved' AND p.approved_candidate_id = ?2))`;
    const storedApproval = `FROM reviews r JOIN pages p ON p.page_id = r.page_id
      WHERE r.page_id = ?1 AND r.candidate_id = ?2 AND r.decision = 'approved'
        AND p.state = 'approved' AND p.approved_candidate_id = r.candidate_id
        AND ${slotIsCurrent}`;
    const reviewPayload = `json_object(
      'reviewId', r.review_id, 'candidateId', r.candidate_id, 'decision', r.decision
    )`;

    // The unique approval index chooses the winner across requests with
    // different idempotency keys. Build subsequent writes from that row
    // so a retry also completes an approval left by the previous split write.
    const [, , , , snapshot] = await this.database.batch<{
      state: string;
      slot_is_current: number;
      approved_candidate_id: string | null;
      review_id: string | null;
      review_candidate_id: string | null;
    }>([
      this.database
        .prepare(
          `INSERT INTO reviews
           (review_id, page_id, candidate_id, reviewer_id, decision, notes, created_at)
         SELECT ?3, p.page_id, ?2, ?4, 'approved', ?5, ?6
         FROM pages p WHERE p.page_id = ?1 AND ${eligiblePage} AND ${slotIsCurrent}
         ON CONFLICT(review_id) DO NOTHING
         ON CONFLICT(page_id) WHERE decision = 'approved' DO NOTHING`
        )
        .bind(...bindings),
      this.database
        .prepare(
          `UPDATE pages AS p SET state = 'approved', approved_candidate_id = ?2,
           approval_source = 'human', terminal_reason = NULL, updated_at = ?6
         WHERE p.page_id = ?1 AND ${eligiblePage} AND ${slotIsCurrent}
           AND p.approval_source IS NOT 'human'
           AND EXISTS (
             SELECT 1 FROM reviews r
             WHERE r.page_id = p.page_id AND r.candidate_id = ?2 AND r.decision = 'approved'
           )`
        )
        .bind(...bindings),
      this.database
        .prepare(
          `INSERT INTO operations
           (operation_id, run_id, page_id, operation_kind, status,
            semantic_attempt, infrastructure_retry_count, outcome_json,
            failure_class, created_at, updated_at, completed_at)
         SELECT 'review:' || r.review_id, p.run_id, p.page_id, 'review', 'completed',
           0, 0, ${reviewPayload}, NULL, r.created_at, r.created_at, r.created_at
         ${storedApproval}
         ON CONFLICT(operation_id) DO NOTHING`
        )
        .bind(...bindings),
      this.database
        .prepare(
          `INSERT INTO audit_events
           (audit_event_id, run_id, page_id, operation_id, event_kind,
            actor_type, actor_id, payload_json, created_at)
         SELECT 'audit-' || substr(r.review_id, 8), p.run_id, p.page_id,
           'review:' || r.review_id, 'candidate_reviewed', 'reviewer', r.reviewer_id,
           ${reviewPayload}, r.created_at
         ${storedApproval}
         ON CONFLICT(audit_event_id) DO NOTHING`
        )
        .bind(...bindings),
      this.database
        .prepare(
          `SELECT p.state, p.approved_candidate_id,
           r.review_id, r.candidate_id AS review_candidate_id, ${slotIsCurrent} AS slot_is_current
         FROM pages p LEFT JOIN reviews r ON r.page_id = p.page_id AND r.decision = 'approved'
         WHERE p.page_id = ?1`
        )
        .bind(...bindings),
    ]);

    const page = snapshot?.results[0];
    if (originalPageId !== undefined && page?.slot_is_current !== 1) {
      throw new ApiProblem(409, "page_selection_stale");
    }
    if (
      (page?.approved_candidate_id &&
        page.approved_candidate_id !== candidateId) ||
      (page?.review_candidate_id && page.review_candidate_id !== candidateId)
    ) {
      throw new ApiProblem(409, "page_already_approved");
    }
    if (page?.state !== "approved" || !page.review_id) {
      throw new ApiProblem(409, "page_not_reviewable");
    }
    return {
      status: 201,
      body: {
        reviewId: page.review_id,
        pageId,
        candidateId,
        decision: "approved",
      },
    };
  }

  regeneratePage(
    principal: Principal,
    key: string,
    bookId: string,
    pageId: string,
    requestedCostCeilingMicros?: number
  ): Promise<ApiResponse> {
    return this.mutate(principal, key, `regenerate:${pageId}`, async stable => {
      this.assertGenerationProviderAvailable();
      // Soft cap: two concurrent requests with different idempotency keys
      // could both read a count below the limit before either insert, letting
      // the cap be exceeded by one. Accepted (matches the idempotency-key
      // limitation elsewhere in this file); not a hard guarantee.
      const paidOrder = await this.database
        .prepare(
          `SELECT status, paid_page_count
           FROM orders
           WHERE book_id = ? AND status = 'paid'
           ORDER BY created_at DESC, rowid DESC
           LIMIT 1`
        )
        .bind(bookId)
        .first<{ status: string; paid_page_count: number }>();
      const regenerationLimit = calculateRegenerationLimit(
        paidOrder
          ? {
              status: paidOrder.status,
              paidPageCount: Number(paidOrder.paid_page_count),
            }
          : null
      );
      if (
        (await this.countRegenerations(
          bookId,
          principal.userId,
          "candidate_regeneration"
        )) >= regenerationLimit
      ) {
        throw new ApiProblem(403, "regeneration_limit_reached");
      }
      const costCeilingMicros =
        requestedCostCeilingMicros ?? this.maximumCostPerPageMicros();
      if (
        !Number.isSafeInteger(costCeilingMicros) ||
        costCeilingMicros < 3_000
      ) {
        throw new ApiProblem(400, "invalid_cost_ceiling");
      }
      const source = await this.database
        .prepare(
          `SELECT p.run_id AS source_run_id, p.photo_id, ph.source_artifact_id,
                  r.style_pack_version
           FROM pages p
           JOIN book_runs r ON r.run_id = p.run_id
           JOIN books b ON b.book_id = r.book_id
           JOIN photos ph ON ph.photo_id = p.photo_id
           WHERE p.page_id = ? AND r.book_id = ? AND b.owner_id = ?`
        )
        .bind(pageId, bookId, principal.userId)
        .first<{
          source_run_id: string;
          photo_id: string;
          source_artifact_id: string | null;
          style_pack_version: string;
        }>();
      if (!source) throw new ApiProblem(404, "page_not_found");
      if (!source.source_artifact_id) {
        throw new ApiProblem(409, "source_artifact_missing");
      }
      const feedback = await this.collectRegenerationFeedback(pageId);
      const runId = `run-${stable}`;
      const photoId = `photo-1-${stable}`;
      const newPageId = `page-1-${stable}`;
      const now = this.isoNow();
      await this.database.batch([
        this.database
          .prepare(
            `INSERT INTO book_runs
             (run_id, book_id, status, run_kind, parent_run_id, style_pack_version, cost_ceiling_micros,
              cost_spent_micros, created_at, updated_at, completed_at)
             VALUES (?, ?, 'created', 'candidate_regeneration', ?, ?, ?, 0, ?, ?, NULL)
             ON CONFLICT(run_id) DO NOTHING`
          )
          .bind(
            runId,
            bookId,
            source.source_run_id,
            source.style_pack_version,
            costCeilingMicros,
            now,
            now
          ),
        this.database
          .prepare(
            `INSERT INTO book_run_execution_configs
             (run_id, provider, model, style_judge_model, execution_profile,
              candidate_cost_micros, style_judge_cost_micros,
              initial_candidate_count, created_at)
             VALUES (?, ?, ?, ?, 'mock_pass_after_repair', ?, ?, ?, ?)
             ON CONFLICT(run_id) DO NOTHING`
          )
          .bind(
            runId,
            this.generation.provider,
            resolveImageModelForStylePack(
              source.style_pack_version,
              this.generation.provider,
              this.generation.model
            ),
            this.generation.styleJudgeModel,
            this.generation.candidateCostMicros,
            this.generation.styleJudgeCostMicros,
            this.generation.initialCandidateCount,
            now
          ),
        this.database
          .prepare(
            `INSERT INTO photos
             (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
             VALUES (?, ?, 1, ?, 'pending', ?) ON CONFLICT(photo_id) DO NOTHING`
          )
          .bind(photoId, runId, source.source_artifact_id, now),
        this.database
          .prepare(
            `INSERT INTO pages
             (page_id, run_id, photo_id, state, initial_candidate_count,
              repair_round_count, approved_candidate_id, approval_source,
              terminal_reason, created_at, updated_at)
             VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)
             ON CONFLICT(page_id) DO NOTHING`
          )
          .bind(newPageId, runId, photoId, now, now),
        this.database
          .prepare(
            `INSERT INTO book_run_regenerations
             (new_run_id, source_run_id, source_page_id, requested_by, created_at, feedback_json, kind)
             VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(new_run_id) DO NOTHING`
          )
          .bind(
            runId,
            source.source_run_id,
            pageId,
            principal.userId,
            now,
            JSON.stringify(feedback),
            "candidate_regeneration"
          ),
        this.database
          .prepare(
            "UPDATE books SET status = 'processing', updated_at = ? WHERE book_id = ?"
          )
          .bind(now, bookId),
      ]);
      await this.launcher.start(runId);
      return {
        status: 202,
        body: { bookId, sourcePageId: pageId, runId, pageId: newPageId },
      };
    });
  }

  createPhotoReplacement(
    principal: Principal,
    key: string,
    bookId: string,
    pageId: string,
    input: PhotoUploadInput
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `photo_replacement:${pageId}`,
      async stable => {
        this.assertGenerationProviderAvailable();
        validatePhotos([input]);
        const source = await this.database
          .prepare(
            `SELECT p.run_id AS source_run_id, p.state, r.style_pack_version
             FROM pages p
             JOIN book_runs r ON r.run_id = p.run_id
             JOIN books b ON b.book_id = r.book_id
             WHERE p.page_id = ? AND r.book_id = ? AND b.owner_id = ?`
          )
          .bind(pageId, bookId, principal.userId)
          .first<{
            source_run_id: string;
            state: string;
            style_pack_version: string;
          }>();
        if (!source) throw new ApiProblem(404, "page_not_found");
        if (
          !["intake_rejected", "intake_needs_review"].includes(source.state)
        ) {
          throw new ApiProblem(409, "page_not_replaceable");
        }
        // Replacing a photo that failed at intake happens before any coloring
        // page is generated, so it is not capped at 3 per book.
        const runId = `run-${stable}`;
        const photoId = `photo-1-${stable}`;
        const newPageId = `page-1-${stable}`;
        const artifactId = `source:${photoId}`;
        const objectKey = objectKeys.sourcePhoto({
          bookId,
          runId,
          photoId,
          revision: "v1",
        });
        const now = this.isoNow();
        const costCeilingMicros = this.maximumCostPerPageMicros();
        const intent: UploadIntentRow = {
          upload_intent_id: `upload-1-${stable}`,
          book_id: bookId,
          run_id: runId,
          photo_id: photoId,
          artifact_id: artifactId,
          object_key: objectKey,
          content_type: input.contentType,
          byte_size: input.byteSize,
          sha256: input.sha256,
          expires_at: new Date(
            this.now().getTime() + UPLOAD_EXPIRY_SECONDS * 1000
          ).toISOString(),
          completed_at: null,
          created_at: now,
        };
        await this.database.batch([
          this.database
            .prepare(
              `INSERT INTO book_runs
               (run_id, book_id, status, run_kind, parent_run_id, style_pack_version, cost_ceiling_micros,
                cost_spent_micros, created_at, updated_at, completed_at)
               VALUES (?, ?, 'created', 'photo_replacement', ?, ?, ?, 0, ?, ?, NULL)
               ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(
              runId,
              bookId,
              source.source_run_id,
              source.style_pack_version,
              costCeilingMicros,
              now,
              now
            ),
          this.database
            .prepare(
              `INSERT INTO book_run_execution_configs
               (run_id, provider, model, style_judge_model, execution_profile,
                candidate_cost_micros, style_judge_cost_micros,
                initial_candidate_count, created_at)
               VALUES (?, ?, ?, ?, 'mock_pass_after_repair', ?, ?, ?, ?)
               ON CONFLICT(run_id) DO NOTHING`
            )
            .bind(
              runId,
              this.generation.provider,
              resolveImageModelForStylePack(
                source.style_pack_version,
                this.generation.provider,
                this.generation.model
              ),
              this.generation.styleJudgeModel,
              this.generation.candidateCostMicros,
              this.generation.styleJudgeCostMicros,
              this.generation.initialCandidateCount,
              now
            ),
          this.database
            .prepare(
              `INSERT INTO photos
               (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
               VALUES (?, ?, 1, NULL, 'pending', ?) ON CONFLICT(photo_id) DO NOTHING`
            )
            .bind(photoId, runId, now),
          this.database
            .prepare(
              `INSERT INTO pages
               (page_id, run_id, photo_id, state, initial_candidate_count,
                repair_round_count, approved_candidate_id, approval_source,
                terminal_reason, created_at, updated_at)
               VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)
               ON CONFLICT(page_id) DO NOTHING`
            )
            .bind(newPageId, runId, photoId, now, now),
          this.database
            .prepare(
              `INSERT INTO upload_intents
               (upload_intent_id, owner_id, book_id, run_id, photo_id, artifact_id,
                object_key, content_type, byte_size, sha256, expires_at,
                completed_at, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
               ON CONFLICT(upload_intent_id) DO NOTHING`
            )
            .bind(
              intent.upload_intent_id,
              principal.userId,
              bookId,
              runId,
              photoId,
              artifactId,
              objectKey,
              input.contentType,
              input.byteSize,
              input.sha256,
              intent.expires_at,
              now
            ),
          this.database
            .prepare(
              `INSERT INTO book_run_regenerations
               (new_run_id, source_run_id, source_page_id, requested_by, created_at, feedback_json, kind)
               VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(new_run_id) DO NOTHING`
            )
            .bind(
              runId,
              source.source_run_id,
              pageId,
              principal.userId,
              now,
              JSON.stringify({}),
              "photo_replacement"
            ),
        ]);
        const upload = await this.signIntent(intent);
        return {
          status: 201,
          body: {
            bookId,
            runId,
            pageId: newPageId,
            sourcePageId: pageId,
            upload,
          },
        };
      }
    );
  }

  private async countRegenerations(
    bookId: string,
    requestedBy: string,
    kind: "candidate_regeneration" | "photo_replacement"
  ): Promise<number> {
    if (kind === "photo_replacement") {
      // A photo replacement's upload may never complete (tab closed,
      // network drop, the 15-minute upload window passes). Don't let an
      // abandoned, expired replacement permanently count against the cap.
      const row = await this.database
        .prepare(
          `SELECT count(*) AS count FROM book_run_regenerations br
           JOIN book_runs r ON r.run_id = br.new_run_id
           JOIN upload_intents ui ON ui.run_id = br.new_run_id
           WHERE r.book_id = ? AND br.requested_by = ? AND br.kind = ?
             AND (ui.completed_at IS NOT NULL OR ui.expires_at > ?)`
        )
        .bind(bookId, requestedBy, kind, this.isoNow())
        .first<{ count: number }>();
      return row?.count ?? 0;
    }
    // candidate_regeneration reuses an existing artifact; there is no
    // upload-window concept to exclude, so count every row as today.
    const row = await this.database
      .prepare(
        `SELECT count(*) AS count FROM book_run_regenerations br
         JOIN book_runs r ON r.run_id = br.new_run_id
         WHERE r.book_id = ? AND br.requested_by = ? AND br.kind = ?`
      )
      .bind(bookId, requestedBy, kind)
      .first<{ count: number }>();
    return row?.count ?? 0;
  }

  private assertGenerationProviderAvailable(): void {
    if (
      !Number.isInteger(this.generation.initialCandidateCount) ||
      this.generation.initialCandidateCount < MIN_INITIAL_CANDIDATE_COUNT ||
      this.generation.initialCandidateCount > MAX_INITIAL_CANDIDATE_COUNT
    ) {
      throw new ApiProblem(503, "initial_candidate_count_not_configured");
    }
    if (
      this.generation.provider === "gemini" &&
      !this.generation.apiKeyConfigured
    ) {
      throw new ApiProblem(503, "gemini_provider_not_configured");
    }
    if (
      this.generation.provider === "gemini" &&
      (!Number.isSafeInteger(this.generation.candidateCostMicros) ||
        this.generation.candidateCostMicros < 1)
    ) {
      throw new ApiProblem(503, "gemini_cost_estimate_not_configured");
    }
    if (
      this.generation.provider === "gemini" &&
      (!Number.isSafeInteger(this.generation.styleJudgeCostMicros) ||
        this.generation.styleJudgeCostMicros < 1)
    ) {
      throw new ApiProblem(503, "gemini_style_qa_cost_estimate_not_configured");
    }
  }

  private maximumCostPerPageMicros(): number {
    if (this.generation.provider !== "gemini") return 7_000;
    return maximumPageCostMicros(
      this.generation.initialCandidateCount,
      this.generation.candidateCostMicros,
      this.generation.styleJudgeCostMicros
    );
  }

  private async collectRegenerationFeedback(
    pageId: string
  ): Promise<Record<string, unknown>> {
    const qa = await this.database
      .prepare(
        `SELECT c.candidate_id, q.qa_kind, q.status, q.overall_score, q.artifact_id
       FROM candidates c JOIN qa_results q ON q.candidate_id = c.candidate_id
       WHERE c.page_id = ? ORDER BY q.created_at DESC LIMIT 12`
      )
      .bind(pageId)
      .all<{
        candidate_id: string;
        qa_kind: "print" | "style";
        status: string;
        overall_score: number | null;
        artifact_id: string | null;
      }>();
    const findings: Array<Record<string, unknown>> = [];
    for (const result of qa.results) {
      let detail: unknown;
      if (result.artifact_id) {
        try {
          const artifact = await this.artifacts.read(result.artifact_id);
          detail = JSON.parse(await artifact.object.text());
        } catch {
          detail = undefined;
        }
      }
      findings.push({
        candidateId: result.candidate_id,
        qaKind: result.qa_kind,
        status: result.status,
        score: result.overall_score,
        ...(detail === undefined ? {} : { details: detail }),
      });
    }
    const reviews = await this.database
      .prepare(
        `SELECT candidate_id, decision, notes, created_at FROM reviews
       WHERE page_id = ? ORDER BY created_at DESC LIMIT 12`
      )
      .bind(pageId)
      .all<{
        candidate_id: string;
        decision: string;
        notes: string | null;
        created_at: string;
      }>();
    return {
      sourcePageId: pageId,
      judgeFindings: findings,
      reviewerNotes: reviews.results
        .filter(review => review.notes?.trim())
        .map(review => ({
          candidateId: review.candidate_id,
          decision: review.decision,
          notes: review.notes!.slice(0, 2000),
        })),
    };
  }

  promoteCanonical(
    principal: Principal,
    key: string,
    bookId: string,
    candidateId: string,
    input: { reviewId: string; stylePackVersion: string }
  ): Promise<ApiResponse> {
    return this.mutate(
      principal,
      key,
      `canonical:${candidateId}`,
      async stable => {
        if (!isSafeId(input.stylePackVersion)) {
          throw new ApiProblem(400, "invalid_style_pack_version");
        }
        const candidate = await this.database
          .prepare(
            `SELECT c.page_id, c.clean_artifact_id, p.run_id
           FROM candidates c
           JOIN pages p ON p.page_id = c.page_id
           JOIN book_runs r ON r.run_id = p.run_id
           JOIN books b ON b.book_id = r.book_id
           JOIN reviews v ON v.review_id = ? AND v.candidate_id = c.candidate_id
             AND v.decision = 'approved'
           WHERE c.candidate_id = ? AND r.book_id = ? AND b.owner_id = ?`
          )
          .bind(input.reviewId, candidateId, bookId, principal.userId)
          .first<{
            page_id: string;
            clean_artifact_id: string | null;
            run_id: string;
          }>();
        if (!candidate) throw new ApiProblem(404, "approved_review_not_found");
        if (!candidate.clean_artifact_id) {
          throw new ApiProblem(409, "candidate_artifact_missing");
        }
        const existingReference = await this.database
          .prepare(
            `SELECT canonical_reference_id, style_pack_revision
             FROM canonical_references
             WHERE candidate_id = ? AND style_pack_version = ?
               AND retired_at IS NULL`
          )
          .bind(candidateId, input.stylePackVersion)
          .first<{
            canonical_reference_id: string;
            style_pack_revision: number;
          }>();
        if (existingReference) {
          return {
            status: 200,
            body: {
              canonicalReferenceId: existingReference.canonical_reference_id,
              candidateId,
              stylePackVersion: input.stylePackVersion,
              stylePackRevision: existingReference.style_pack_revision,
            },
          };
        }
        const revisionRow = await this.database
          .prepare(
            `SELECT coalesce(max(style_pack_revision), 0) + 1 AS revision
           FROM canonical_references WHERE style_pack_version = ?`
          )
          .bind(input.stylePackVersion)
          .first<{ revision: number }>();
        const revision = revisionRow?.revision ?? 1;
        const canonicalReferenceId = `canonical-${stable}`;
        const operationId = `canonical:${canonicalReferenceId}`;
        const now = this.isoNow();
        await this.database.batch([
          this.database
            .prepare(
              `INSERT INTO operations
             (operation_id, run_id, page_id, operation_kind, status,
              semantic_attempt, infrastructure_retry_count, outcome_json,
              failure_class, created_at, updated_at, completed_at)
             VALUES (?, ?, ?, 'canonical_promotion', 'completed', 0, 0, ?, NULL, ?, ?, ?)
             ON CONFLICT(operation_id) DO NOTHING`
            )
            .bind(
              operationId,
              candidate.run_id,
              candidate.page_id,
              JSON.stringify({ canonicalReferenceId, candidateId }),
              now,
              now,
              now
            ),
          this.database
            .prepare(
              `INSERT INTO canonical_references
             (canonical_reference_id, review_id, candidate_id, style_pack_version,
              style_pack_revision, artifact_id, promoted_by, promoted_at, retired_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(canonical_reference_id) DO NOTHING`
            )
            .bind(
              canonicalReferenceId,
              input.reviewId,
              candidateId,
              input.stylePackVersion,
              revision,
              candidate.clean_artifact_id,
              principal.userId,
              now
            ),
        ]);
        await this.insertAudit({
          id: `audit-${stable}`,
          runId: candidate.run_id,
          pageId: candidate.page_id,
          operationId,
          kind: "canonical_promoted",
          actorId: principal.userId,
          payload: { canonicalReferenceId, candidateId, revision },
          now,
        });
        return {
          status: 201,
          body: {
            canonicalReferenceId,
            candidateId,
            stylePackVersion: input.stylePackVersion,
            stylePackRevision: revision,
          },
        };
      }
    );
  }

  async getArtifactAccess(
    principal: Principal,
    artifactId: string
  ): Promise<ApiResponse> {
    const artifact = await this.database
      .prepare(
        `SELECT a.object_key FROM artifacts a
         JOIN book_runs r ON r.run_id = a.run_id
         JOIN books b ON b.book_id = r.book_id
         WHERE a.artifact_id = ? AND a.deleted_at IS NULL AND b.owner_id = ?`
      )
      .bind(artifactId, principal.userId)
      .first<{ object_key: string }>();
    if (!artifact) throw new ApiProblem(404, "artifact_not_found");
    if (this.localCustomerApi) {
      return {
        status: 200,
        body: {
          artifactId,
          access: {
            url: `/v1/artifacts/${encodeURIComponent(artifactId)}/content`,
            method: "GET",
            headers: {},
            expiresAt: new Date(
              this.now().getTime() + DOWNLOAD_EXPIRY_SECONDS * 1000
            ).toISOString(),
          },
        },
      };
    }
    const access = await this.signer.signDownload({
      objectKey: artifact.object_key,
      expiresInSeconds: DOWNLOAD_EXPIRY_SECONDS,
    });
    return { status: 200, body: { artifactId, access } };
  }

  async acceptLocalUpload(
    principal: Principal,
    bookId: string,
    runId: string,
    uploadIntentId: string,
    request: Request
  ): Promise<ApiResponse> {
    if (!this.localCustomerApi) throw new ApiProblem(404, "route_not_found");
    const intent = await this.database
      .prepare(
        `SELECT ui.object_key, ui.artifact_id, ui.content_type, ui.byte_size,
                ui.sha256, ui.run_id, ui.expires_at
         FROM upload_intents ui JOIN books b ON b.book_id = ui.book_id
         JOIN book_runs r ON r.run_id = ui.run_id AND r.book_id = ui.book_id
         WHERE ui.owner_id = ? AND b.owner_id = ? AND ui.book_id = ?
           AND ui.run_id = ? AND ui.upload_intent_id = ?
           AND ui.completed_at IS NULL AND r.status = 'created'`
      )
      .bind(principal.userId, principal.userId, bookId, runId, uploadIntentId)
      .first<{
        object_key: string;
        artifact_id: string;
        content_type: string;
        byte_size: number;
        sha256: string;
        run_id: string;
        expires_at: string;
      }>();
    if (!intent) throw new ApiProblem(404, "upload_intent_not_found");
    if (intent.expires_at <= this.isoNow()) {
      throw new ApiProblem(410, "upload_intent_expired");
    }
    if (request.headers.get("content-type") !== intent.content_type) {
      throw new ApiProblem(400, "upload_content_type_mismatch");
    }
    const bytes = await readBodyAtMost(request, intent.byte_size);
    if (bytes.byteLength !== intent.byte_size) {
      throw new ApiProblem(400, "upload_size_mismatch");
    }
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest), byte =>
      byte.toString(16).padStart(2, "0")
    ).join("");
    if (sha256 !== intent.sha256) {
      throw new ApiProblem(400, "upload_checksum_mismatch");
    }
    await this.bucket.put(intent.object_key, bytes, {
      httpMetadata: { contentType: intent.content_type },
      customMetadata: {
        artifactId: intent.artifact_id,
        runId: intent.run_id,
        sha256: intent.sha256,
      },
    });
    return {
      status: 201,
      body: { uploadIntentId, status: "uploaded" },
    };
  }

  async readLocalArtifact(
    principal: Principal,
    artifactId: string
  ): Promise<Response> {
    if (!this.localCustomerApi) throw new ApiProblem(404, "route_not_found");
    const record = await this.database
      .prepare(
        `SELECT a.object_key, a.mime_type FROM artifacts a
         JOIN book_runs r ON r.run_id = a.run_id
         JOIN books b ON b.book_id = r.book_id
         WHERE a.artifact_id = ? AND a.deleted_at IS NULL AND b.owner_id = ?`
      )
      .bind(artifactId, principal.userId)
      .first<{ object_key: string; mime_type: string }>();
    if (!record) throw new ApiProblem(404, "artifact_not_found");
    const object = await this.bucket.get(record.object_key);
    if (!object) throw new ApiProblem(404, "artifact_not_found");
    return new Response(object.body, {
      headers: {
        "Content-Type": record.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  private async signIntent(intent: UploadIntentRow) {
    if (this.localCustomerApi) {
      const access: SignedArtifactRequest = {
        url: `/v1/books/${encodeURIComponent(intent.book_id)}/runs/${encodeURIComponent(intent.run_id)}/upload-intents/${encodeURIComponent(intent.upload_intent_id)}/content`,
        method: "PUT",
        headers: { "Content-Type": intent.content_type },
        expiresAt: intent.expires_at,
      };
      return {
        uploadIntentId: intent.upload_intent_id,
        photoId: intent.photo_id,
        artifactId: intent.artifact_id,
        uploadUrl: access.url,
        expiresAt: access.expiresAt,
        requiredHeaders: access.headers,
      };
    }
    const upload = await this.signer.signUpload({
      objectKey: intent.object_key,
      contentType: intent.content_type,
      byteSize: intent.byte_size,
      sha256: intent.sha256,
      artifactId: intent.artifact_id,
      runId: intent.run_id,
      expiresInSeconds: UPLOAD_EXPIRY_SECONDS,
    });
    return {
      uploadIntentId: intent.upload_intent_id,
      photoId: intent.photo_id,
      artifactId: intent.artifact_id,
      uploadUrl: upload.url,
      expiresAt: upload.expiresAt,
      requiredHeaders: upload.headers,
    };
  }

  private async mutate(
    principal: Principal,
    key: string,
    operation: string,
    execute: (stableId: string) => Promise<ApiResponse>
  ): Promise<ApiResponse> {
    if (!/^[A-Za-z0-9._:-]{8,200}$/.test(key)) {
      throw new ApiProblem(400, "invalid_idempotency_key");
    }
    let existing = await this.database
      .prepare(
        `SELECT operation, response_status, response_json FROM api_idempotency
         WHERE owner_id = ? AND idempotency_key = ?`
      )
      .bind(principal.userId, key)
      .first<{
        operation: string;
        response_status: number | null;
        response_json: string | null;
      }>();
    if (existing) {
      if (existing.operation !== operation) {
        throw new ApiProblem(409, "idempotency_key_reused");
      }
      if (existing.response_status && existing.response_json) {
        return {
          status: existing.response_status,
          body: JSON.parse(existing.response_json) as Record<string, unknown>,
        };
      }
    } else {
      const claim = await this.database
        .prepare(
          `INSERT INTO api_idempotency
           (owner_id, idempotency_key, operation, response_status, response_json,
            created_at, completed_at)
           VALUES (?, ?, ?, NULL, NULL, ?, NULL)
           ON CONFLICT(owner_id, idempotency_key) DO NOTHING`
        )
        .bind(principal.userId, key, operation, this.isoNow())
        .run();
      if (claim.meta.changes === 0) {
        existing = await this.database
          .prepare(
            `SELECT operation, response_status, response_json FROM api_idempotency
             WHERE owner_id = ? AND idempotency_key = ?`
          )
          .bind(principal.userId, key)
          .first<{
            operation: string;
            response_status: number | null;
            response_json: string | null;
          }>();
        if (!existing) throw new ApiProblem(409, "idempotency_claim_lost");
        if (existing.operation !== operation) {
          throw new ApiProblem(409, "idempotency_key_reused");
        }
        if (existing.response_status && existing.response_json) {
          return {
            status: existing.response_status,
            body: JSON.parse(existing.response_json) as Record<string, unknown>,
          };
        }
      }
    }
    const stableId = (
      await sha256Hex(`${principal.userId}\0${operation}\0${key}`)
    ).slice(0, 32);
    const response = await execute(stableId);
    const completedAt = this.isoNow();
    await this.database
      .prepare(
        `UPDATE api_idempotency SET response_status = ?, response_json = ?, completed_at = ?
         WHERE owner_id = ? AND idempotency_key = ? AND response_status IS NULL`
      )
      .bind(
        response.status,
        JSON.stringify(response.body),
        completedAt,
        principal.userId,
        key
      )
      .run();
    return response;
  }

  private async requireOwnedBook(
    ownerId: string,
    bookId: string
  ): Promise<void> {
    const book = await this.database
      .prepare(
        "SELECT 1 AS found FROM books WHERE book_id = ? AND owner_id = ?"
      )
      .bind(bookId, ownerId)
      .first();
    if (!book) throw new ApiProblem(404, "book_not_found");
  }

  private async requireOwnedRun(
    ownerId: string,
    bookId: string,
    runId: string
  ): Promise<void> {
    const run = await this.database
      .prepare(
        `SELECT 1 AS found FROM book_runs r JOIN books b ON b.book_id = r.book_id
         WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
      )
      .bind(runId, bookId, ownerId)
      .first();
    if (!run) throw new ApiProblem(404, "run_not_found");
  }

  private async requireOwnedCandidate(
    ownerId: string,
    bookId: string,
    pageId: string,
    candidateId: string
  ) {
    const row = await this.database
      .prepare(
        `SELECT p.run_id, p.state, p.approved_candidate_id
         FROM candidates c
         JOIN pages p ON p.page_id = c.page_id
         JOIN book_runs r ON r.run_id = p.run_id
         JOIN books b ON b.book_id = r.book_id
         WHERE c.candidate_id = ? AND c.page_id = ? AND r.book_id = ? AND b.owner_id = ?`
      )
      .bind(candidateId, pageId, bookId, ownerId)
      .first<{
        run_id: string;
        state: string;
        approved_candidate_id: string | null;
      }>();
    if (!row) throw new ApiProblem(404, "candidate_not_found");
    return row;
  }

  private async insertAudit(input: {
    id: string;
    runId: string;
    pageId: string;
    operationId: string;
    kind: string;
    actorId: string;
    payload: Record<string, unknown>;
    now: string;
  }) {
    await this.database
      .prepare(
        `INSERT INTO audit_events
         (audit_event_id, run_id, page_id, operation_id, event_kind,
          actor_type, actor_id, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, 'reviewer', ?, ?, ?)
         ON CONFLICT(audit_event_id) DO NOTHING`
      )
      .bind(
        input.id,
        input.runId,
        input.pageId,
        input.operationId,
        input.kind,
        input.actorId,
        JSON.stringify(input.payload),
        input.now
      )
      .run();
  }

  private isoNow(): string {
    return this.now().toISOString();
  }
}

const validatePhotos = (photos: PhotoUploadInput[]): void => {
  if (
    !Array.isArray(photos) ||
    photos.length < 1 ||
    photos.length > MAX_PHOTOS
  ) {
    throw new ApiProblem(400, "invalid_photo_count");
  }
  for (const photo of photos) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(photo.contentType) ||
      !Number.isSafeInteger(photo.byteSize) ||
      photo.byteSize < 1 ||
      photo.byteSize > 25 * 1024 * 1024 ||
      !/^[a-f0-9]{64}$/.test(photo.sha256)
    ) {
      throw new ApiProblem(400, "invalid_photo_upload");
    }
  }
};

const readBodyAtMost = async (
  request: Request,
  maximumBytes: number
): Promise<Uint8Array> => {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maximumBytes) {
      await reader.cancel();
      throw new ApiProblem(413, "upload_too_large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
};

const normalizeNotes = (notes: string | undefined): string | null => {
  if (notes === undefined || notes.trim() === "") return null;
  if (notes.length > 2_000) throw new ApiProblem(400, "notes_too_long");
  return notes.trim();
};

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeInviteEmail = (value: unknown): string => {
  if (typeof value !== "string") {
    throw new ApiProblem(400, "invalid_email");
  }
  const normalized = value.trim().toLowerCase();
  if (
    normalized.length === 0 ||
    normalized.length > 254 ||
    !BASIC_EMAIL_PATTERN.test(normalized)
  ) {
    throw new ApiProblem(400, "invalid_email");
  }
  return normalized;
};

const normalizeInviteNote = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new ApiProblem(400, "invalid_note");
  }
  const trimmed = value.trim();
  if (trimmed.length > 120) {
    throw new ApiProblem(400, "invalid_note");
  }
  return trimmed.length > 0 ? trimmed : null;
};

const MAX_BOOKS_OVERRIDE_CEILING = 1_000;

const normalizeMaxBooks = (value: unknown): number => {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_BOOKS_OVERRIDE_CEILING
  ) {
    throw new ApiProblem(400, "invalid_max_books");
  }
  return value;
};

const isReviewDecision = (
  value: string
): value is "approved" | "rejected" | "changes_requested" =>
  ["approved", "rejected", "changes_requested"].includes(value);

const isSafeId = (value: string): boolean =>
  /^[a-z0-9][a-z0-9_.-]{0,99}$/.test(value) && !value.includes("..");

const isValidPublicToken = (value: string): boolean =>
  /^[A-Za-z0-9_-]{16,128}$/.test(value);

const metadataValue = (
  metadata: Record<string, string> | undefined,
  camel: string,
  lower: string
): string | undefined => metadata?.[camel] ?? metadata?.[lower];

const snakeToCamel = (obj: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
      value,
    ])
  );

export type BookPersonalizationInput = {
  title?: string | null;
  childName?: string | null;
  childAge?: number | null;
  coverPageId?: string | null;
  coverTemplate?: string | null;
  coverColorMode?: string | null;
  dedicationNote?: string | null;
  dedicationFrom?: string | null;
};

type NormalizedBookPersonalization = {
  title?: string | null;
  childName?: string | null;
  childAge?: number | null;
  coverPageId?: string | null;
  coverTemplate?: CoverTemplateId | null;
  coverColorMode?: CoverColorMode | null;
  dedicationNote?: string | null;
  dedicationFrom?: string | null;
};

const normalizeOptionalText = (
  value: string | null | undefined,
  maxLength: number,
  errorCode: string
): string | null | undefined => {
  if (value == null) return value;
  if (typeof value !== "string") throw new ApiProblem(400, errorCode);
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new ApiProblem(400, errorCode);
  return trimmed || null;
};

const normalizeBookPersonalization = (
  input: BookPersonalizationInput
): NormalizedBookPersonalization => {
  const title = normalizeOptionalText(input.title, 80, "invalid_title");
  const childName = normalizeOptionalText(
    input.childName,
    40,
    "invalid_child_name"
  );
  let childAge: number | null | undefined;
  if (input.childAge !== undefined) {
    if (input.childAge === null) {
      childAge = null;
    } else if (
      !Number.isInteger(input.childAge) ||
      input.childAge < 3 ||
      input.childAge > 12
    ) {
      throw new ApiProblem(400, "invalid_child_age");
    } else {
      childAge = input.childAge;
    }
  }
  const coverPageId = normalizeOptionalText(
    input.coverPageId,
    128,
    "invalid_cover_page_id"
  );
  if (coverPageId && !isSafeId(coverPageId)) {
    throw new ApiProblem(400, "invalid_cover_page_id");
  }
  let coverTemplate: CoverTemplateId | null | undefined;
  if (input.coverTemplate !== undefined) {
    if (input.coverTemplate === null || input.coverTemplate === "") {
      coverTemplate = null;
    } else if (isCoverTemplateId(input.coverTemplate)) {
      coverTemplate = input.coverTemplate;
    } else {
      throw new ApiProblem(400, "invalid_cover_template");
    }
  }
  let coverColorMode: CoverColorMode | null | undefined;
  if (input.coverColorMode !== undefined) {
    if (input.coverColorMode === null || input.coverColorMode === "") {
      coverColorMode = null;
    } else if (isCoverColorMode(input.coverColorMode)) {
      coverColorMode = input.coverColorMode;
    } else {
      throw new ApiProblem(400, "invalid_cover_color_mode");
    }
  }
  const dedicationNote = normalizeOptionalText(
    input.dedicationNote,
    300,
    "invalid_dedication_note"
  );
  const dedicationFrom = normalizeOptionalText(
    input.dedicationFrom,
    60,
    "invalid_dedication_from"
  );
  return {
    title,
    childName,
    childAge,
    coverPageId,
    coverTemplate,
    coverColorMode,
    dedicationNote,
    dedicationFrom,
  };
};

type BookLatestRunLineageRow = {
  book_id: string;
  run_id: string;
  status: string;
  created_at: string;
  completed_at: string | null;
  is_primary: number;
  is_slot_root: number;
  upload_expired: number;
  source_page_id: string | null;
  source_run_id: string | null;
  page_id: string | null;
  included: number | null;
  state: string | null;
  approval_source: string | null;
};

const buildLatestRunSummaries = (
  rows: BookLatestRunLineageRow[]
): Map<string, LatestRunSummary> => {
  const primaryRunMeta = new Map<
    string,
    {
      runId: string;
      status: string;
      createdAt: string;
      completedAt: string | null;
      uploadExpired: boolean;
      slots: BookLatestRunLineageRow[];
    }
  >();
  const additionSlotsByBookId = new Map<string, BookLatestRunLineageRow[]>();
  const latestByTarget = new Map<string, BookLatestRunLineageRow>();

  for (const row of rows) {
    if (row.is_primary === 1) {
      let entry = primaryRunMeta.get(row.book_id);
      if (!entry) {
        entry = {
          runId: row.run_id,
          status: row.status,
          createdAt: row.created_at,
          completedAt: row.completed_at ?? null,
          uploadExpired: row.upload_expired === 1,
          slots: [],
        };
        primaryRunMeta.set(row.book_id, entry);
      }
      if (row.page_id !== null) {
        entry.slots.push(row);
      }
    } else if (row.is_slot_root === 1) {
      if (row.page_id !== null) {
        const list = additionSlotsByBookId.get(row.book_id) ?? [];
        list.push(row);
        additionSlotsByBookId.set(row.book_id, list);
      }
    } else if (
      row.page_id &&
      row.source_page_id &&
      !latestByTarget.has(row.source_page_id)
    ) {
      latestByTarget.set(row.source_page_id, row);
    }
  }

  const summaries = new Map<string, LatestRunSummary>();
  primaryRunMeta.forEach((entry, bookId) => {
    const allSlots = [
      ...entry.slots,
      ...(additionSlotsByBookId.get(bookId) ?? []),
    ];
    const totalPageCount = allSlots.length;
    const includedSlots = allSlots.filter(slot => slot.included === 1);
    const includedPageCount = includedSlots.length;
    let readyPageCount = 0;
    let humanApprovedPageCount = 0;

    for (const slot of includedSlots) {
      const visited = new Set<string>();
      let current = slot;
      while (current.page_id) {
        const next = latestByTarget.get(current.page_id);
        if (!next) break;
        if (
          next.source_run_id !== current.run_id ||
          visited.has(current.page_id)
        ) {
          break;
        }
        visited.add(current.page_id);
        current = next;
      }

      if (current.state === "approved") {
        readyPageCount += 1;
        if (current.approval_source === "human") {
          humanApprovedPageCount += 1;
        }
      }
    }

    summaries.set(bookId, {
      runId: entry.runId,
      status: entry.status,
      totalPageCount,
      includedPageCount,
      readyPageCount,
      humanApprovedPageCount,
      reviewComplete:
        includedPageCount > 0 && humanApprovedPageCount === includedPageCount,
      uploadExpired: entry.uploadExpired,
      createdAt: entry.createdAt,
      completedAt: entry.completedAt,
    });
  });

  return summaries;
};

type OrderSummaryRow = {
  order_id: string;
  mode: OrderMode;
  status: OrderStatus;
  paid_page_count: number;
  total_cents: number;
  currency: string;
  remainder_run_id: string | null;
  paid_at: string | null;
};

const mapOrderSummary = (row: OrderSummaryRow): OrderSummary => ({
  orderId: row.order_id,
  mode: row.mode,
  status: row.status,
  paidPageCount: Number(row.paid_page_count),
  totalCents: Number(row.total_cents),
  currency: row.currency,
  remainderRunId: row.remainder_run_id,
  paidAt: row.paid_at,
});

const normalizeCheckoutRedirectUrl = (
  value: string | undefined,
  fallback: string,
  orderId: string
): string => {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  const substituted = value
    .trim()
    .replace(/\{ORDER_ID\}/g, encodeURIComponent(orderId));
  let parsed: URL;
  try {
    parsed = new URL(substituted);
  } catch {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  return parsed.toString();
};

const normalizeGiftCheckoutRedirectUrl = (
  value: unknown,
  fallback: string,
  appBaseUrl: string,
  checkoutToken: string,
  allowLoopback: boolean
): string => {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (typeof value !== "string") {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return fallback;
  }
  let parsed: URL;
  let allowedBase: URL;
  try {
    parsed = new URL(trimmed);
    allowedBase = new URL(appBaseUrl);
  } catch {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  const isSameOrigin = parsed.origin === allowedBase.origin;
  const isAllowedLoopback =
    allowLoopback &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  const expectedPath = `/g/${encodeURIComponent(checkoutToken)}`;
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    (!isSameOrigin && !isAllowedLoopback) ||
    parsed.pathname !== expectedPath
  ) {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  return parsed.toString();
};

const normalizeGiftVoucherRedirectUrl = (
  value: unknown,
  fallback: string,
  appBaseUrl: string,
  voucherId: string,
  allowLoopback: boolean
): string => {
  if (value === undefined || value === null) {
    return fallback;
  }
  if (typeof value !== "string") {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return fallback;
  }
  const substituted = trimmed.replace(
    /\{VOUCHER_ID\}/g,
    encodeURIComponent(voucherId)
  );
  let parsed: URL;
  let allowedBase: URL;
  try {
    parsed = new URL(substituted);
    allowedBase = new URL(appBaseUrl);
  } catch {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  const isSameOrigin = parsed.origin === allowedBase.origin;
  const isAllowedLoopback =
    allowLoopback &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    (!isSameOrigin && !isAllowedLoopback)
  ) {
    throw new ApiProblem(400, "invalid_checkout_url");
  }
  return parsed.toString();
};

export type { SignedArtifactRequest };
