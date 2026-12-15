# Customer API contract

This document maps the customer React screens to the HTTP API they need. The
OpenAPI file at [`customer-api.openapi.yaml`](./customer-api.openapi.yaml) is
the machine-readable target contract. The pipeline Worker already implements
the generation and review core, but several customer-product operations and the
Clerk authentication integration still need implementation.

## Documentation standard

Use OpenAPI as the API contract: it describes paths, methods, authentication,
request and response schemas, and errors in a language-neutral format. Keep
human workflow guidance here, and keep the detailed endpoint contract in YAML.
OpenAPI 3.1.1 is selected for broad tooling support; the current specification
also has a 3.2.1 release. See the [OpenAPI specification](https://spec.openapis.org/oas/).

The OpenAPI document describes the **target customer contract**, not a claim
that every operation already exists. Implementation status is shown below.
When code is updated, the spec and implementation must be changed together.
For screen/component ownership and planned React Query hook names, see the
[agent-readable screen API map](./customer-screen-api-map.yaml).

## Screen-to-API map

| React screen/state                           | Data needed or customer action                                                                                                                                                        | API operation                                                                                                                                                                                                                                | Status                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Welcome / First visit                        | Explain the product; no customer data                                                                                                                                                 | None                                                                                                                                                                                                                                         | Local content                                                                                        |
| Sign in / Check email                        | Google sign-in or email magic link                                                                                                                                                    | Clerk React SDK; Worker verifies Clerk session JWT                                                                                                                                                                                           | Planned; current Worker uses opaque D1 bearer sessions                                               |
| My books                                     | List owned books, progress, latest page states, order status                                                                                                                          | `GET /v1/books`                                                                                                                                                                                                                              | Partial; current response is a thin book list without page summaries                                 |
| Book details                                 | Create a draft with child name, age, and title; edit it                                                                                                                               | `POST /v1/books`, `PATCH /v1/books/{bookId}`                                                                                                                                                                                                 | Partial; create currently stores only a draft book ID                                                |
| Photo selection                              | Create the draft run's upload intents and upload selected photos                                                                                                                      | `POST /v1/books/{bookId}/runs`; local browser `PUT`s to the authenticated Worker                                                                                                                                                             | Local path implemented; UI is not connected                                                          |
| Arrange pages                                | Persist the chosen page order before starting generation                                                                                                                              | `PATCH /v1/books/{bookId}/runs/{runId}/photo-order`                                                                                                                                                                                          | Implemented; UI is not connected                                                                     |
| Processing / Slow processing                 | Read run/page status and progress                                                                                                                                                     | `POST /v1/books/{bookId}/runs/{runId}/start`; poll `GET /v1/books/{bookId}/runs/{runId}`                                                                                                                                                     | Implemented; UI is not connected                                                                     |
| Page review / Needs attention                | Read candidate previews and QA; approve/reject/request changes; add more photos                                                                                                       | `GET` run; `POST /v1/books/{bookId}/pages/{pageId}/reviews`; `POST .../regenerations`; `POST /v1/books/{bookId}/runs/{runId}/pages`                                                                                                          | Implemented; UI connected                                                                            |
| Book preview                                 | Read approved pages, customize cover/back note, share a read-only preview link, create a forwardable gift checkout link, choose US Letter or A4, and download a private printable PDF | `GET` run, `PATCH /v1/books/{bookId}`, `GET /v1/artifacts/{artifactId}/access`, `GET/POST/DELETE /v1/books/{bookId}/share`, `POST /v1/books/{bookId}/draft-orders`, `GET /v1/books/{bookId}/runs/{runId}/printable-pdf?paperSize=letter\|a4` | Preview, cover/note editing, sharing, gift link creation, and US Letter / A4 PDF download connected. |
| Shared book preview (`/b/<shareToken>`)      | Public, unauthenticated read-only flipbook preview for a book with an active share link                                                                                               | `GET /v1/shares/{shareToken}`, `GET /v1/shares/{shareToken}/artifacts/{artifactId}` (local mode)                                                                                                                                             | Implemented; token-gated, no Clerk auth required                                                     |
| Gift checkout (`/g/<checkoutToken>`)         | Public, unauthenticated book preview, live price/version check, optional payer name & gift note, and guest Stripe checkout for a forwardable draft order                              | `GET /v1/gift-orders/{checkoutToken}`, `GET /v1/gift-orders/{checkoutToken}/artifacts/{artifactId}` (local mode), `POST /v1/gift-orders/{checkoutToken}/checkout`                                                                            | Implemented; token-gated, no Clerk auth required                                                     |
| Buy a gift (`/gift`)                         | Configure a prepaid gift voucher (5–30 pages, USD/EUR, buyer/recipient names, optional message, self-delivery or direct recipient email) and launch Stripe Checkout                   | `POST /v1/gift-vouchers/checkout`                                                                                                                                                                                                            | Implemented; public configurator, Clerk auth required at checkout                                    |
| Sent gifts (`/gifts`)                        | List all prepaid gift vouchers purchased by the signed-in buyer with live status                                                                                                      | `GET /v1/gift-vouchers/sent`                                                                                                                                                                                                                 | Implemented; buyer-scoped Clerk auth required                                                        |
| Gift voucher confirmation (`/gifts/<id>`)    | Poll post-Stripe activation, copy the shareable `/redeem/<token>` link and `PICTO-XXXX-XXXX` code, print a gift card, or resend the recipient email                                   | `GET /v1/gift-vouchers/sent/{voucherId}`, `POST /v1/gift-vouchers/sent/{voucherId}/resend`                                                                                                                                                   | Implemented; buyer-scoped Clerk auth required                                                        |
| Redeem a gift (`/redeem`, `/redeem/<tok>`)   | Public voucher preview by link token or `PICTO-XXXX-XXXX` code, followed by claiming into the signed-in recipient's account (auto-granting alpha access if needed)                    | `GET /v1/gift-vouchers/{tokenOrCode}` (public), `POST /v1/gift-vouchers/{tokenOrCode}/claim` (Clerk auth)                                                                                                                                    | Implemented; preview public, claim requires Clerk auth                                               |
| Book preview (voucher redemption)            | Redeem a claimed prepaid gift voucher for `$0` on an approved book whose page count fits within the voucher's prepaid `pageCount` cap                                                 | `GET /v1/gift-vouchers/mine`, `POST /v1/books/{bookId}/redeem-gift`                                                                                                                                                                          | Implemented; owner-scoped Clerk auth required                                                        |
| Edition selection                            | Show available formats, current price, and delivery terms                                                                                                                             | `GET /v1/catalog/editions`                                                                                                                                                                                                                   | Local prototype entries are unavailable and have zero prices                                         |
| Checkout                                     | Create order and payment session                                                                                                                                                      | `POST /v1/books/{bookId}/orders`                                                                                                                                                                                                             | Gap; payment provider and fulfillment integration are not selected                                   |
| Order received / Status                      | Show order state, tracking, or PDF download                                                                                                                                           | `GET /v1/orders/{orderId}`                                                                                                                                                                                                                   | Gap                                                                                                  |
| Upload/generation error                      | Show actionable error and allow safe retry                                                                                                                                            | `GET` run, `POST .../upload-intents/{id}/refresh`, `POST .../regenerations`, or (for an intake-rejected/intake-needs-review page) `POST .../photo-replacements`                                                                              | Local refresh implemented; UI integration remains                                                    |
| Admin cost breakdown & invites (`/admin`)    | Inspect per-book, per-run, and per-model estimated spend and manage D1 alpha invites                                                                                                  | `GET /v1/admin/books/costs`, `GET/POST /v1/admin/alpha-invites`, `DELETE /v1/admin/alpha-invites/{email}`                                                                                                                                    | Implemented; admin-gated via `ADMIN_ALLOWED_EMAILS`                                                  |
| Admin gift vouchers (`/admin/gift-vouchers`) | Inspect all prepaid gift vouchers, email delivery status/errors, and revoke unredeemed vouchers                                                                                       | `GET /v1/admin/gift-vouchers`, `POST /v1/admin/gift-vouchers/{voucherId}/revoke`                                                                                                                                                             | Implemented; admin-gated via `ADMIN_ALLOWED_EMAILS`                                                  |

## Journey map

```mermaid
flowchart LR
  L["My books<br/>BookshelfScreen"] -->|createBook| D["Book details<br/>BookDetailsScreen"]
  D -->|createBook or updateBook| P["Choose photos<br/>PhotoSelectionScreen"]
  P -->|createBookRun + authenticated local Worker upload| O["Order pages<br/>OrderPagesScreen"]
  O -->|updatePhotoOrder, then startBookRun| G["Processing<br/>ProcessingScreen"]
  G -->|poll getBookRun| R["Review page<br/>PageReviewScreen"]
  G -->|slow page state| S["Slow processing<br/>SlowProcessingScreen"]
  S -->|poll getBookRun| G
  R -->|reviewCandidate| V["Book preview<br/>BookPreviewScreen"]
  R -->|reviewCandidate: changes requested| I["Needs attention<br/>PageReviewScreen"]
  I -->|regeneratePage with judge notes| G
  V -->|listEditions| E["Choose edition<br/>EditionSelectionScreen"]
  E -->|createOrder| C["Checkout<br/>CheckoutScreen"]
  C -->|verified payment, then getOrder| F["Order received<br/>OrderCompleteScreen"]
```

The machine-readable map expands every state with its route, React screen
component, planned query/mutation hook, operation ID, and wiring status. The
OpenAPI document also carries the higher-level journey sequence so the routes
remain discoverable in Swagger UI.

Clerk owns sign-in, email-link delivery, session refresh, and provider account
linking. The Worker must verify the Clerk-issued token and resolve its stable
subject to an internal user ID before applying existing book ownership checks.
Do not treat an email address as the owner key. No password, magic-link secret,
or Clerk secret key belongs in the browser or D1.

## API behavior rules

- JSON request/response fields use `camelCase`; SQL column names stay internal.
- All customer resources are owner-scoped. IDs from the browser never grant
  access on their own.
- Every mutating customer operation sends an `Idempotency-Key` header. This is
  especially important for creating runs, reviews, regenerations, orders, and
  payment sessions.
- Photo selection creates the unstarted run and upload intents. In local mode,
  the browser sends each photo to the authenticated Worker, which writes only
  through the local R2 binding. The arrange screen persists the final order
  through the photo-order operation. Only then does the customer start
  generation.
- The Worker creates a run and returns short-lived upload URLs. The local
  upload route verifies owner, intent, content type, size, and SHA-256 before
  writing. Non-local environments can keep using scoped R2 upload URLs.
- Run creation/start returns quickly. Generation is asynchronous. The client
  reads status with TanStack Query and polls only while the run is active; stop
  polling on a terminal state. Workflow execution, not a request timeout,
  controls retries and bounded auto-repair.
- A review names the exact candidate revision. It never means “approve the
  latest candidate” implicitly.
- Bulk approvals may include `originalPageId` as a write-time precondition.
  When present, the Worker records approval only if that owned slot remains
  included and still resolves to the reviewed page; stale selections return
  `409 page_selection_stale`. Single-page review and restoring an excluded
  page do not use this precondition.
- Repeating approval for the same candidate returns the existing approval,
  including when a retry uses a fresh idempotency key. Each page retains a
  single approval record.
- Customers can remove or restore an original page slot (including pages added
  via `page_addition` child runs) using
  `PATCH /v1/books/{bookId}/runs/{runId}/pages/{pageId}/inclusion`.
  The slot's `included` flag persists across its generated versions.
  Removed pages remain available in review and are excluded from preview,
  PDF generation, and the approval requirement. An empty selection cannot
  continue to preview or produce a PDF.
- Customers can add more photos during review using
  `POST /v1/books/{bookId}/runs/{runId}/pages` on a primary run. This creates a
  `page_addition` child run linked via `parentRunId`, enforces
  `currentIncludedCount + photos.length <= maxPhotosPerRun` (`400 too_many_photos`),
  and returns signed `uploadIntents`; after uploading, the client starts the
  child run with `POST /v1/books/{bookId}/runs/{childRunId}/start`.
- `regeneratePage` (reuses the existing source artifact) caps at **1 per book
  before payment** and **`max(3, ceil(paidPageCount / 5))` per book after
  payment** (5–15 paid pages → 3, 16–20 → 4, 21–25 → 5, 26–30 → 6; any preview
  regeneration used before payment counts toward the paid total). A capped call
  returns `403` with `regeneration_limit_reached`, and `GET` run exposes the
  effective `regenerationLimit`. `createPhotoReplacement` (uploads a fresh photo
  for an `intake_rejected` or `intake_needs_review` page) is uncapped because
  intake failures occur before any coloring page is generated, and it does not
  count against `regeneratePage`'s cap. `GET` run exposes explicit `runKind`
  (`primary` | `page_addition` | `candidate_regeneration` | `photo_replacement`)
  and `parentRunId`, keeps `regenerationKind`
  (`candidate_regeneration` | `photo_replacement` | `null`) backward-compatible,
  exposes each page's `replacesPageId`, and flags `uploadExpired: true` on a run
  whose required photo upload never completed before its upload intent expired
  — such a run is a dead end and should be skipped when resolving a page slot's
  current page.
- Artifact access is private and temporary. The API authorizes the owner before
  issuing a short-lived download URL.
- Routes under `/v1/admin/*` require a verified Clerk JWT whose `email` claim is
  allowlisted in the Worker's `ADMIN_ALLOWED_EMAILS` secret. Requests fail
  closed with `403 admin_access_required` whenever `ADMIN_ALLOWED_EMAILS` is
  unset/empty, the `email` claim is missing, or the email is not allowlisted,
  and allowlisted admins are not blocked by the alpha allowlist.
  `GET /v1/admin/books/costs` reports both configured budget estimates and
  usage-derived spend computed from Gemini response metadata via the versioned
  rate card (`costBasis: "usage_and_estimates"` when usage rows exist, or
  `"configured_estimates"` otherwise) across all books, runs, and models.
  `GET/POST /v1/admin/alpha-invites` and `DELETE /v1/admin/alpha-invites/{email}`
  manage D1-backed alpha invite emails (`alpha_invites`), which work alongside
  `ALPHA_ALLOWED_EMAILS` / `ALPHA_ALLOWED_USER_IDS` (and activate D1-only alpha
  gating when env allowlists are unset and at least one invite row exists).
- Checkout must be idempotent and provider-neutral at the customer API. The
  server creates the payment session; payment completion is accepted only from
  a verified provider webhook, never from a browser redirect.
- Shareable previews (`/v1/shares/{shareToken}`) and forwardable gift checkout
  links (`/v1/gift-orders/{checkoutToken}`) are unauthenticated, token-gated
  endpoints that bypass Clerk JWT and alpha-allowlist checks, emit
  `Cache-Control: private, no-store`, and serve only live approved candidate
  clean/thumbnail images (never source photos or printable PDFs). Draft gift
  orders snapshot a deterministic `book_version_hash` across title, cover,
  dedication, page order, and approved candidate IDs; if the book changes before
  the guest pays, `POST /v1/gift-orders/{checkoutToken}/checkout` returns
  `409 book_version_changed` until the guest confirms the updated preview
  (`acceptUpdatedVersion: true` with the current `expectedVersionHash`). Gift
  Stripe sessions set `metadata[isGift]=true` and omit `customer_email` so the
  guest payer enters their own billing details; once paid, active read-only
  share links (`/v1/shares/{shareToken}`) automatically expire (`404`, and
  creating new share links returns `409 already_paid`), and public
  `GET /v1/gift-orders/{checkoutToken}` redacts PII and page image URLs,
  returning only a safe receipt (`status: "paid"`, `paidAt`, `bookTitle`,
  `totalCents`, `currency`).
- Prepaid gift vouchers (`/gift`, `/gifts`, `/gifts/{voucherId}`, `/redeem`,
  `/redeem/{token}`, `/admin/gift-vouchers`) follow a separate pre-creation
  gifting flow:
  - The `/gift` configurator is publicly browsable, while
    `POST /v1/gift-vouchers/checkout` requires a verified Clerk JWT and an
    `Idempotency-Key` header (rate-limited to 5 checkouts per buyer per 10
    minutes; `429 gift_checkout_rate_limited`). Vouchers start in
    `pending_payment` (with `voucherToken`, `voucherCode`, and `redeemUrl`
    withheld) and transition to `active` only when a verified Stripe
    `checkout.session.completed` webhook arrives with
    `metadata.kind = "gift_voucher"`.
  - On activation, the Worker sends localized (EN/FR) confirmation and optional
    recipient emails through Cloudflare Email Service (`env.EMAIL`, sender
    `EMAIL_FROM`, disabled in `LOCAL_CUSTOMER_API=true` mode), recording
    `buyerEmailSentAt`, `recipientEmailSentAt`, and `recipientEmailLastError`.
    Buyers may resend an active voucher's recipient email up to 3 times via
    `POST /v1/gift-vouchers/sent/{voucherId}/resend` (`429 resend_limit_reached`
    after 3 resends; `429 resend_cooldown_active` during the 60-second cooldown
    between sends).
  - Public `GET /v1/gift-vouchers/{tokenOrCode}` bypasses Clerk auth and alpha
    gating, emits `Cache-Control: private, no-store`, returns `404` for
    unknown or `pending_payment` vouchers, and redacts names/messages once a
    voucher is no longer `active` or `claimed`.
  - `POST /v1/gift-vouchers/{tokenOrCode}/claim` requires a verified Clerk JWT
    and bypasses the alpha allowlist so any invited recipient can claim a gift;
    claiming atomically transitions `active` → `claimed` and inserts an
    `alpha_invites` row for the recipient's email (and claimed/redeemed voucher
    holders are also granted access to non-admin `/v1/*` routes).
  - `POST /v1/books/{bookId}/redeem-gift` atomically creates a `$0` (`totalCents:
0`) paid `orders` row linked via `gift_voucher_id`, transitions the voucher
    `claimed` → `redeemed`, revokes any active share links, fails pending draft
    orders, and launches a remainder run when `mode === "full_book"` has queued
    photos. Redemption is **hard-capped**: if `bookPageCount > giftPageCount`,
    the API rejects with `409 gift_page_limit_exceeded` (including
    `giftPageCount` and `bookPageCount` details) rather than charging a
    difference.
  - Verified Stripe `charge.refunded` and `charge.dispute.created` webhooks
    automatically mark unredeemed vouchers as `refunded` or `disputed`
    (already-`redeemed` vouchers are preserved), and admins can inspect all
    vouchers (`GET /v1/admin/gift-vouchers`) or revoke unredeemed vouchers
    (`POST /v1/admin/gift-vouchers/{voucherId}/revoke`, `409
voucher_already_redeemed` if already redeemed).
- Use `application/problem+json` for errors, with stable machine-readable
  `code` values. Never return stack traces, provider secrets, or raw database
  errors to the customer.

The current Worker uses a smaller `{ "error": "stable_code" }` response. The
target contract standardizes errors as Problem Details; implementation should
make that response-shape change alongside generated-client adoption.

## Implementation sequence

1. Add Clerk to the React app and Worker authentication boundary; map Clerk
   subjects to stable internal user IDs.
2. Expand Book fields and implement draft persistence; connect the bookshelf
   and book-details screens.
3. Connect photo upload, ordering, run start, status polling, review, and
   regeneration to the existing pipeline routes.
4. Add edition catalog, order creation, payment provider, verified payment
   webhook, and order status after choosing payment/print providers.
5. Generate the TypeScript client types from OpenAPI and add contract checks so
   implementation and spec cannot drift.
