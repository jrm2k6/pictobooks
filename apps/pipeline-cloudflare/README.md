# Pipeline Cloudflare Spike

This Worker validates the production control-plane shape with local and remote D1/R2 resources plus a locally emulated Workflow. It is deliberately separate from `apps/functions`, which continues to serve the waitlist.

## Local development

Apply the local migration and start the Worker:

```bash
pnpm --filter pipeline-cloudflare exec wrangler d1 migrations apply \
  pictobook-pipeline-spike-dev --local \
  --persist-to ../../tmp/cloudflare-spike/state

pnpm --filter pipeline-cloudflare dev
```

Local state is persisted under the repository's ignored `tmp/cloudflare-spike/` directory. Local D1, R2, and Workflow data are isolated from their remote counterparts.

The productionized WP4 Container reads and writes R2 directly through its S3
endpoint. The old standalone Docker command no longer exercises the real
boundary because it has no object store shared with the Worker's locally emulated
R2 binding. Use the credential-free Container tests locally, then the isolated
remote smoke documented in the
[ADR 0008](../../docs/adr/0008-stateless-image-container.md). Do not point a
local Worker at a production bucket.

## Production state-model tests

WP2 keeps the WP0 tables under `spike_*` names and adds the production pipeline
schema. Verify empty-database migration, upgrade from WP0, state constraints,
and object keys without touching remote resources:

```bash
pnpm --filter pipeline-cloudflare test
```

See [ADR 0006](../../docs/adr/0006-d1-pipeline-state-model.md) for
the enforced invariants and schema boundaries.
The [D1 schema reference](../../docs/cloudflare-d1-schema.md) documents every
table, relationship, Page state, and end-to-end data flow.

WP3's R2 Artifact Adapter is covered by the same test command. The tests run
against isolated local Worker-runtime R2 and D1 bindings; they do not access the
remote development bucket or database. See the
[ADR 0007](../../docs/adr/0007-private-immutable-r2-artifacts.md).

WP4's Node Container tests cover normalize/cleanup/Print QA equivalence,
immutable replays, and crash recovery:

```bash
pnpm --filter pipeline-image-worker test
```

The [ADR 0008](../../docs/adr/0008-stateless-image-container.md) also defines
the guarded local-to-preview and explicit production infrastructure smoke flow.

## Durable Book Run workflow

Run the D1/R2-isolated orchestration and replay tests locally with the package
test command above. To exercise the deployed preview Workflow, mock provider,
R2/D1 state, and image Container end to end:

```bash
pnpm --filter pipeline-cloudflare smoke:book-run:preview -- \
  --pages 1 \
  --profile mock_pass_after_repair
```

The smoke command reads the ignored `.env.preview` file. It creates only
synthetic data in the dedicated preview resources. See the
[ADR 0009](../../docs/adr/0009-durable-book-run-workflow.md) for replay,
automatic approval, repair, and budget semantics.

`ProductionBookRunWorkflow` processes pages in a bounded worker pool controlled
by `PIPELINE_PAGE_CONCURRENCY` (default `3`, clamped to `1..4` across
`wrangler.jsonc`, `wrangler.local.jsonc`, and `wrangler.production.jsonc`).
Each page uses deterministic page- and candidate-scoped Workflow step names,
reserves budget atomically in D1 before provider calls so concurrent pages
cannot exceed `cost_ceiling_micros`, and isolates per-page failures or intake
rejections without aborting sibling pages.

## WP6 authenticated API

The `/v1` routes use Clerk JWT authentication, owner authorization, and mandatory
idempotency keys for mutations. The Worker verifies RS256 JWTs by fetching the
Clerk JWKS endpoint (no third-party JWT library) and caches keys in module
scope. CORS is enabled for `http://127.0.0.1:4176` and `https://studio.pictobook.app`.

Set the JWKS URL in `.dev.vars` for local development (copy `.dev.vars.example`):

```
CLERK_JWKS_URL=https://clerk.pictobook.app/.well-known/jwks.json
```

Optional cohort and quota guardrails:

- `ALPHA_ALLOWED_EMAILS`: optional comma-separated email addresses allowed to access `/v1/*` (case-insensitive, stored as a Wrangler secret). Works on Clerk's free Hobby plan by adding `{"email": "{{user.primary_email_address}}"}` under **Sessions → Customize session token** in Clerk Dashboard. Evaluated alongside D1-backed `alpha_invites` (managed via `/v1/admin/alpha-invites`) and `ADMIN_ALLOWED_EMAILS`. When neither env allowlist is set, a non-empty `alpha_invites` table enforces D1-only alpha gating; if both env allowlists and `alpha_invites` are empty, alpha gating is disabled. Non-allowlisted users (or JWTs without an `email` claim) receive `403 alpha_access_required`.
- `ALPHA_ALLOWED_USER_IDS`: optional comma-separated Clerk user IDs (`sub`) allowed to access `/v1/*` (stored as a Wrangler secret); if set alongside `ALPHA_ALLOWED_EMAILS` or D1 `alpha_invites`, matching any source grants access.
- `ADMIN_ALLOWED_EMAILS`: comma-separated email addresses allowed to access `/v1/admin/*` (case-insensitive, stored as a Wrangler secret, e.g. `wrangler secret put ADMIN_ALLOWED_EMAILS`). Fails closed with `403 admin_access_required` whenever unset/empty, the JWT lacks an `email` claim, or the email is not allowlisted. Allowlisted admins are not blocked by alpha allowlists on `/v1/admin/*` or `/v1/*`.
- `MAX_BOOKS_PER_USER`: optional positive integer capping unpaid active (non-`cancelled`, without a `paid` order) books per owner (`403 book_limit_reached`) and surfaced via `GET /v1/pipeline-config`. Once a customer pays for a book, it no longer counts toward the cap. Individual users can be granted custom caps via D1 `user_book_limits` (managed at `/v1/admin/book-limits` and `/admin/book-limits`); users without an override fall back to `MAX_BOOKS_PER_USER`.
- `PUBLIC_SIGNUP_ENABLED`: when set to `"true"`, bypasses `alpha_invites` and `ALPHA_ALLOWED_*` gating on non-admin customer routes while keeping `/v1/admin/*` strictly admin-only.
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `APP_BASE_URL`: Stripe Checkout session creation (`POST /v1/books/:bookId/checkout` and `POST /v1/gift-vouchers/checkout`), HMAC-SHA256 webhook verification (`POST /v1/webhooks/stripe`), and default Checkout redirect origin (defaults to `https://studio.pictobook.app`).
- `EMAIL` (Cloudflare `send_email` binding) and `EMAIL_FROM` (defaults to `gifts@pictobook.app`): transactional email delivery for prepaid gift voucher buyer confirmations and recipient delivery/resend emails. Automatically disabled when `LOCAL_CUSTOMER_API=true`.
- `META_PIXEL_ID` and `META_CAPI_ACCESS_TOKEN` (optional, Wrangler secrets): enables server-side Meta Conversions API `Purchase` events on `checkout.session.completed` webhooks strictly when the checkout was created with `marketingConsent: true`. Events use `event_id = orderId` to deduplicate with the browser Meta Pixel and cleanly no-op when either variable is unset.

The preview smoke script creates a Book and Run, uploads directly through a
short-lived R2 URL, starts and reviews the Run, promotes a canonical reference,
requests private Artifact access, and launches a versioned regeneration:

```bash
pnpm --filter pipeline-cloudflare smoke:api:preview
```

See the [ADR 0010](../../docs/adr/0010-provider-neutral-owner-scoped-api.md)
for the route and security contracts.

## WP8 Gemini image generation and Style QA

Production book runs use Nano Banana 2.1 (`gemini-nano-banana-2.1`) for
preschool (`pictobook-preschool-v0.1`) candidate images, Nano Banana 3
(`gemini-nano-banana-3`) for elementary (`pictobook-elementary-v0.1`) candidate
images, and a Gemini Flash vision model (`GEMINI_VISION_MODEL`, defaulting to
`gemini-3.8-flash`) for photo intake and Style QA. The Worker first normalizes
the source photo to PNG, then provides the image provider with the source, the
style bible stored in R2 (`style-packs/<stylePackVersion>/style-bible.md`), and
— for preschool runs — up to two approved canonical references (elementary runs
generate prompt-only). Gemini Style QA scores line weight, facial vocabulary,
detail
density, proportions, background restraint, and coloring-area size. Failed
scores produce findings and a correction prompt that are passed into bounded
automatic repair attempts.

Source-based regeneration stores a snapshot of the original page's QA results
and reviewer notes in `book_run_regenerations.feedback_json`; the workflow sends
that feedback to the image provider. The snapshot keeps the regeneration
reproducible if the source page receives later reviews.

Preview is configured for Gemini. Before starting a real provider run, verify
that the key name is present on the preview Worker:

```bash
pnpm --filter pipeline-cloudflare exec wrangler secret list --env preview
```

The command lists names and types, not values. If the key is absent, add it with
`wrangler secret put GEMINI_API_KEY --env preview`; enter the value at Wrangler's
prompt instead of placing it in a shell command or chat. `GEMINI_IMAGE_MODEL`,
`GEMINI_VISION_MODEL`, and candidate cost estimates are configured in
`wrangler.jsonc`. The configured image model is Nano Banana
2.1, matching the local pipeline. Its 2K image output is listed at $0.0504;
text and image input tokens are billed separately. The current budget estimates
are 65,000 micros per generated candidate and 10,000 micros per Style QA. These
are conservative budget estimates, not provider-reported invoice amounts. The
default per-page ceiling covers the initial three candidates and the four
candidates allowed by two repair rounds. Adjust the estimates if the model,
resolution, or Google pricing changes. See [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing).

The API key must be present and both cost estimates must be positive before an
authenticated run can be created with `IMAGE_PROVIDER=gemini`. Existing runs
keep the provider/model and cost estimates captured when they were created.

## Preview resources

- Worker: `pictobook-pipeline-spike-dev-preview`
- D1: `pictobook-pipeline-preview`
- R2: `pictobook-pipeline-preview`
- Workflow: `pictobook-production-book-run-preview`

The synthetic endpoints are test-only and protected by a dedicated smoke token.
They are not the authenticated customer API planned for WP6.
