import { env } from "cloudflare:workers";
import { PDFDict, PDFDocument, PDFName, PDFNumber, PageSizes } from "pdf-lib";
import { mockCandidateSvg } from "../src/book-run/mockPageDrawing.js";
import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  JwtAuthenticator,
  sha256Hex,
  type JwksFetcher,
} from "../src/api/auth.js";
import {
  ApiProblem,
  PipelineApi,
  type BookRunLauncher,
} from "../src/api/pipelineApi.js";
import type {
  ArtifactSigner,
  SignedArtifactRequest,
} from "../src/api/r2Presigner.js";
import { handleApiRequest, type RuntimeEnv } from "../src/api/router.js";

const now = new Date("2026-11-10T12:00:00.000Z");
const owner = { userId: "user-owner", sessionId: "session-owner" };
const stranger = { userId: "user-stranger", sessionId: "session-stranger" };
const photoBytes = new TextEncoder().encode("synthetic uploaded photo");

// ---- JWT helpers --------------------------------------------------------

let testKeyPair: CryptoKeyPair;
let testPublicJwk: JsonWebKey & { kid: string };
const TEST_KID = "test-kid-001";

const encodeBase64Url = (data: unknown): string =>
  btoa(JSON.stringify(data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const signJwt = async (
  sub: string,
  overrides: { exp?: number; email?: string } = {}
): Promise<string> => {
  const exp = overrides.exp ?? Math.floor(Date.now() / 1000) + 3600;
  const jti = crypto.randomUUID();
  const headerB64 = encodeBase64Url({ alg: "RS256", kid: TEST_KID });
  const payloadB64 = encodeBase64Url({
    sub,
    exp,
    jti,
    ...(overrides.email !== undefined ? { email: overrides.email } : {}),
  });
  const sigInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const rawSig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    testKeyPair.privateKey,
    sigInput
  );
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(rawSig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${headerB64}.${payloadB64}.${sigB64}`;
};

const mockJwksFetcher: JwksFetcher = async () => [testPublicJwk];

// ---- Test infrastructure ------------------------------------------------

class FakeSigner implements ArtifactSigner {
  signUpload(input: {
    objectKey: string;
    contentType: string;
    byteSize: number;
    sha256: string;
    artifactId: string;
    runId: string;
    expiresInSeconds: number;
  }): Promise<SignedArtifactRequest> {
    return Promise.resolve({
      url: `https://signed.invalid/upload/${encodeURIComponent(input.objectKey)}?signature=test`,
      method: "PUT",
      headers: { "Content-Type": input.contentType },
      expiresAt: "2026-11-10T12:15:00.000Z",
    });
  }

  signDownload(input: {
    objectKey: string;
    expiresInSeconds: number;
  }): Promise<SignedArtifactRequest> {
    return Promise.resolve({
      url: `https://signed.invalid/download/${encodeURIComponent(input.objectKey)}?signature=test`,
      method: "GET",
      headers: {},
      expiresAt: "2026-11-10T12:05:00.000Z",
    });
  }
}

class FakeLauncher implements BookRunLauncher {
  readonly started = new Set<string>();

  start(runId: string): Promise<void> {
    this.started.add(runId);
    return Promise.resolve();
  }
}

// ---- Setup ---------------------------------------------------------------

beforeAll(async () => {
  testKeyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"]
  );
  const rawPublicJwk = await crypto.subtle.exportKey(
    "jwk",
    testKeyPair.publicKey
  );
  testPublicJwk = { ...rawPublicJwk, kid: TEST_KID };
});

describe("WP6 authenticated pipeline API", () => {
  let launcher: FakeLauncher;
  let api: PipelineApi;

  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
    launcher = new FakeLauncher();
    api = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => now,
      undefined,
      false,
      1
    );
    // Mock fetch to serve the test JWKS for the router JWT auth path
    vi.stubGlobal(
      "fetch",
      async (_input: RequestInfo | URL): Promise<Response> => {
        return new Response(JSON.stringify({ keys: [testPublicJwk] }), {
          headers: { "Content-Type": "application/json" },
        });
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("authenticates Clerk JWTs and rejects invalid or expired tokens", async () => {
    const auth = new JwtAuthenticator(
      "https://test.invalid/jwks.json",
      mockJwksFetcher
    );

    const validJwt = await signJwt(owner.userId);
    await expect(
      auth.authenticate(
        new Request("https://api.invalid/v1/books", {
          headers: { Authorization: `Bearer ${validJwt}` },
        })
      )
    ).resolves.toMatchObject({ userId: owner.userId });

    // No auth header
    await expect(
      auth.authenticate(new Request("https://api.invalid/v1/books"))
    ).rejects.toMatchObject({ name: "AuthenticationError" });

    // Not a JWT (opaque token)
    await expect(
      auth.authenticate(
        new Request("https://api.invalid/v1/books", {
          headers: { Authorization: `Bearer ${"b".repeat(48)}` },
        })
      )
    ).rejects.toMatchObject({ name: "AuthenticationError" });

    // Expired token
    const expiredJwt = await signJwt(owner.userId, { exp: 1 });
    await expect(
      auth.authenticate(
        new Request("https://api.invalid/v1/books", {
          headers: { Authorization: `Bearer ${expiredJwt}` },
        })
      )
    ).rejects.toMatchObject({ name: "AuthenticationError" });
  });

  it("enforces authentication and idempotency at the HTTP router", async () => {
    const unauthorized = await handleApiRequest(
      new Request("https://api.invalid/v1/books", { method: "POST" }),
      env as unknown as RuntimeEnv
    );
    expect(unauthorized?.status).toBe(401);

    const jwt = await signJwt(owner.userId);

    const missingKey = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      env as unknown as RuntimeEnv
    );
    expect(missingKey?.status).toBe(400);
    expect(await missingKey?.json()).toMatchObject({
      type: "/errors/idempotency_key_required",
      title: "idempotency_key_required",
      status: 400,
      code: "idempotency_key_required",
    });

    const created = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Idempotency-Key": "router-create-book-001",
        },
      }),
      env as unknown as RuntimeEnv
    );
    expect(created?.status).toBe(201);
  });

  it("allows opaque D1 sessions only when LOCAL_CUSTOMER_API is enabled", async () => {
    const opaqueToken = "local_smoke_token_" + "a".repeat(32);
    const tokenHash = await sha256Hex(opaqueToken);
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await env.PIPELINE_DB.prepare(
      `INSERT INTO api_sessions
       (session_id, token_sha256, user_id, expires_at, revoked_at, created_at)
       VALUES ('session-local-001', ?, ?, ?, NULL, ?)`
    )
      .bind(tokenHash, owner.userId, futureExpiry, now.toISOString())
      .run();

    const makeRequest = () =>
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${opaqueToken}` },
      });

    // Hosted/non-local runtime must reject opaque D1 tokens even if seeded.
    const hostedRes = await handleApiRequest(makeRequest(), {
      ...(env as unknown as RuntimeEnv),
      LOCAL_CUSTOMER_API: "false",
    });
    expect(hostedRes?.status).toBe(401);

    // Local runtime accepts valid opaque D1 session without Clerk JWKS.
    const localRes = await handleApiRequest(makeRequest(), {
      ...(env as unknown as RuntimeEnv),
      LOCAL_CUSTOMER_API: "true",
      CLERK_JWKS_URL: "",
    });
    expect(localRes?.status).toBe(200);
  });

  it("serves private printable PDFs only to the owner when explicitly enabled", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    await setPrintableCandidate(pageId, MINI_PNGS[0]);
    await api.reviewCandidate(owner, "printable-approval-001", bookId, pageId, {
      candidateId,
      decision: "approved",
    });

    const runUrl = `https://api.invalid/v1/books/${bookId}/runs/${runId}`;
    const downloadUrl = `${runUrl}/printable-pdf`;
    const runtime = env as unknown as RuntimeEnv;
    const enabled = { ...runtime, PRINTABLE_PDF_ENABLED: "true" };
    const request = async (url: string, userId = owner.userId) =>
      new Request(url, {
        headers: {
          Authorization: `Bearer ${await signJwt(userId)}`,
          Origin: "https://studio.pictobook.app",
        },
      });
    const download = await request(downloadUrl);
    expect(
      (await handleApiRequest(new Request(downloadUrl), enabled))?.status
    ).toBe(401);
    expect((await handleApiRequest(download, runtime))?.status).toBe(404);
    expect(
      (
        await handleApiRequest(
          await request(downloadUrl, stranger.userId),
          enabled
        )
      )?.status
    ).toBe(404);
    const response = await handleApiRequest(download, enabled);
    expect(response?.status).toBe(200);
    expect(response?.headers.get("Content-Type")).toBe("application/pdf");
    expect(response?.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pictobook.pdf"'
    );
    expect(response?.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response?.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://studio.pictobook.app"
    );
    const letterDoc = await PDFDocument.load(await response!.arrayBuffer());
    expect(letterDoc.getPageCount()).toBe(3);
    expect(letterDoc.getPage(0).getWidth()).toBeCloseTo(612, 2);
    expect(letterDoc.getPage(0).getHeight()).toBeCloseTo(792, 2);

    const a4Response = await handleApiRequest(
      await request(`${downloadUrl}?paperSize=a4`),
      enabled
    );
    expect(a4Response?.status).toBe(200);
    expect(a4Response?.headers.get("Content-Type")).toBe("application/pdf");
    expect(a4Response?.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pictobook-a4.pdf"'
    );
    const a4Doc = await PDFDocument.load(await a4Response!.arrayBuffer());
    expect(a4Doc.getPageCount()).toBe(3);
    for (const page of a4Doc.getPages()) {
      expect(page.getWidth()).toBeCloseTo(595.28, 2);
      expect(page.getHeight()).toBeCloseTo(841.89, 2);
    }

    const upperA4Response = await handleApiRequest(
      await request(`${downloadUrl}?paperSize=A4`),
      enabled
    );
    expect(upperA4Response?.status).toBe(200);
    expect(upperA4Response?.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pictobook-a4.pdf"'
    );
    const upperA4Doc = await PDFDocument.load(
      await upperA4Response!.arrayBuffer()
    );
    expect(upperA4Doc.getPage(0).getWidth()).toBeCloseTo(595.28, 2);
    expect(upperA4Doc.getPage(0).getHeight()).toBeCloseTo(841.89, 2);

    const explicitLetterResponse = await handleApiRequest(
      await request(`${downloadUrl}?paperSize=letter`),
      enabled
    );
    expect(explicitLetterResponse?.status).toBe(200);
    expect(explicitLetterResponse?.headers.get("Content-Disposition")).toBe(
      'attachment; filename="pictobook.pdf"'
    );

    const invalidPaperResponse = await handleApiRequest(
      await request(`${downloadUrl}?paperSize=legal`),
      enabled
    );
    expect(invalidPaperResponse?.status).toBe(400);
    expect(await invalidPaperResponse?.json()).toMatchObject({
      code: "invalid_paper_size",
    });

    const emptyPaperResponse = await handleApiRequest(
      await request(`${downloadUrl}?paperSize=`),
      enabled
    );
    expect(emptyPaperResponse?.status).toBe(400);
    expect(await emptyPaperResponse?.json()).toMatchObject({
      code: "invalid_paper_size",
    });

    const runRequest = await request(runUrl);
    expect(
      await (await handleApiRequest(runRequest, runtime))?.json()
    ).toMatchObject({
      printablePdfEnabled: false,
    });
    expect(
      await (await handleApiRequest(runRequest, enabled))?.json()
    ).toMatchObject({
      printablePdfEnabled: true,
    });
  });

  it("updates only owned primary page inclusion, validates the body and replays a setting without overwriting newer choices", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    const approval = await api.reviewCandidate(
      owner,
      "approval-before-removal",
      bookId,
      pageId,
      {
        candidateId,
        decision: "approved",
      }
    );
    expect(
      (await api.getBookRun(owner, bookId, runId)).body.pages
    ).toMatchObject([{ pageId, included: true }]);
    const update = async (
      included: unknown,
      key: string,
      overrides: { ownerId?: string; bookId?: string; runId?: string } = {}
    ) =>
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${overrides.bookId ?? bookId}/runs/${overrides.runId ?? runId}/pages/${pageId}/inclusion`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${await signJwt(overrides.ownerId ?? owner.userId)}`,
              "Content-Type": "application/json",
              "Idempotency-Key": key,
            },
            body: JSON.stringify({ included }),
          }
        ),
        env as unknown as RuntimeEnv
      );
    expect((await update("false", "include-missing-bool"))?.status).toBe(400);
    expect((await update(undefined, "include-missing-bool"))?.status).toBe(400);
    expect(
      (
        await update(false, "stranger-page-inclusion", {
          ownerId: stranger.userId,
        })
      )?.status
    ).toBe(404);
    const other = await seedIntakeRejectedPage();
    expect(
      (
        await update(false, "wrong-book-page-inclusion", {
          bookId: other.bookId,
        })
      )?.status
    ).toBe(404);
    expect(
      (await update(false, "wrong-run-page-inclusion", { runId: other.runId }))
        ?.status
    ).toBe(404);

    const remove = await update(false, "remove-page-inclusion");
    expect(remove?.status).toBe(200);
    expect(await remove?.json()).toEqual({ pageId, included: false });
    expect(
      (await api.getBookRun(owner, bookId, runId)).body.pages
    ).toMatchObject([
      {
        pageId,
        included: false,
        approvedCandidateId: candidateId,
        approvalSource: "human",
      },
    ]);
    const restore = await update(true, "restore-page-inclusion");
    expect(await restore?.json()).toEqual({ pageId, included: true });
    expect(
      await (await update(false, "remove-page-inclusion"))?.json()
    ).toEqual({ pageId, included: false });
    expect((await update(false, "restore-page-inclusion"))?.status).toBe(409);
    expect(
      (await api.getBookRun(owner, bookId, runId)).body.pages
    ).toMatchObject([
      {
        pageId,
        included: true,
        approvedCandidateId: candidateId,
        approvalSource: "human",
      },
    ]);
    expect(
      await env.PIPELINE_DB.prepare(
        "SELECT review_id FROM reviews WHERE page_id = ?"
      )
        .bind(pageId)
        .first("review_id")
    ).toBe(approval.body.reviewId);
    expect(launcher.started.size).toBe(0);
  });

  it("rolls back a page inclusion update if storing its idempotent response fails", async () => {
    const { bookId, runId, pageId } = await seedReviewablePage();
    const remove = () =>
      api.setPageInclusion(
        owner,
        "remove-interrupted-page",
        bookId,
        runId,
        pageId,
        false
      );
    const db = env.PIPELINE_DB;
    await db
      .prepare(
        `CREATE TRIGGER interrupt_inclusion_response
       BEFORE UPDATE OF response_status ON api_idempotency
       WHEN NEW.idempotency_key = 'remove-interrupted-page' AND NEW.response_status = 200
       BEGIN SELECT RAISE(ABORT, 'test response failure'); END`
      )
      .run();

    await expect(remove()).rejects.toThrow("test response failure");
    expect(
      await db
        .prepare("SELECT included FROM pages WHERE page_id = ?")
        .bind(pageId)
        .first("included")
    ).toBe(1);
    expect(
      await db
        .prepare(
          "SELECT response_status FROM api_idempotency WHERE idempotency_key = ?"
        )
        .bind("remove-interrupted-page")
        .first()
    ).toEqual({ response_status: null });

    await db.prepare("DROP TRIGGER interrupt_inclusion_response").run();
    const removed = await remove();
    expect(removed.body).toEqual({ pageId, included: false });
    await api.setPageInclusion(
      owner,
      "restore-interrupted-page",
      bookId,
      runId,
      pageId,
      true
    );
    expect(await remove()).toEqual(removed);
    expect(
      await db
        .prepare("SELECT included FROM pages WHERE page_id = ?")
        .bind(pageId)
        .first("included")
    ).toBe(1);
  });

  it("exports the latest live lineage in photo order and rejects direct derivative downloads", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    const rootB = "page-alphabetically-first";
    const child = "page-current-replacement";
    const grandchild = "page-current-regeneration";
    await env.PIPELINE_DB.prepare(
      "UPDATE photos SET ordinal = 2 WHERE run_id = ?"
    )
      .bind(runId)
      .run();
    const rootBCandidate = await seedPrintablePage({
      runId,
      pageId: rootB,
      ordinal: 1,
    });
    for (const [id, sourceId, sourceRunId, timestamp, expired] of [
      [child, pageId, runId, "2026-11-10T11:00:00.000Z", false],
      ["page-tied-sibling", pageId, runId, "2026-11-10T11:00:00.000Z", false],
      [
        "page-newer-but-expired",
        pageId,
        runId,
        "2026-11-10T11:15:00.000Z",
        true,
      ],
      [grandchild, child, child, "2026-11-10T11:30:00.000Z", false],
    ] as const) {
      await env.PIPELINE_DB.prepare(
        `INSERT INTO book_runs
         (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at, run_kind, parent_run_id)
         VALUES (?, ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 3000, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          bookId,
          timestamp,
          timestamp,
          timestamp,
          expired ? "photo_replacement" : "candidate_regeneration",
          sourceRunId
        )
        .run();
      await seedPrintablePage({ runId: id, pageId: id, ordinal: 1 });
      await env.PIPELINE_DB.prepare(
        "INSERT INTO book_run_regenerations (new_run_id, source_run_id, source_page_id, requested_by, created_at, kind) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(
          id,
          sourceRunId,
          sourceId,
          owner.userId,
          timestamp,
          id === grandchild ? "candidate_regeneration" : "photo_replacement"
        )
        .run();
      if (expired) {
        await env.PIPELINE_DB.batch([
          env.PIPELINE_DB.prepare(
            "UPDATE photos SET source_artifact_id = NULL WHERE run_id = ?"
          ).bind(id),
          env.PIPELINE_DB.prepare(
            `INSERT INTO upload_intents VALUES (?, ?, ?, ?, ?, ?, ?, 'image/png', 1, ?, ?, NULL, ?)`
          ).bind(
            id,
            owner.userId,
            bookId,
            id,
            `photo-${id}`,
            `source:${id}`,
            `uploads/${id}`,
            "0".repeat(64),
            timestamp,
            timestamp
          ),
        ]);
      }
    }

    await env.PIPELINE_DB.prepare(
      `WITH RECURSIVE seq(n) AS (
         SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 105
       )
       INSERT INTO book_runs
         (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
       SELECT 'unrelated-draft-' || n, ?, 'created', 'pictobook-preschool-v0.1',
         7000, 0, ?, ?, NULL
       FROM seq`
    )
      .bind(bookId, now.toISOString(), now.toISOString())
      .run();
    const { body: defaultRuns } = await api.listBookRuns(owner, bookId);
    expect(defaultRuns.runs).toHaveLength(100);
    const { body: liveLineage } = await api.listBookRuns(owner, bookId, true);
    expect(liveLineage.runs).toMatchObject([
      { run_id: grandchild },
      { run_id: child },
      { run_id: "page-tied-sibling" },
    ]);

    await setPrintableCandidate(pageId, MINI_PNGS[0]);
    await setPrintableCandidate(rootB, MINI_PNGS[1]);
    await setPrintableCandidate(grandchild, MINI_PNGS[2]);
    for (const [id, candidate] of [
      [pageId, candidateId],
      [rootB, rootBCandidate],
    ]) {
      await api.reviewCandidate(owner, `approve-${id}`, bookId, id, {
        candidateId: candidate,
        decision: "approved",
      });
    }
    const runUrl = `https://api.invalid/v1/books/${bookId}/runs`;
    const runtime = {
      ...env,
      PRINTABLE_PDF_ENABLED: "true",
    } as unknown as RuntimeEnv;
    const jwt = await signJwt(owner.userId);
    const request = (path: string) =>
      handleApiRequest(
        new Request(`${runUrl}/${path}`, {
          headers: { Authorization: `Bearer ${jwt}` },
        }),
        runtime
      );

    expect((await request(`${runId}/printable-pdf`))?.status).toBe(409);
    await expect(
      api.setPageInclusion(
        owner,
        "remove-derivative-slot",
        bookId,
        grandchild,
        grandchild,
        false
      )
    ).rejects.toMatchObject({ status: 404, code: "page_not_found" });
    await api.setPageInclusion(
      owner,
      "remove-replaced-slot",
      bookId,
      runId,
      pageId,
      false
    );
    const retained = await request(`${runId}/printable-pdf`);
    expect(retained?.status).toBe(200);
    expect(
      (await PDFDocument.load(await retained!.arrayBuffer())).getPageCount()
    ).toBe(3);
    await api.setPageInclusion(
      owner,
      "remove-last-slot",
      bookId,
      runId,
      rootB,
      false
    );
    expect((await request(`${runId}/printable-pdf`))?.status).toBe(409);
    await api.setPageInclusion(
      owner,
      "restore-first-slot",
      bookId,
      runId,
      rootB,
      true
    );
    await api.setPageInclusion(
      owner,
      "restore-replaced-slot",
      bookId,
      runId,
      pageId,
      true
    );
    expect((await request(`${runId}/printable-pdf`))?.status).toBe(409);

    await api.reviewCandidate(owner, "approve-grandchild", bookId, grandchild, {
      candidateId: `candidate-${grandchild}-0-1`,
      decision: "approved",
    });
    expect((await request(`${grandchild}/printable-pdf`))?.status).toBe(404);
    expect(await (await request(grandchild))?.json()).toMatchObject({
      printablePdfEnabled: false,
    });
    expect(await (await request(runId))?.json()).toMatchObject({
      pages: [{ pageId: rootB }, { pageId }],
    });
    const response = await request(`${runId}/printable-pdf`);
    expect(response?.status).toBe(200);
    const pdf = await PDFDocument.load(await response!.arrayBuffer());
    expect(
      pdf.getPages().map(page => {
        const xObjectDict = page.node
          .Resources()
          ?.lookupMaybe(PDFName.of("XObject"), PDFDict);
        const imageRef = xObjectDict?.values()[0];
        const image = imageRef ? pdf.context.lookup(imageRef) : null;
        return {
          size: [page.getWidth(), page.getHeight()],
          imageWidth: image
            ? image.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber()
            : null,
        };
      })
    ).toEqual([
      { size: PageSizes.Letter, imageWidth: 1275 },
      { size: PageSizes.Letter, imageWidth: 4 },
      { size: PageSizes.Letter, imageWidth: 6 },
      { size: PageSizes.Letter, imageWidth: null },
    ]);
  });

  it("rejects automatic approval and prints the built-in local mock drawing", async () => {
    const auto = await seedAutoApprovedPage();
    const localRuntime = {
      ...env,
      LOCAL_CUSTOMER_API: "true",
      PRINTABLE_PDF_ENABLED: "true",
    } as unknown as RuntimeEnv;
    const jwt = await signJwt(owner.userId);
    const request = (bookId: string, runId: string) =>
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
          {
            headers: { Authorization: `Bearer ${jwt}` },
          }
        ),
        localRuntime
      );
    await setPrintableCandidate(auto.pageId, MINI_PNGS[0]);
    expect(
      await (await request(auto.bookId, auto.runId))?.json()
    ).toMatchObject({ code: "printable_pdf_not_ready" });

    const mock = await seedReviewablePage();
    const generatedCandidateId = `candidate-${mock.pageId}-0-1`;
    await env.PIPELINE_DB.prepare(
      "UPDATE candidates SET candidate_id = ? WHERE candidate_id = ?"
    )
      .bind(generatedCandidateId, mock.candidateId)
      .run();
    await setPrintableCandidate(
      mock.pageId,
      new TextEncoder().encode(mockCandidateSvg(generatedCandidateId, 0)),
      "image/svg+xml"
    );
    await api.reviewCandidate(
      owner,
      "approve-mock-001",
      mock.bookId,
      mock.pageId,
      {
        candidateId: generatedCandidateId,
        decision: "approved",
      }
    );
    const response = await request(mock.bookId, mock.runId);
    expect(response?.status).toBe(200);
    expect(
      (await PDFDocument.load(await response!.arrayBuffer())).getPageCount()
    ).toBe(3);
    await env.PIPELINE_DB.prepare(
      "UPDATE artifacts SET deleted_at = ? WHERE artifact_id = ?"
    )
      .bind(now.toISOString(), mock.artifactId)
      .run();
    expect((await request(mock.bookId, mock.runId))?.status).toBe(409);
  });

  it("returns CORS headers for allowed origins and handles preflight", async () => {
    const preflight = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "OPTIONS",
        headers: { Origin: "http://127.0.0.1:4176" },
      }),
      env as unknown as RuntimeEnv
    );
    expect(preflight?.status).toBe(204);
    expect(preflight?.headers.get("Access-Control-Allow-Origin")).toBe(
      "http://127.0.0.1:4176"
    );

    const jwt = await signJwt(owner.userId);
    const response = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${jwt}`,
          Origin: "https://studio.pictobook.app",
        },
      }),
      env as unknown as RuntimeEnv
    );
    expect(response?.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://studio.pictobook.app"
    );

    // Unknown origin → no CORS header
    const noOrigin = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "GET",
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      env as unknown as RuntimeEnv
    );
    expect(noOrigin?.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("caches CORS preflight with Access-Control-Max-Age and Vary: Origin for allowed origins only", async () => {
    const allowedPreflight = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "OPTIONS",
        headers: { Origin: "https://studio.pictobook.app" },
      }),
      env as unknown as RuntimeEnv
    );
    expect(allowedPreflight?.status).toBe(204);
    expect(allowedPreflight?.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://studio.pictobook.app"
    );
    expect(allowedPreflight?.headers.get("Access-Control-Max-Age")).toBe(
      "86400"
    );
    expect(allowedPreflight?.headers.get("Vary")).toBe("Origin");

    const disallowedPreflight = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example" },
      }),
      env as unknown as RuntimeEnv
    );
    expect(disallowedPreflight?.status).toBe(204);
    expect(
      disallowedPreflight?.headers.get("Access-Control-Allow-Origin")
    ).toBeNull();
    expect(
      disallowedPreflight?.headers.get("Access-Control-Max-Age")
    ).toBeNull();
    expect(disallowedPreflight?.headers.get("Vary")).toBeNull();
  });

  it("creates a run with scoped upload intents and replays without duplicates", async () => {
    const book = await api.createBook(owner, "create-book-001");
    const replay = await api.createBook(owner, "create-book-001");
    expect(replay).toEqual(book);
    const bookId = String(book.body.bookId);
    const sha256 = await digest(photoBytes);

    const created = await api.createBookRun(owner, "create-run-001", bookId, {
      photos: [
        { contentType: "image/jpeg", byteSize: photoBytes.byteLength, sha256 },
      ],
    });
    const replayed = await api.createBookRun(owner, "create-run-001", bookId, {
      photos: [
        { contentType: "image/jpeg", byteSize: photoBytes.byteLength, sha256 },
      ],
    });

    expect(replayed).toEqual(created);
    expect(await scalar("SELECT count(*) FROM books")).toBe(1);
    expect(await scalar("SELECT count(*) FROM book_runs")).toBe(1);
    expect(await scalar("SELECT count(*) FROM upload_intents")).toBe(1);
    expect(JSON.stringify(created.body)).not.toContain("secret");
    await expect(
      api.createBookRun(stranger, "cross-user-run", bookId, {
        photos: [
          {
            contentType: "image/jpeg",
            byteSize: photoBytes.byteLength,
            sha256,
          },
        ],
      })
    ).rejects.toMatchObject({ status: 404, code: "book_not_found" });
  });

  it("creates a book with personalization fields and updates them", async () => {
    const book = await api.createBook(owner, "personalized-book-001", {
      title: "Emma's Adventure Book",
      childName: "Emma",
      childAge: 5,
    });
    expect(book.status).toBe(201);
    expect(book.body).toMatchObject({
      bookId: expect.any(String),
      status: "draft",
    });
    const bookId = String(book.body.bookId);

    const updated = await api.updateBook(owner, "update-book-001", bookId, {
      title: "Emma's Big Adventure",
      childAge: 6,
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      bookId,
      status: "draft",
      title: "Emma's Big Adventure",
      childName: "Emma",
      childAge: 6,
    });

    const books = await api.listBooks(owner);
    const listed = (books.body.books as Array<Record<string, unknown>>).find(
      b => b["bookId"] === bookId
    );
    expect(listed).toMatchObject({
      bookId,
      title: "Emma's Big Adventure",
      childName: "Emma",
      childAge: 6,
    });

    // Strangers cannot update
    await expect(
      api.updateBook(stranger, "stranger-update-001", bookId, {
        title: "Hacked",
      })
    ).rejects.toMatchObject({ status: 404 });
  });

  it("updates, validates, exposes, and clears coverPageId, dedicationNote, and dedicationFrom", async () => {
    const { bookId, runId, pageId } = await seedReviewablePage();

    // Migration 0011 columns exist and default to null
    const initialRun = await api.getBookRun(owner, bookId, runId);
    expect(initialRun.body.book).toMatchObject({
      bookId,
      coverPageId: null,
      dedicationNote: null,
      dedicationFrom: null,
    });

    // PATCH via HTTP router trims strings and persists all cover/note fields
    const jwt = await signJwt(owner.userId);
    const patchBook = (body: Record<string, unknown>, key: string) =>
      handleApiRequest(
        new Request(`https://api.invalid/v1/books/${bookId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${jwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify(body),
        }),
        env as unknown as RuntimeEnv
      );

    const setRes = await patchBook(
      {
        title: "  Summer with Lily  ",
        childName: "  Lily  ",
        coverPageId: ` ${pageId} `,
        dedicationNote: "  Happy 5th birthday!\nHave fun coloring.  ",
        dedicationFrom: "  Love, Mom & Dad  ",
      },
      "cover-note-set-001"
    );
    expect(setRes?.status).toBe(200);
    expect(await setRes?.json()).toMatchObject({
      bookId,
      title: "Summer with Lily",
      childName: "Lily",
      coverPageId: pageId,
      dedicationNote: "Happy 5th birthday!\nHave fun coloring.",
      dedicationFrom: "Love, Mom & Dad",
    });

    // Exposed in GET /v1/books and GET /v1/books/:bookId/runs/:runId
    const books = await api.listBooks(owner);
    const listed = (books.body.books as Array<Record<string, unknown>>).find(
      b => b["bookId"] === bookId
    );
    expect(listed).toMatchObject({
      bookId,
      title: "Summer with Lily",
      childName: "Lily",
      coverPageId: pageId,
      dedicationNote: "Happy 5th birthday!\nHave fun coloring.",
      dedicationFrom: "Love, Mom & Dad",
    });

    const runAfterSet = await api.getBookRun(owner, bookId, runId);
    expect(runAfterSet.body.book).toMatchObject({
      bookId,
      title: "Summer with Lily",
      childName: "Lily",
      coverPageId: pageId,
      dedicationNote: "Happy 5th birthday!\nHave fun coloring.",
      dedicationFrom: "Love, Mom & Dad",
    });

    // Clearing with null or empty/whitespace-only string clears those fields while preserving omitted ones
    const clearRes = await patchBook(
      {
        coverPageId: null,
        dedicationNote: "   ",
        dedicationFrom: "",
      },
      "cover-note-clear-001"
    );
    expect(clearRes?.status).toBe(200);
    expect(await clearRes?.json()).toMatchObject({
      bookId,
      title: "Summer with Lily",
      childName: "Lily",
      coverPageId: null,
      dedicationNote: null,
      dedicationFrom: null,
    });

    // Validation rejects over-length values and unsafe coverPageId
    expect(
      (await patchBook({ title: "a".repeat(81) }, "bad-title-001"))?.status
    ).toBe(400);
    expect(
      (await patchBook({ childName: "a".repeat(41) }, "bad-child-001"))?.status
    ).toBe(400);
    expect(
      (await patchBook({ dedicationNote: "a".repeat(301) }, "bad-note-001"))
        ?.status
    ).toBe(400);
    expect(
      (await patchBook({ dedicationFrom: "a".repeat(61) }, "bad-from-001"))
        ?.status
    ).toBe(400);
    expect(
      (await patchBook({ coverPageId: "../escape" }, "bad-cover-001"))?.status
    ).toBe(400);
  });

  it("composes cover page with chosen coverPageId, fallback, and WinAnsi-safe back dedication page", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    const secondPageId = `page-2-${runId}`;
    const secondPhotoId = `photo-2-${runId}`;
    const secondCandidateId = `candidate-${secondPageId}-0-1`;
    const ts = now.toISOString();

    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO photos (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
         VALUES (?, ?, 2, NULL, 'accepted', ?)`
      ).bind(secondPhotoId, runId, ts),
      env.PIPELINE_DB.prepare(
        `INSERT INTO pages
           (page_id, run_id, photo_id, state, initial_candidate_count, repair_round_count,
            approved_candidate_id, approval_source, terminal_reason, created_at, updated_at)
         VALUES (?, ?, ?, 'created', 1, 0, NULL, NULL, NULL, ?, ?)`
      ).bind(secondPageId, runId, secondPhotoId, ts, ts),
      env.PIPELINE_DB.prepare(
        `UPDATE pages SET state = 'analyzing' WHERE page_id = ?`
      ).bind(secondPageId),
      env.PIPELINE_DB.prepare(
        `UPDATE pages SET state = 'generating' WHERE page_id = ?`
      ).bind(secondPageId),
      env.PIPELINE_DB.prepare(
        `INSERT INTO operations
           (operation_id, run_id, page_id, operation_kind, status, semantic_attempt,
            infrastructure_retry_count, outcome_json, failure_class, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, 'generate_initial', 'completed', 0, 0, '{}', NULL, ?, ?, ?)`
      ).bind(`op-${secondPageId}`, runId, secondPageId, ts, ts, ts),
      env.PIPELINE_DB.prepare(
        `INSERT INTO artifacts
           (artifact_id, run_id, page_id, producing_operation_id, object_key, artifact_kind,
            schema_version, sha256, byte_size, mime_type, provider, model,
            retention_class, deleted_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'candidate_clean', '2026-11-10',
                 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                 1, 'image/png', 'mock', 'mock-v1', 'derived', NULL, ?)`
      ).bind(
        `artifact-${secondPageId}`,
        runId,
        secondPageId,
        `op-${secondPageId}`,
        `books/${bookId}/runs/${runId}/pages/${secondPageId}/candidates/${secondCandidateId}/clean.png`,
        ts
      ),
      env.PIPELINE_DB.prepare(
        `INSERT INTO candidates
           (candidate_id, page_id, operation_id, repair_round_id, generation_kind, ordinal,
            raw_artifact_id, clean_artifact_id, created_at)
         VALUES (?, ?, ?, NULL, 'initial', 1, NULL, ?, ?)`
      ).bind(
        secondCandidateId,
        secondPageId,
        `op-${secondPageId}`,
        `artifact-${secondPageId}`,
        ts
      ),
      env.PIPELINE_DB.prepare(
        `UPDATE pages SET state = 'print_qa' WHERE page_id = ?`
      ).bind(secondPageId),
      env.PIPELINE_DB.prepare(
        `UPDATE pages SET state = 'style_qa' WHERE page_id = ?`
      ).bind(secondPageId),
      env.PIPELINE_DB.prepare(
        `UPDATE pages SET state = 'needs_human_review' WHERE page_id = ?`
      ).bind(secondPageId),
    ]);

    await setPrintableCandidate(pageId, MINI_PNGS[0]); // width 2
    await setPrintableCandidate(secondPageId, MINI_PNGS[1]); // width 4
    await api.reviewCandidate(owner, "approve-cover-p1", bookId, pageId, {
      candidateId,
      decision: "approved",
    });
    await api.reviewCandidate(owner, "approve-cover-p2", bookId, secondPageId, {
      candidateId: secondCandidateId,
      decision: "approved",
    });

    // Set second page as cover + unicode/emoji/smart-quote personalization
    await api.updateBook(owner, "cover-unicode-001", bookId, {
      title: "“Élodie’s” Adventure 🎨✨",
      childName: "José & Zoë ❤️",
      coverPageId: secondPageId,
      dedicationNote:
        "Dear Élodie,\nHave fun coloring “our” summer memories! 🌈☀️ こんにちは",
      dedicationFrom: "Mom & Dad — 2026 💛",
    });

    const jwt = await signJwt(owner.userId);
    const runtime = {
      ...(env as unknown as RuntimeEnv),
      PRINTABLE_PDF_ENABLED: "true",
    };
    const fetchPdf = () =>
      handleApiRequest(
        new Request(
          `https://api.invalid/v1/books/${bookId}/runs/${runId}/printable-pdf`,
          { headers: { Authorization: `Bearer ${jwt}` } }
        ),
        runtime
      );

    const res = await fetchPdf();
    expect(res?.status).toBe(200);
    const pdf = await PDFDocument.load(await res!.arrayBuffer());
    expect(pdf.getPageCount()).toBe(4); // cover + 2 interior + back
    const widths = pdf.getPages().map(page => {
      const xObjectDict = page.node
        .Resources()
        ?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      const imageRef = xObjectDict?.values()[0];
      const image = imageRef ? pdf.context.lookup(imageRef) : null;
      return image
        ? image.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber()
        : null;
    });
    // Cover uses the 1275px template artwork, interior keeps [2, 4], back has no image
    expect(widths).toEqual([1275, 2, 4, null]);

    // Updating coverTemplate and coverColorMode persists and validates cleanly
    const patchTpl = await api.updateBook(owner, "patch-cover-tpl", bookId, {
      coverTemplate: "crayon-doodle",
      coverColorMode: "color",
    });
    expect(patchTpl.status).toBe(200);
    expect(patchTpl.body).toMatchObject({
      coverTemplate: "crayon-doodle",
      coverColorMode: "color",
    });

    await expect(
      api.updateBook(owner, "patch-bad-tpl", bookId, {
        coverTemplate: "not-a-template",
      })
    ).rejects.toThrow("invalid_cover_template");
    await expect(
      api.updateBook(owner, "patch-bad-mode", bookId, {
        coverColorMode: "sepia",
      })
    ).rejects.toThrow("invalid_cover_color_mode");

    // Excluding secondPageId leaves 1 interior page while cover still uses template artwork
    await api.setPageInclusion(
      owner,
      "exclude-cover-p2",
      bookId,
      runId,
      secondPageId,
      false
    );
    const fallbackRes = await fetchPdf();
    expect(fallbackRes?.status).toBe(200);
    const fallbackPdf = await PDFDocument.load(
      await fallbackRes!.arrayBuffer()
    );
    expect(fallbackPdf.getPageCount()).toBe(3); // cover + 1 interior + back
    const fallbackWidths = fallbackPdf.getPages().map(page => {
      const xObjectDict = page.node
        .Resources()
        ?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      const imageRef = xObjectDict?.values()[0];
      const image = imageRef ? fallbackPdf.context.lookup(imageRef) : null;
      return image
        ? image.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber()
        : null;
    });
    expect(fallbackWidths).toEqual([1275, 2, null]);
  });

  it("verifies a direct upload before starting exactly one Book Run", async () => {
    const { bookId, runId } = await createRun();
    const intent = await env.PIPELINE_DB.prepare(
      "SELECT * FROM upload_intents WHERE run_id = ?"
    )
      .bind(runId)
      .first<{
        artifact_id: string;
        object_key: string;
        sha256: string;
        content_type: string;
      }>();
    if (!intent) throw new Error("Upload intent missing");
    await env.PIPELINE_ARTIFACTS.put(intent.object_key, photoBytes, {
      httpMetadata: { contentType: intent.content_type },
      customMetadata: {
        artifactid: intent.artifact_id,
        runid: runId,
        sha256: intent.sha256,
        schemaversion: "2026-11-10",
        retentionclass: "source",
      },
      sha256: await crypto.subtle.digest("SHA-256", photoBytes),
    });

    const started = await api.startBookRun(
      owner,
      "start-run-001",
      bookId,
      runId
    );
    const replay = await api.startBookRun(
      owner,
      "start-run-001",
      bookId,
      runId
    );

    expect(replay).toEqual(started);
    expect(launcher.started).toEqual(new Set([runId]));
    expect(await scalar("SELECT count(*) FROM artifacts")).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM api_idempotency WHERE completed_at IS NOT NULL"
      )
    ).toBe(3);
  });

  it("runs the authenticated local upload path through local R2", async () => {
    const localApi = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => now,
      {
        provider: "mock",
        model: "mock-coloring-page-v1",
        styleJudgeModel: "mock-style-v1",
        candidateCostMicros: 1000,
        styleJudgeCostMicros: 0,
        initialCandidateCount: 2,
        apiKeyConfigured: false,
      },
      true
    );
    const book = await localApi.createBook(owner, "local-create-book-001");
    const bookId = String(book.body.bookId);
    const sha256 = await digest(photoBytes);
    const created = await localApi.createBookRun(
      owner,
      "local-create-run-001",
      bookId,
      {
        photos: Array.from({ length: 5 }, () => ({
          contentType: "image/jpeg" as const,
          byteSize: photoBytes.byteLength,
          sha256,
        })),
      }
    );
    const runId = String(created.body.runId);
    const uploads = created.body.uploads as Array<{
      uploadIntentId: string;
      photoId: string;
      artifactId: string;
      uploadUrl: string;
    }>;
    expect(uploads).toHaveLength(5);
    expect(uploads[0]?.uploadUrl).toMatch(/^\/v1\/books\//);
    expect(uploads[0]?.uploadUrl).not.toContain("r2.cloudflarestorage.com");

    for (const upload of uploads) {
      const result = await localApi.acceptLocalUpload(
        owner,
        bookId,
        runId,
        upload.uploadIntentId,
        new Request(`https://local.invalid${upload.uploadUrl}`, {
          method: "PUT",
          headers: { "Content-Type": "image/jpeg" },
          body: photoBytes,
        })
      );
      expect(result.status).toBe(201);
    }

    await localApi.updatePhotoOrder(
      owner,
      "local-order-photos-001",
      bookId,
      runId,
      uploads.map(upload => upload.photoId).reverse()
    );
    const refreshed = await localApi.refreshUploadIntent(
      owner,
      "local-refresh-upload-001",
      bookId,
      runId,
      uploads[0]!.uploadIntentId,
      "https://local.invalid"
    );
    expect(refreshed.body.uploadUrl).toContain("/content");

    await localApi.startBookRun(owner, "local-start-run-001", bookId, runId);
    const access = await localApi.getArtifactAccess(
      owner,
      uploads[0]!.artifactId
    );
    const response = await localApi.readLocalArtifact(
      owner,
      uploads[0]!.artifactId
    );
    expect((access.body.access as { url: string }).url).toContain("/content");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(photoBytes);
  });

  it("authorizes exact-Candidate review, promotion, artifact access, and regeneration", async () => {
    const seeded = await seedReviewablePage();

    await expect(
      api.reviewCandidate(
        stranger,
        "stranger-review-001",
        seeded.bookId,
        seeded.pageId,
        { candidateId: seeded.candidateId, decision: "approved" }
      )
    ).rejects.toMatchObject({ status: 404, code: "candidate_not_found" });

    const review = await api.reviewCandidate(
      owner,
      "approve-candidate-001",
      seeded.bookId,
      seeded.pageId,
      {
        candidateId: seeded.candidateId,
        decision: "approved",
        notes: "Acceptable exception for this source photo.",
      }
    );
    expect(
      await api.reviewCandidate(
        owner,
        "approve-candidate-001",
        seeded.bookId,
        seeded.pageId,
        { candidateId: seeded.candidateId, decision: "approved" }
      )
    ).toEqual(review);
    expect(await scalar("SELECT count(*) FROM reviews")).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'approved' AND approval_source = 'human'"
      )
    ).toBe(1);

    const promoted = await api.promoteCanonical(
      owner,
      "canonical-promote-001",
      seeded.bookId,
      seeded.candidateId,
      {
        reviewId: String(review.body.reviewId),
        stylePackVersion: "pictobook-preschool-v0.1",
      }
    );
    expect(
      await api.promoteCanonical(
        owner,
        "canonical-promote-001",
        seeded.bookId,
        seeded.candidateId,
        {
          reviewId: String(review.body.reviewId),
          stylePackVersion: "pictobook-preschool-v0.1",
        }
      )
    ).toEqual(promoted);
    expect(await scalar("SELECT count(*) FROM canonical_references")).toBe(1);

    const access = await api.getArtifactAccess(owner, seeded.artifactId);
    expect(String((access.body.access as SignedArtifactRequest).url)).toContain(
      "signature=test"
    );
    await expect(
      api.getArtifactAccess(stranger, seeded.artifactId)
    ).rejects.toMatchObject({ status: 404, code: "artifact_not_found" });

    const regenerated = await api.regeneratePage(
      owner,
      "regenerate-page-001",
      seeded.bookId,
      seeded.pageId
    );
    expect(regenerated.status).toBe(202);
    expect(launcher.started.has(String(regenerated.body.runId))).toBe(true);
    expect(await scalar("SELECT count(*) FROM book_run_regenerations")).toBe(1);
  });

  it("caps regeneratePage at 1 before payment and scales with paid_page_count after payment", async () => {
    const seeded = await seedReviewablePage(); // existing helper, needs_human_review page
    await api.reviewCandidate(
      owner,
      "approve-for-cap-001",
      seeded.bookId,
      seeded.pageId,
      {
        candidateId: seeded.candidateId,
        decision: "approved",
      }
    );

    const unpaidRun = await api.getBookRun(owner, seeded.bookId, seeded.runId);
    expect(unpaidRun.status).toBe(200);
    expect(
      (unpaidRun.body as { regenerationLimit: number }).regenerationLimit
    ).toBe(1);

    // 1st regeneration succeeds during unpaid preview.
    const first = await api.regeneratePage(
      owner,
      "regen-cap-0",
      seeded.bookId,
      seeded.pageId
    );
    expect(first.status).toBe(202);

    // 2nd regeneration is blocked before payment.
    await expect(
      api.regeneratePage(
        owner,
        "regen-cap-2nd-unpaid",
        seeded.bookId,
        seeded.pageId
      )
    ).rejects.toMatchObject({
      status: 403,
      code: "regeneration_limit_reached",
    });

    // Once paid for 25 pages, cap rises to ceil(25 / 5) = 5 total (4 remaining).
    const paidAt = new Date("2026-11-10T12:05:00.000Z").toISOString();
    await env.PIPELINE_DB.prepare(
      `INSERT INTO orders
         (order_id, user_id, book_id, run_id, mode, status, paid_page_count,
          base_included_pages, base_cents, extra_page_cents, total_cents,
          currency, stripe_checkout_session_id, stripe_payment_intent_id,
          remainder_run_id, created_at, paid_at)
       VALUES ('ord-cap-25', ?, ?, ?, 'full_book', 'paid', 25, 5, 499, 75, 1999,
               'usd', 'cs_test_cap_25', 'pi_test_cap_25', NULL, ?, ?)`
    )
      .bind(owner.userId, seeded.bookId, seeded.runId, paidAt, paidAt)
      .run();

    const paidRun = await api.getBookRun(owner, seeded.bookId, seeded.runId);
    expect(paidRun.status).toBe(200);
    expect(
      (paidRun.body as { regenerationLimit: number }).regenerationLimit
    ).toBe(5);

    for (let i = 1; i < 5; i += 1) {
      const result = await api.regeneratePage(
        owner,
        `regen-cap-${i}`,
        seeded.bookId,
        seeded.pageId
      );
      expect(result.status).toBe(202);
    }

    await expect(
      api.regeneratePage(owner, "regen-cap-6th", seeded.bookId, seeded.pageId)
    ).rejects.toMatchObject({
      status: 403,
      code: "regeneration_limit_reached",
    });
    expect(
      await scalar(
        "SELECT count(*) FROM book_run_regenerations WHERE kind = 'candidate_regeneration'"
      )
    ).toBe(5);
  });

  it("defaults book_run_regenerations.kind and rejects invalid values", async () => {
    const timestamp = new Date("2026-11-10T12:00:00.000Z").toISOString();
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
         VALUES ('book-kind-test', 'user-owner', 'review', ?, ?)`
      ).bind(timestamp, timestamp),
      env.PIPELINE_DB.prepare(
        `INSERT INTO book_runs
         (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-kind-a', 'book-kind-test', 'completed', 'pictobook-preschool-v0.1', 7000, 0, ?, ?, ?)`
      ).bind(timestamp, timestamp, timestamp),
      env.PIPELINE_DB.prepare(
        `INSERT INTO book_runs
         (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at, run_kind, parent_run_id)
         VALUES ('run-kind-b', 'book-kind-test', 'created', 'pictobook-preschool-v0.1', 7000, 0, ?, ?, NULL, 'candidate_regeneration', 'run-kind-a')`
      ).bind(timestamp, timestamp),
      env.PIPELINE_DB.prepare(
        `INSERT INTO photos (photo_id, run_id, ordinal, intake_status, created_at)
         VALUES ('photo-kind-a', 'run-kind-a', 1, 'accepted', ?)`
      ).bind(timestamp),
      env.PIPELINE_DB.prepare(
        `INSERT INTO pages (page_id, run_id, photo_id, state, initial_candidate_count, repair_round_count, approved_candidate_id, approval_source, terminal_reason, created_at, updated_at)
         VALUES ('page-kind-a', 'run-kind-a', 'photo-kind-a', 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
      ).bind(timestamp, timestamp),
    ]);
    await env.PIPELINE_DB.prepare(
      `INSERT INTO book_run_regenerations (new_run_id, source_run_id, source_page_id, requested_by, created_at)
       VALUES ('run-kind-b', 'run-kind-a', 'page-kind-a', 'user-owner', ?)`
    )
      .bind(timestamp)
      .run();
    expect(
      await scalar(
        "SELECT kind FROM book_run_regenerations WHERE new_run_id = 'run-kind-b'"
      )
    ).toBe("candidate_regeneration");
    await expect(
      env.PIPELINE_DB.prepare(
        `UPDATE book_run_regenerations SET kind = 'not_a_real_kind' WHERE new_run_id = 'run-kind-b'`
      ).run()
    ).rejects.toThrow();
  });

  it("creates a photo-replacement upload for an intake-rejected page", async () => {
    const seeded = await seedIntakeRejectedPage();
    const created = await api.createPhotoReplacement(
      owner,
      "photo-replacement-001",
      seeded.bookId,
      seeded.pageId,
      { contentType: "image/jpeg", byteSize: 1024, sha256: "a".repeat(64) }
    );
    expect(created.status).toBe(201);
    expect(created.body.sourcePageId).toBe(seeded.pageId);
    expect(
      String((created.body.upload as { uploadUrl: string }).uploadUrl)
    ).toContain("signature=test");
    expect(
      await scalar(
        `SELECT kind FROM book_run_regenerations WHERE new_run_id = '${created.body.runId}'`
      )
    ).toBe("photo_replacement");
    expect(
      await scalar(
        `SELECT state FROM pages WHERE page_id = '${created.body.pageId}'`
      )
    ).toBe("created");
  });

  it("leaves the original intake-rejected page unmutated after a successful photo replacement", async () => {
    const seeded = await seedIntakeRejectedPage();
    const before = await env.PIPELINE_DB.prepare(
      "SELECT state, terminal_reason, updated_at FROM pages WHERE page_id = ?"
    )
      .bind(seeded.pageId)
      .first<{
        state: string;
        terminal_reason: string | null;
        updated_at: string;
      }>();
    expect(before?.state).toBe("intake_rejected");

    const created = await api.createPhotoReplacement(
      owner,
      "photo-replacement-unmutated-001",
      seeded.bookId,
      seeded.pageId,
      { contentType: "image/jpeg", byteSize: 1024, sha256: "f".repeat(64) }
    );
    expect(created.status).toBe(201);

    const after = await env.PIPELINE_DB.prepare(
      "SELECT state, terminal_reason, updated_at FROM pages WHERE page_id = ?"
    )
      .bind(seeded.pageId)
      .first<{
        state: string;
        terminal_reason: string | null;
        updated_at: string;
      }>();
    expect(after).toEqual(before);
    expect(after?.state).toBe("intake_rejected");

    expect(
      await scalar(
        `SELECT count(*) FROM pages WHERE page_id = '${created.body.pageId}' AND state = 'created'`
      )
    ).toBe(1);
  });

  it("rejects a photo replacement for a page that isn't intake-rejected", async () => {
    const seeded = await seedReviewablePage(); // needs_human_review, not intake_rejected
    await expect(
      api.createPhotoReplacement(
        owner,
        "photo-replacement-002",
        seeded.bookId,
        seeded.pageId,
        {
          contentType: "image/jpeg",
          byteSize: 1024,
          sha256: "b".repeat(64),
        }
      )
    ).rejects.toMatchObject({ status: 409, code: "page_not_replaceable" });
  });

  it("does not cap intake-failed photo replacements and keeps them independent of regeneratePage's cap", async () => {
    const reviewable = await seedReviewablePage();
    await api.reviewCandidate(
      owner,
      "approve-indep-001",
      reviewable.bookId,
      reviewable.pageId,
      {
        candidateId: reviewable.candidateId,
        decision: "approved",
      }
    );
    expect(
      (
        await api.regeneratePage(
          owner,
          "regen-indep-0",
          reviewable.bookId,
          reviewable.pageId
        )
      ).status
    ).toBe(202);
    // seedIntakeRejectedPage uses a different bookId than seedReviewablePage, so make
    // this one share reviewable.bookId instead, by seeding its page directly into that book.
    const intakeRejectedPageId = "page-indep-intake";
    const timestamp = new Date("2026-11-10T12:00:00.000Z").toISOString();
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO book_runs
         (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
         VALUES ('run-indep-intake', ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 0, ?, ?, ?)`
      ).bind(reviewable.bookId, timestamp, timestamp, timestamp),
      env.PIPELINE_DB.prepare(
        "INSERT INTO photos VALUES ('photo-indep-intake', 'run-indep-intake', 1, 'source:photo-indep-intake', 'pending', ?)"
      ).bind(timestamp),
      env.PIPELINE_DB.prepare(
        `INSERT INTO pages (page_id, run_id, photo_id, state, initial_candidate_count, repair_round_count, approved_candidate_id, approval_source, terminal_reason, created_at, updated_at)
         VALUES (?, 'run-indep-intake', 'photo-indep-intake', 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
      ).bind(intakeRejectedPageId, timestamp, timestamp),
    ]);
    await env.PIPELINE_DB.prepare(
      "UPDATE pages SET state = 'analyzing' WHERE page_id = ?"
    )
      .bind(intakeRejectedPageId)
      .run();
    await env.PIPELINE_DB.prepare(
      "UPDATE pages SET state = 'intake_rejected', terminal_reason = 'too_dark' WHERE page_id = ?"
    )
      .bind(intakeRejectedPageId)
      .run();
    // regeneratePage's cap is already maxed on this book — replacing an
    // intake-failed photo must still work even beyond 3 replacements.
    for (let i = 0; i < 4; i += 1) {
      expect(
        (
          await api.createPhotoReplacement(
            owner,
            `photo-replacement-uncapped-${i}`,
            reviewable.bookId,
            intakeRejectedPageId,
            {
              contentType: "image/jpeg",
              byteSize: 1024,
              sha256: `${i}`.repeat(64),
            }
          )
        ).status
      ).toBe(201);
    }
    // and regeneratePage must still be blocked by its own already-maxed cap, unaffected by the replacements
    await expect(
      api.regeneratePage(
        owner,
        "regen-indep-still-capped",
        reviewable.bookId,
        reviewable.pageId
      )
    ).rejects.toMatchObject({
      status: 403,
      code: "regeneration_limit_reached",
    });
  });

  it("allows additional intake photo replacements even after an abandoned upload expires", async () => {
    let clockNow = now;
    const clockedApi = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => clockNow
    );
    const seeded = await seedIntakeRejectedPage();

    const abandoned = await clockedApi.createPhotoReplacement(
      owner,
      "photo-replacement-expiry-abandoned",
      seeded.bookId,
      seeded.pageId,
      { contentType: "image/jpeg", byteSize: 1024, sha256: "a".repeat(64) }
    );
    expect(abandoned.status).toBe(201);

    clockNow = new Date(now.getTime() + 16 * 60 * 1000);

    for (let i = 0; i < 4; i += 1) {
      const result = await clockedApi.createPhotoReplacement(
        owner,
        `photo-replacement-expiry-live-${i}`,
        seeded.bookId,
        seeded.pageId,
        { contentType: "image/jpeg", byteSize: 1024, sha256: `${i}`.repeat(64) }
      );
      expect(result.status).toBe(201);
    }

    expect(
      await scalar(
        "SELECT count(*) FROM book_run_regenerations WHERE kind = 'photo_replacement'"
      )
    ).toBe(5);
  });

  it("rejects a stranger's photo-replacement call on someone else's book", async () => {
    const seeded = await seedIntakeRejectedPage();
    await expect(
      api.createPhotoReplacement(
        stranger,
        "photo-replacement-stranger-001",
        seeded.bookId,
        seeded.pageId,
        {
          contentType: "image/jpeg",
          byteSize: 1024,
          sha256: "d".repeat(64),
        }
      )
    ).rejects.toMatchObject({ status: 404, code: "page_not_found" });
  });

  it("replays a photo-replacement call idempotently instead of creating a second run", async () => {
    const seeded = await seedIntakeRejectedPage();
    const first = await api.createPhotoReplacement(
      owner,
      "photo-replacement-idempotent-001",
      seeded.bookId,
      seeded.pageId,
      { contentType: "image/jpeg", byteSize: 1024, sha256: "e".repeat(64) }
    );
    const replayed = await api.createPhotoReplacement(
      owner,
      "photo-replacement-idempotent-001",
      seeded.bookId,
      seeded.pageId,
      { contentType: "image/jpeg", byteSize: 1024, sha256: "e".repeat(64) }
    );
    expect(replayed).toEqual(first);
    expect(
      await scalar(
        "SELECT count(*) FROM book_run_regenerations WHERE kind = 'photo_replacement'"
      )
    ).toBe(1);
  });

  it("exposes replacesPageId and regenerationKind for a regeneration run, and null for the primary run", async () => {
    const seeded = await seedReviewablePage();
    await api.reviewCandidate(
      owner,
      "approve-for-lineage-001",
      seeded.bookId,
      seeded.pageId,
      {
        candidateId: seeded.candidateId,
        decision: "approved",
      }
    );
    const regenerated = await api.regeneratePage(
      owner,
      "regen-for-lineage-001",
      seeded.bookId,
      seeded.pageId
    );
    const newRunView = await api.getBookRun(
      owner,
      seeded.bookId,
      String(regenerated.body.runId)
    );
    expect(newRunView.body.regenerationKind).toBe("candidate_regeneration");
    expect(
      (newRunView.body.pages as Array<{ replacesPageId: string | null }>)[0]!
        .replacesPageId
    ).toBe(seeded.pageId);

    const primaryView = await api.getBookRun(
      owner,
      seeded.bookId,
      seeded.runId
    );
    expect(primaryView.body.regenerationKind).toBeNull();
    expect(
      (
        primaryView.body.pages as Array<{ replacesPageId: string | null }>
      ).every(page => page.replacesPageId === null)
    ).toBe(true);
  });

  it("flags uploadExpired on getBookRun once a required upload intent expires without completing", async () => {
    let clockNow = now;
    const clockedApi = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => clockNow,
      undefined,
      false,
      1
    );
    const book = await clockedApi.createBook(owner, "upload-expired-book-001");
    const bookId = String(book.body.bookId);
    const created = await clockedApi.createBookRun(
      owner,
      "upload-expired-run-001",
      bookId,
      {
        photos: [
          {
            contentType: "image/jpeg",
            byteSize: photoBytes.byteLength,
            sha256: await digest(photoBytes),
          },
        ],
      }
    );
    const runId = String(created.body.runId);

    const beforeExpiry = await clockedApi.getBookRun(owner, bookId, runId);
    expect(beforeExpiry.body.uploadExpired).toBe(false);

    // Never uploaded; advance the clock past the 15-minute upload window.
    clockNow = new Date(now.getTime() + 16 * 60 * 1000);
    const afterExpiry = await clockedApi.getBookRun(owner, bookId, runId);
    expect(afterExpiry.body.uploadExpired).toBe(true);
  });

  it("rejects a reviewable page with an exact Candidate revision", async () => {
    const seeded = await seedReviewablePage();
    const rejected = await api.reviewCandidate(
      owner,
      "reject-candidate-001",
      seeded.bookId,
      seeded.pageId,
      { candidateId: seeded.candidateId, decision: "rejected" }
    );

    expect(rejected.status).toBe(201);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'rejected' AND terminal_reason = 'human_rejected'"
      )
    ).toBe(1);
  });

  it("rejects reuse of an idempotency key for a different mutation", async () => {
    const book = await api.createBook(owner, "shared-key-001");
    await expect(
      api.createBookRun(owner, "shared-key-001", String(book.body.bookId), {
        photos: [
          {
            contentType: "image/jpeg",
            byteSize: photoBytes.byteLength,
            sha256: await digest(photoBytes),
          },
        ],
      })
    ).rejects.toBeInstanceOf(ApiProblem);
  });

  const createRun = async () => {
    const book = await api.createBook(owner, "create-book-for-run");
    const bookId = String(book.body.bookId);
    const created = await api.createBookRun(
      owner,
      "create-upload-run",
      bookId,
      {
        photos: [
          {
            contentType: "image/jpeg",
            byteSize: photoBytes.byteLength,
            sha256: await digest(photoBytes),
          },
        ],
      }
    );
    return { bookId, runId: String(created.body.runId) };
  };

  it("surfaces an intake-rejected page and its reason through GET book run status", async () => {
    const seeded = await seedIntakeRejectedPage();

    const response = await api.getBookRun(owner, seeded.bookId, seeded.runId);

    expect(response.status).toBe(200);
    const page = (response.body.pages as Array<Record<string, unknown>>).find(
      p => p["pageId"] === seeded.pageId
    );
    expect(page).toMatchObject({
      state: "intake_rejected",
      terminalReason: "too_dark",
    });
    const photo = (response.body.photos as Array<Record<string, unknown>>).find(
      p => p["photoId"] === seeded.photoId
    );
    expect(photo).toMatchObject({ intakeStatus: "rejected" });
  });

  it("exposes approvalSource on getBookRun pages, distinguishing automatic from human", async () => {
    const auto = await seedAutoApprovedPage();
    const human = await seedReviewablePage();
    await api.reviewCandidate(
      owner,
      "approve-for-approval-source-001",
      human.bookId,
      human.pageId,
      { candidateId: human.candidateId, decision: "approved" }
    );

    const autoResponse = await api.getBookRun(owner, auto.bookId, auto.runId);
    const autoPage = (
      autoResponse.body.pages as Array<Record<string, unknown>>
    ).find(p => p["pageId"] === auto.pageId);
    expect(autoPage).toMatchObject({
      state: "approved",
      approvalSource: "automatic",
    });

    const humanResponse = await api.getBookRun(
      owner,
      human.bookId,
      human.runId
    );
    const humanPage = (
      humanResponse.body.pages as Array<Record<string, unknown>>
    ).find(p => p["pageId"] === human.pageId);
    expect(humanPage).toMatchObject({
      state: "approved",
      approvalSource: "human",
    });
  });

  it("exposes thumbnailArtifactId on getBookRun candidates (set when present, null otherwise)", async () => {
    const seeded = await seedReviewablePage();
    const beforeResponse = await api.getBookRun(
      owner,
      seeded.bookId,
      seeded.runId
    );
    const beforePage = (
      beforeResponse.body.pages as Array<Record<string, unknown>>
    ).find(p => p["pageId"] === seeded.pageId);
    const beforeCandidate = (
      beforePage?.["candidates"] as Array<Record<string, unknown>>
    )?.find(c => c["candidateId"] === seeded.candidateId);
    expect(beforeCandidate?.["thumbnailArtifactId"]).toBeNull();

    const thumbArtifactId = `thumb:${seeded.candidateId}`;
    const thumbKey = `books/${seeded.bookId}/runs/${seeded.runId}/pages/${seeded.pageId}/candidates/${seeded.candidateId}/thumb.webp`;
    const nowIso = "2026-11-11T00:00:00.000Z";
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO artifacts
         (artifact_id, run_id, page_id, producing_operation_id, object_key,
          artifact_kind, schema_version, sha256, byte_size, mime_type,
          provider, model, retention_class, deleted_at, created_at)
         VALUES (?, ?, ?, NULL, ?, 'candidate_thumb', '2026-11-08',
                 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
                 42, 'image/webp', 'mock', 'mock-v1', 'derived', NULL, ?)`
      ).bind(thumbArtifactId, seeded.runId, seeded.pageId, thumbKey, nowIso),
      env.PIPELINE_DB.prepare(
        "UPDATE candidates SET thumb_artifact_id = ? WHERE candidate_id = ?"
      ).bind(thumbArtifactId, seeded.candidateId),
    ]);

    const afterResponse = await api.getBookRun(
      owner,
      seeded.bookId,
      seeded.runId
    );
    const afterPage = (
      afterResponse.body.pages as Array<Record<string, unknown>>
    ).find(p => p["pageId"] === seeded.pageId);
    const afterCandidate = (
      afterPage?.["candidates"] as Array<Record<string, unknown>>
    )?.find(c => c["candidateId"] === seeded.candidateId);
    expect(afterCandidate?.["thumbnailArtifactId"]).toBe(thumbArtifactId);
  });

  it("batches getBookRun into 2 D1 round-trips without unused status tables and rejects unauthorized runs before batching", async () => {
    const seeded = await seedAutoApprovedPage();
    const preparedSql: string[] = [];
    let batchCalls = 0;
    const instrumentedDb = new Proxy(env.PIPELINE_DB, {
      get(target, prop, receiver) {
        if (prop === "prepare") {
          return (query: string) => {
            preparedSql.push(query);
            return target.prepare(query);
          };
        }
        if (prop === "batch") {
          return (statements: D1PreparedStatement[]) => {
            batchCalls += 1;
            return target.batch(statements);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const instrumentedApi = new PipelineApi(
      instrumentedDb,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => now
    );

    const response = await instrumentedApi.getBookRun(
      owner,
      seeded.bookId,
      seeded.runId
    );
    expect(response.status).toBe(200);
    expect(batchCalls).toBe(1);
    expect(preparedSql).toHaveLength(10);
    for (const sql of preparedSql) {
      expect(sql).not.toMatch(/\b(provider_attempts|repair_rounds|reviews)\b/i);
    }

    preparedSql.length = 0;
    batchCalls = 0;
    await expect(
      instrumentedApi.getBookRun(stranger, seeded.bookId, seeded.runId)
    ).rejects.toMatchObject({ status: 404, code: "run_not_found" });
    expect(preparedSql).toHaveLength(1);
    expect(batchCalls).toBe(0);
  });

  it("reuses an approval across concurrent requests and preserves its original notes", async () => {
    const { bookId, pageId, candidateId } = await seedReviewablePage();
    const approve = (key: string, notes: string) =>
      api.reviewCandidate(owner, key, bookId, pageId, {
        candidateId,
        decision: "approved",
        notes,
      });
    const [first, second] = await Promise.all([
      approve("approve-concurrent-001", "First request"),
      approve("approve-concurrent-002", "Second request"),
    ]);
    expect(second).toEqual(first);
    const original = await env.PIPELINE_DB.prepare(
      "SELECT review_id, notes FROM reviews WHERE page_id = ?"
    )
      .bind(pageId)
      .first();
    expect(original).toMatchObject({ review_id: first.body.reviewId });
    expect(["First request", "Second request"]).toContain(original?.notes);
    expect(await approve("approve-concurrent-003", "Retry notes")).toEqual(
      first
    );
    expect(
      await env.PIPELINE_DB.prepare(
        "SELECT review_id, notes FROM reviews WHERE page_id = ?"
      )
        .bind(pageId)
        .first()
    ).toEqual(original);
    expect(await scalar("SELECT count(*) FROM reviews")).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM operations WHERE operation_kind = 'review'"
      )
    ).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM audit_events WHERE event_kind = 'candidate_reviewed'"
      )
    ).toBe(1);
  });

  it("recovers a previously stored approval before the page transition and rejects a conflicting candidate", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    const alternative = "candidate-other";
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        `INSERT INTO candidates
         (candidate_id, page_id, operation_id, repair_round_id, generation_kind,
          ordinal, raw_artifact_id, clean_artifact_id, created_at)
         SELECT ?, page_id, operation_id, NULL, 'initial', 2, NULL, clean_artifact_id, created_at
         FROM candidates WHERE candidate_id = ?`
      ).bind(alternative, candidateId),
      env.PIPELINE_DB.prepare(
        `INSERT INTO operations VALUES ('review:review-older-request', ?, ?, 'review', 'completed',
          0, 0, '{}', NULL, ?, ?, ?)`
      ).bind(
        runId,
        pageId,
        now.toISOString(),
        now.toISOString(),
        now.toISOString()
      ),
      env.PIPELINE_DB.prepare(
        `INSERT INTO reviews VALUES ('review-older-request', ?, ?, ?, 'approved', 'Original notes', ?)`
      ).bind(pageId, candidateId, owner.userId, now.toISOString()),
    ]);

    await expect(
      api.reviewCandidate(owner, "approve-conflicting-001", bookId, pageId, {
        candidateId: alternative,
        decision: "approved",
      })
    ).rejects.toMatchObject({ status: 409, code: "page_already_approved" });

    const recovered = await api.reviewCandidate(
      owner,
      "approve-recovery-001",
      bookId,
      pageId,
      {
        candidateId,
        decision: "approved",
        notes: "Retry notes",
      }
    );
    expect(recovered.body.reviewId).toBe("review-older-request");
    expect(
      await env.PIPELINE_DB.prepare(
        "SELECT state, approval_source, approved_candidate_id FROM pages WHERE page_id = ?"
      )
        .bind(pageId)
        .first()
    ).toEqual({
      state: "approved",
      approval_source: "human",
      approved_candidate_id: candidateId,
    });
    expect(
      await scalar(
        "SELECT count(*) FROM reviews WHERE notes = 'Original notes'"
      )
    ).toBe(1);
    expect(await scalar("SELECT count(*) FROM reviews")).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM operations WHERE operation_kind = 'review'"
      )
    ).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM audit_events WHERE operation_id = 'review:review-older-request'"
      )
    ).toBe(1);
  });

  it("lets a customer explicitly confirm an already auto-approved page as human-approved", async () => {
    const seeded = await seedAutoApprovedPage();

    await api.reviewCandidate(
      owner,
      "confirm-auto-approved-001",
      seeded.bookId,
      seeded.pageId,
      { candidateId: seeded.candidateId, decision: "approved" }
    );

    const response = await api.getBookRun(owner, seeded.bookId, seeded.runId);
    const page = (response.body.pages as Array<Record<string, unknown>>).find(
      p => p["pageId"] === seeded.pageId
    );
    expect(page).toMatchObject({
      state: "approved",
      approvalSource: "human",
      approvedCandidateId: seeded.candidateId,
    });
  });

  it("summarizes latestRun on listBooks across draft, expired upload, approval, exclusion, and live lineage", async () => {
    // 1. Draft book with no runs -> latestRun: null
    const draftBook = await api.createBook(owner, "bookshelf-draft-book", {
      title: "Draft Book",
    });
    const draftBookId = String(draftBook.body.bookId);

    // 2. Primary run in `created` state with an expired upload intent -> uploadExpired: true
    const expiredBook = await api.createBook(owner, "bookshelf-expired-book", {
      title: "Expired Upload Book",
    });
    const expiredBookId = String(expiredBook.body.bookId);
    const sha256 = await digest(photoBytes);
    const expiredRunRes = await api.createBookRun(
      owner,
      "bookshelf-expired-run",
      expiredBookId,
      {
        photos: [
          {
            contentType: "image/jpeg",
            byteSize: photoBytes.byteLength,
            sha256,
          },
        ],
      }
    );
    const expiredRunId = String(expiredRunRes.body.runId);
    await env.PIPELINE_DB.prepare(
      "UPDATE upload_intents SET expires_at = ? WHERE run_id = ?"
    )
      .bind("2026-11-10T11:59:00.000Z", expiredRunId)
      .run();

    // 3 & 4. Primary run with auto-approved vs human-approved pages and excluded slot
    const autoSeeded = await seedAutoApprovedPage();
    const secondPageId = "page-auto-second";
    const secondCandidateId = await seedPrintablePage({
      runId: autoSeeded.runId,
      pageId: secondPageId,
      ordinal: 2,
    });
    await api.reviewCandidate(
      owner,
      "bookshelf-approve-second",
      autoSeeded.bookId,
      secondPageId,
      { candidateId: secondCandidateId, decision: "approved" }
    );

    // 5. Primary run with regenerated/replaced page slot and an expired newer replacement ignored
    const lineageSeeded = await seedReviewablePage();
    const liveChildId = "page-bookshelf-live-child";
    const expiredChildId = "page-bookshelf-expired-child";
    await env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at, run_kind, parent_run_id)
       VALUES (?, ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 3000, ?, ?, ?, 'photo_replacement', ?)`
    )
      .bind(
        liveChildId,
        lineageSeeded.bookId,
        "2026-11-10T12:05:00.000Z",
        "2026-11-10T12:05:00.000Z",
        "2026-11-10T12:05:00.000Z",
        lineageSeeded.runId
      )
      .run();
    const liveChildCandidateId = await seedPrintablePage({
      runId: liveChildId,
      pageId: liveChildId,
      ordinal: 1,
    });
    await env.PIPELINE_DB.prepare(
      "INSERT INTO book_run_regenerations (new_run_id, source_run_id, source_page_id, requested_by, created_at, kind) VALUES (?, ?, ?, ?, ?, 'photo_replacement')"
    )
      .bind(
        liveChildId,
        lineageSeeded.runId,
        lineageSeeded.pageId,
        owner.userId,
        "2026-11-10T12:05:00.000Z"
      )
      .run();
    await api.reviewCandidate(
      owner,
      "bookshelf-approve-live-child",
      lineageSeeded.bookId,
      liveChildId,
      { candidateId: liveChildCandidateId, decision: "approved" }
    );

    // Add a newer replacement whose upload intent expired unresolved — must be ignored
    await env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at, run_kind, parent_run_id)
       VALUES (?, ?, 'created', 'pictobook-preschool-v0.1', 7000, 0, ?, ?, NULL, 'photo_replacement', ?)`
    )
      .bind(
        expiredChildId,
        lineageSeeded.bookId,
        "2026-11-10T12:10:00.000Z",
        "2026-11-10T12:10:00.000Z",
        lineageSeeded.runId
      )
      .run();
    await seedPrintablePage({
      runId: expiredChildId,
      pageId: expiredChildId,
      ordinal: 1,
    });
    await env.PIPELINE_DB.batch([
      env.PIPELINE_DB.prepare(
        "INSERT INTO book_run_regenerations (new_run_id, source_run_id, source_page_id, requested_by, created_at, kind) VALUES (?, ?, ?, ?, ?, 'photo_replacement')"
      ).bind(
        expiredChildId,
        lineageSeeded.runId,
        lineageSeeded.pageId,
        owner.userId,
        "2026-11-10T12:10:00.000Z"
      ),
      env.PIPELINE_DB.prepare(
        "UPDATE photos SET source_artifact_id = NULL WHERE run_id = ?"
      ).bind(expiredChildId),
      env.PIPELINE_DB.prepare(
        `INSERT INTO upload_intents VALUES (?, ?, ?, ?, ?, ?, ?, 'image/png', 1, ?, ?, NULL, ?)`
      ).bind(
        `upload-${expiredChildId}`,
        owner.userId,
        lineageSeeded.bookId,
        expiredChildId,
        `photo-${expiredChildId}`,
        `source:${expiredChildId}`,
        `uploads/${expiredChildId}`,
        "0".repeat(64),
        "2026-11-10T11:55:00.000Z",
        "2026-11-10T11:40:00.000Z"
      ),
    ]);

    const listBeforeExclude = await api.listBooks(owner);
    const byBookId = new Map(
      (listBeforeExclude.body.books as Array<Record<string, unknown>>).map(
        b => [String(b["bookId"]), b]
      )
    );

    expect(byBookId.get(draftBookId)?.["latestRun"]).toBeNull();

    expect(byBookId.get(expiredBookId)?.["latestRun"]).toEqual({
      runId: expiredRunId,
      status: "created",
      totalPageCount: 1,
      includedPageCount: 1,
      readyPageCount: 0,
      humanApprovedPageCount: 0,
      reviewComplete: false,
      uploadExpired: true,
      createdAt: now.toISOString(),
      completedAt: null,
    });

    // Auto-approved + human-approved: both ready, only 1 human-approved -> reviewComplete: false
    expect(byBookId.get(autoSeeded.bookId)?.["latestRun"]).toEqual({
      runId: autoSeeded.runId,
      status: "partially_completed",
      totalPageCount: 2,
      includedPageCount: 2,
      readyPageCount: 2,
      humanApprovedPageCount: 1,
      reviewComplete: false,
      uploadExpired: false,
      createdAt: now.toISOString(),
      completedAt: now.toISOString(),
    });

    // Regenerated slot resolves to live human-approved child (ignoring newer expired replacement)
    expect(byBookId.get(lineageSeeded.bookId)?.["latestRun"]).toEqual({
      runId: lineageSeeded.runId,
      status: "partially_completed",
      totalPageCount: 1,
      includedPageCount: 1,
      readyPageCount: 1,
      humanApprovedPageCount: 1,
      reviewComplete: true,
      uploadExpired: false,
      createdAt: now.toISOString(),
      completedAt: now.toISOString(),
    });

    // Exclude the auto-approved slot -> includedPageCount drops to 1 and reviewComplete becomes true
    await api.setPageInclusion(
      owner,
      "bookshelf-exclude-auto",
      autoSeeded.bookId,
      autoSeeded.runId,
      autoSeeded.pageId,
      false
    );
    const listAfterExclude = await api.listBooks(owner);
    const autoAfterExclude = (
      listAfterExclude.body.books as Array<Record<string, unknown>>
    ).find(b => b["bookId"] === autoSeeded.bookId);
    expect(autoAfterExclude?.["latestRun"]).toEqual({
      runId: autoSeeded.runId,
      status: "partially_completed",
      totalPageCount: 2,
      includedPageCount: 1,
      readyPageCount: 1,
      humanApprovedPageCount: 1,
      reviewComplete: true,
      uploadExpired: false,
      createdAt: now.toISOString(),
      completedAt: now.toISOString(),
    });
  });

  it("restricts API access to ALPHA_ALLOWED_USER_IDS when configured", async () => {
    const gatedEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      ALPHA_ALLOWED_USER_IDS: ` , ${owner.userId} , another-alpha-user `,
    };

    const allowedGet = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${await signJwt(owner.userId)}` },
      }),
      gatedEnv
    );
    expect(allowedGet?.status).toBe(200);

    const allowedCreate = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await signJwt(owner.userId)}`,
          "Idempotency-Key": "alpha-allowlisted-book-001",
        },
      }),
      gatedEnv
    );
    expect(allowedCreate?.status).toBe(201);

    const denied = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: { Authorization: `Bearer ${await signJwt(stranger.userId)}` },
      }),
      gatedEnv
    );
    expect(denied?.status).toBe(403);
    expect(await denied?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });
  });

  it("restricts API access to ALPHA_ALLOWED_EMAILS case-insensitively and fails closed without email claim", async () => {
    const emailGatedEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      ALPHA_ALLOWED_EMAILS: " Parent@Example.com , friend@example.org ",
    };

    const allowedByEmail = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: {
          Authorization: `Bearer ${await signJwt(owner.userId, { email: "parent@example.COM" })}`,
        },
      }),
      emailGatedEnv
    );
    expect(allowedByEmail?.status).toBe(200);

    const wrongEmail = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: {
          Authorization: `Bearer ${await signJwt(stranger.userId, { email: "other@example.com" })}`,
        },
      }),
      emailGatedEnv
    );
    expect(wrongEmail?.status).toBe(403);
    expect(await wrongEmail?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });

    const missingEmail = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: {
          Authorization: `Bearer ${await signJwt(owner.userId)}`,
        },
      }),
      emailGatedEnv
    );
    expect(missingEmail?.status).toBe(403);
    expect(await missingEmail?.json()).toMatchObject({
      status: 403,
      code: "alpha_access_required",
    });

    // When both allowlists are configured, matching either grants access.
    const combinedEnv: RuntimeEnv = {
      ...emailGatedEnv,
      ALPHA_ALLOWED_USER_IDS: stranger.userId,
    };
    const allowedByIdFallback = await handleApiRequest(
      new Request("https://api.invalid/v1/books", {
        headers: {
          Authorization: `Bearer ${await signJwt(stranger.userId)}`,
        },
      }),
      combinedEnv
    );
    expect(allowedByIdFallback?.status).toBe(200);
  });

  it("enables printable PDFs on hosted runtimes via PRINTABLE_PDF_ENABLED and respects optional ALPHA_ALLOWED_USER_IDS", async () => {
    const { bookId, runId, pageId, candidateId } = await seedReviewablePage();
    await setPrintableCandidate(pageId, MINI_PNGS[0]);
    await api.reviewCandidate(
      owner,
      "hosted-pdf-approval-001",
      bookId,
      pageId,
      {
        candidateId,
        decision: "approved",
      }
    );

    const runUrl = `https://api.invalid/v1/books/${bookId}/runs/${runId}`;
    const downloadUrl = `${runUrl}/printable-pdf`;
    const hostedBase: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      LOCAL_CUSTOMER_API: "false",
      PRINTABLE_PDF_ENABLED: "true",
      R2_ACCESS_KEY_ID: "test-access-key",
      R2_SECRET_ACCESS_KEY: "test-secret-key",
      R2_ENDPOINT: "https://r2.invalid",
      R2_BUCKET: "test-bucket",
      ALPHA_ALLOWED_USER_IDS: undefined,
    };

    const ownerRequest = async (url: string) =>
      new Request(url, {
        headers: { Authorization: `Bearer ${await signJwt(owner.userId)}` },
      });

    // With Clerk Restricted mode handling invites, PRINTABLE_PDF_ENABLED works without a Worker user-ID allowlist.
    const hostedRun = await handleApiRequest(
      await ownerRequest(runUrl),
      hostedBase
    );
    expect(hostedRun?.status).toBe(200);
    expect(await hostedRun?.json()).toMatchObject({
      printablePdfEnabled: true,
    });
    const hostedDownload = await handleApiRequest(
      await ownerRequest(downloadUrl),
      hostedBase
    );
    expect(hostedDownload?.status).toBe(200);
    expect(
      (
        await PDFDocument.load(await hostedDownload!.arrayBuffer())
      ).getPageCount()
    ).toBe(3);

    // When ALPHA_ALLOWED_USER_IDS is also configured, non-allowlisted users are blocked with 403.
    const hostedAlpha: RuntimeEnv = {
      ...hostedBase,
      ALPHA_ALLOWED_USER_IDS: owner.userId,
    };
    const nonAlphaDownload = await handleApiRequest(
      new Request(downloadUrl, {
        headers: { Authorization: `Bearer ${await signJwt(stranger.userId)}` },
      }),
      hostedAlpha
    );
    expect(nonAlphaDownload?.status).toBe(403);
    expect(await nonAlphaDownload?.json()).toMatchObject({
      code: "alpha_access_required",
    });
  });

  it("enforces MAX_BOOKS_PER_USER per owner, preserves idempotent replays, and ignores cancelled books", async () => {
    const cappedEnv: RuntimeEnv = {
      ...(env as unknown as RuntimeEnv),
      MAX_BOOKS_PER_USER: "1",
    };

    const ownerJwt = await signJwt(owner.userId);
    const configRes = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      cappedEnv
    );
    expect(configRes?.status).toBe(200);
    expect(await configRes?.json()).toMatchObject({ maxBooksPerUser: 1 });

    const uncappedConfigRes = await handleApiRequest(
      new Request("https://api.invalid/v1/pipeline-config", {
        headers: { Authorization: `Bearer ${ownerJwt}` },
      }),
      env as unknown as RuntimeEnv
    );
    expect(await uncappedConfigRes?.json()).toMatchObject({
      maxBooksPerUser: null,
    });

    const createBookRequest = (jwt: string, key: string) =>
      new Request("https://api.invalid/v1/books", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Idempotency-Key": key,
        },
      });

    const first = await handleApiRequest(
      createBookRequest(ownerJwt, "book-cap-001"),
      cappedEnv
    );
    expect(first?.status).toBe(201);
    const firstBody = (await first?.json()) as { bookId: string };

    // Replaying the same idempotency key succeeds and returns the original book.
    const replay = await handleApiRequest(
      createBookRequest(ownerJwt, "book-cap-001"),
      cappedEnv
    );
    expect(replay?.status).toBe(201);
    expect(await replay?.json()).toEqual(firstBody);

    // Creating a second book for the same owner is rejected.
    const second = await handleApiRequest(
      createBookRequest(ownerJwt, "book-cap-002"),
      cappedEnv
    );
    expect(second?.status).toBe(403);
    expect(await second?.json()).toMatchObject({
      status: 403,
      code: "book_limit_reached",
    });

    // Another owner still has their own independent 1-book quota.
    const strangerJwt = await signJwt(stranger.userId);
    const strangerBook = await handleApiRequest(
      createBookRequest(strangerJwt, "book-cap-stranger-001"),
      cappedEnv
    );
    expect(strangerBook?.status).toBe(201);

    // Cancelling the first book frees the owner's slot for a replacement.
    await env.PIPELINE_DB.prepare(
      "UPDATE books SET status = 'cancelled' WHERE book_id = ?"
    )
      .bind(firstBody.bookId)
      .run();

    const replacement = await handleApiRequest(
      createBookRequest(ownerJwt, "book-cap-003"),
      cappedEnv
    );
    expect(replacement?.status).toBe(201);
  });

  it("enforces default 5..30 photo count bounds on hosted runtimes", async () => {
    const hostedApi = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => now
    );
    const book = await hostedApi.createBook(owner, "hosted-photo-bounds-book");
    const bookId = String(book.body.bookId);
    const sha256 = await digest(photoBytes);
    const makePhotos = (count: number) =>
      Array.from({ length: count }, () => ({
        contentType: "image/jpeg" as const,
        byteSize: photoBytes.byteLength,
        sha256,
      }));

    await expect(
      hostedApi.createBookRun(owner, "hosted-photo-bounds-4", bookId, {
        photos: makePhotos(4),
      })
    ).rejects.toMatchObject({ status: 400, code: "invalid_photo_count" });

    await expect(
      hostedApi.createBookRun(owner, "hosted-photo-bounds-31", bookId, {
        photos: makePhotos(31),
      })
    ).rejects.toMatchObject({ status: 400, code: "invalid_photo_count" });

    const created = await hostedApi.createBookRun(
      owner,
      "hosted-photo-bounds-30",
      bookId,
      {
        photos: makePhotos(30),
      }
    );
    expect(created.status).toBe(201);
    expect(created.body.uploads).toHaveLength(30);
  });

  it("adds photos during review via POST /pages, enforces maxPhotosPerRun, starts 1-photo additions, toggles inclusion, and includes approved added pages in printable PDF", async () => {
    const sha256 = await digest(photoBytes);
    const makePhotos = (count: number) =>
      Array.from({ length: count }, () => ({
        contentType: "image/jpeg" as const,
        byteSize: photoBytes.byteLength,
        sha256,
      }));

    // Create a primary run with 5 photos and maxPhotosPerRun = 6
    const hostedApi = new PipelineApi(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeSigner(),
      launcher,
      () => now,
      undefined,
      false,
      5,
      6,
      true
    );
    const createdBook = await hostedApi.createBook(
      owner,
      "add-photos-review-book"
    );
    const bookId = String(createdBook.body.bookId);
    const createdRun = await hostedApi.createBookRun(
      owner,
      "add-photos-primary-run",
      bookId,
      { photos: makePhotos(5) }
    );
    const primaryRunId = String(createdRun.body.runId);

    // Adding 2 photos when 5/6 slots are used fails with 400 too_many_photos
    await expect(
      hostedApi.addBookRunPages(
        owner,
        "add-photos-too-many",
        bookId,
        primaryRunId,
        { photos: makePhotos(2) }
      )
    ).rejects.toMatchObject({ status: 400, code: "too_many_photos" });

    // Adding 1 photo succeeds via router (POST /v1/books/{bookId}/runs/{runId}/pages)
    const runtime = {
      ...env,
      LOCAL_CUSTOMER_API: "true",
      PRINTABLE_PDF_ENABLED: "true",
      MIN_PHOTOS_PER_RUN: "5",
      MAX_PHOTOS_PER_RUN: "6",
    } as unknown as RuntimeEnv;
    const jwt = await signJwt(owner.userId);
    const addRes = await handleApiRequest(
      new Request(
        `https://api.invalid/v1/books/${bookId}/runs/${primaryRunId}/pages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${jwt}`,
            "Content-Type": "application/json",
            "Idempotency-Key": "add-photos-happy-1",
          },
          body: JSON.stringify({ photos: makePhotos(1) }),
        }
      ),
      runtime
    );
    expect(addRes?.status).toBe(201);
    const addBody = (await addRes?.json()) as {
      bookId: string;
      runId: string;
      parentRunId: string;
      runKind: string;
      pages: Array<{ pageId: string; photoId: string; state: string }>;
      uploadIntents: Array<{
        uploadIntentId: string;
        photoId: string;
        artifactId: string;
        uploadUrl: string;
        requiredHeaders: Record<string, string>;
      }>;
    };
    expect(addBody).toMatchObject({
      bookId,
      parentRunId: primaryRunId,
      runKind: "page_addition",
    });
    expect(addBody.pages).toHaveLength(1);
    expect(addBody.uploadIntents).toHaveLength(1);
    const addedRunId = addBody.runId;
    const addedPageId = addBody.pages[0]!.pageId;

    // Adding to a non-primary run (the page_addition child run) is rejected with 409
    await expect(
      hostedApi.addBookRunPages(
        owner,
        "add-photos-non-primary",
        bookId,
        addedRunId,
        { photos: makePhotos(1) }
      )
    ).rejects.toMatchObject({ status: 409, code: "run_not_primary" });

    // Upload the 1 added photo and start the child run even though minPhotosPerRun = 5
    const uploadRes = await handleApiRequest(
      new Request(`https://api.invalid${addBody.uploadIntents[0]!.uploadUrl}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${jwt}`,
          "Content-Type": "image/jpeg",
        },
        body: photoBytes,
      }),
      runtime
    );
    expect(uploadRes?.status).toBe(201);

    const startRes = await hostedApi.startBookRun(
      owner,
      "start-added-run-1",
      bookId,
      addedRunId
    );
    expect(startRes.status).toBe(202);
    expect(launcher.started).toContain(addedRunId);

    // listBookRuns(?lineage=live) and getBookRun expose runKind and parentRunId
    const { body: liveRuns } = await hostedApi.listBookRuns(
      owner,
      bookId,
      true
    );
    expect(liveRuns.runs).toMatchObject([
      {
        run_id: addedRunId,
        runKind: "page_addition",
        parentRunId: primaryRunId,
      },
    ]);
    const { body: childDetail } = await hostedApi.getBookRun(
      owner,
      bookId,
      addedRunId
    );
    expect(childDetail).toMatchObject({
      runId: addedRunId,
      runKind: "page_addition",
      parentRunId: primaryRunId,
      regenerationKind: null,
      printablePdfEnabled: false,
    });

    // Now 6/6 slots are used; adding 1 more fails with 400 too_many_photos
    await expect(
      hostedApi.addBookRunPages(
        owner,
        "add-photos-at-cap",
        bookId,
        primaryRunId,
        { photos: makePhotos(1) }
      )
    ).rejects.toMatchObject({ status: 400, code: "too_many_photos" });

    // Toggling inclusion on the added page (via primaryRunId) frees a slot!
    const excludeAdded = await hostedApi.setPageInclusion(
      owner,
      "exclude-added-page",
      bookId,
      primaryRunId,
      addedPageId,
      false
    );
    expect(excludeAdded.status).toBe(200);
    expect(excludeAdded.body).toEqual({
      pageId: addedPageId,
      included: false,
    });

    // With 1 slot freed, adding another photo now succeeds!
    const secondAdd = await hostedApi.addBookRunPages(
      owner,
      "add-photos-after-freeing-slot",
      bookId,
      primaryRunId,
      { photos: makePhotos(1) }
    );
    expect(secondAdd.status).toBe(201);
    const secondAddedRunId = String(secondAdd.body.runId);
    const secondAddedPageId = (
      secondAdd.body.pages as Array<{ pageId: string }>
    )[0]!.pageId;

    // Exclude the second unstarted addition and re-include the first added page
    // so we can test printable PDF with primary + approved added pages
    await hostedApi.setPageInclusion(
      owner,
      "exclude-second-added",
      bookId,
      primaryRunId,
      secondAddedPageId,
      false
    );
    await hostedApi.setPageInclusion(
      owner,
      "reinclude-first-added",
      bookId,
      primaryRunId,
      addedPageId,
      true
    );

    // Exclude 4 of the 5 primary pages so we only need to approve 1 primary + 1 added page
    const primaryDetail = await hostedApi.getBookRun(
      owner,
      bookId,
      primaryRunId
    );
    const primaryPages = primaryDetail.body.pages as Array<{ pageId: string }>;
    for (const p of primaryPages.slice(1)) {
      await hostedApi.setPageInclusion(
        owner,
        `exclude-primary-${p.pageId}`,
        bookId,
        primaryRunId,
        p.pageId,
        false
      );
    }

    // Seed clean PNG candidates & human-approve primaryPages[0] and addedPageId
    const approveWithPng = async (
      targetRunId: string,
      targetPageId: string,
      pngBytes: Uint8Array
    ) => {
      const candidateId = `cand-${targetPageId}`;
      const artifactId = `clean:${candidateId}`;
      const objectKey = `books/${bookId}/runs/${targetRunId}/pages/${targetPageId}/candidates/${candidateId}/clean.png`;
      const pngSha = await digest(pngBytes);
      await env.PIPELINE_ARTIFACTS.put(objectKey, pngBytes, {
        httpMetadata: { contentType: "image/png" },
      });
      await env.PIPELINE_DB.batch([
        env.PIPELINE_DB.prepare(
          `INSERT INTO operations
           (operation_id, run_id, page_id, operation_kind, status, semantic_attempt, infrastructure_retry_count, created_at, updated_at, completed_at)
           VALUES (?, ?, ?, 'generate_initial', 'completed', 0, 0, ?, ?, ?)`
        ).bind(
          `op-${targetPageId}`,
          targetRunId,
          targetPageId,
          now.toISOString(),
          now.toISOString(),
          now.toISOString()
        ),
        env.PIPELINE_DB.prepare(
          `INSERT INTO artifacts
           (artifact_id, run_id, page_id, producing_operation_id, object_key, artifact_kind, schema_version, sha256, byte_size, mime_type, retention_class, created_at)
           VALUES (?, ?, ?, ?, ?, 'candidate_clean', '2026-11-10', ?, ?, 'image/png', 'derived', ?)`
        ).bind(
          artifactId,
          targetRunId,
          targetPageId,
          `op-${targetPageId}`,
          objectKey,
          pngSha,
          pngBytes.byteLength,
          now.toISOString()
        ),
        env.PIPELINE_DB.prepare(
          `INSERT INTO candidates
           (candidate_id, page_id, operation_id, repair_round_id, generation_kind, ordinal, raw_artifact_id, clean_artifact_id, created_at)
           VALUES (?, ?, ?, NULL, 'initial', 1, NULL, ?, ?)`
        ).bind(
          candidateId,
          targetPageId,
          `op-${targetPageId}`,
          artifactId,
          now.toISOString()
        ),
        env.PIPELINE_DB.prepare(
          `UPDATE pages SET state = 'analyzing' WHERE page_id = ?`
        ).bind(targetPageId),
        env.PIPELINE_DB.prepare(
          `UPDATE pages SET state = 'generating' WHERE page_id = ?`
        ).bind(targetPageId),
        env.PIPELINE_DB.prepare(
          `UPDATE pages SET state = 'print_qa' WHERE page_id = ?`
        ).bind(targetPageId),
        env.PIPELINE_DB.prepare(
          `UPDATE pages SET state = 'style_qa' WHERE page_id = ?`
        ).bind(targetPageId),
        env.PIPELINE_DB.prepare(
          `UPDATE pages SET state = 'needs_human_review' WHERE page_id = ?`
        ).bind(targetPageId),
      ]);
      await hostedApi.reviewCandidate(
        owner,
        `approve-${targetPageId}`,
        bookId,
        targetPageId,
        {
          candidateId,
          decision: "approved",
          originalPageId: targetPageId,
        }
      );
    };

    await approveWithPng(primaryRunId, primaryPages[0]!.pageId, MINI_PNGS[0]);
    await approveWithPng(addedRunId, addedPageId, MINI_PNGS[1]);

    // Printable PDF should include 1 cover + 2 interior (primary + added) + 1 back = 4 pages
    const pdfResponse = await hostedApi.downloadPrintablePdf(
      owner,
      bookId,
      primaryRunId
    );
    expect(pdfResponse.status).toBe(200);
    const pdfDoc = await PDFDocument.load(await pdfResponse.arrayBuffer());
    expect(pdfDoc.getPageCount()).toBe(4);

    // listBooks latestRun summary counts the added page and marks reviewComplete = true
    const booksRes = await hostedApi.listBooks(owner);
    const bookEntry = (
      booksRes.body.books as Array<{
        bookId: string;
        latestRun: {
          runId: string;
          includedPageCount: number;
          humanApprovedPageCount: number;
          reviewComplete: boolean;
        };
      }>
    ).find(b => b.bookId === bookId);
    expect(bookEntry?.latestRun).toMatchObject({
      runId: primaryRunId,
      includedPageCount: 2,
      humanApprovedPageCount: 2,
      reviewComplete: true,
    });

    // getAdminBookCosts reports page_addition runs cleanly
    const adminRes = await hostedApi.getAdminBookCosts();
    const adminBook = (
      adminRes.body.books as Array<{
        bookId: string;
        runs: Array<{ runId: string; regenerationKind: string }>;
      }>
    ).find(b => b.bookId === bookId);
    expect(
      adminBook?.runs.find(r => r.runId === addedRunId)?.regenerationKind
    ).toBe("page_addition");
    expect(
      adminBook?.runs.find(r => r.runId === secondAddedRunId)?.regenerationKind
    ).toBe("page_addition");
  });
});

const seedReviewablePage = async () => {
  const timestamp = new Date("2026-11-10T12:00:00.000Z").toISOString();
  const bookId = "book-review-owner";
  const runId = "run-review-owner";
  const photoId = "photo-review-owner";
  const pageId = "page-review-owner";
  const candidateId = "candidate-review-owner";
  const artifactId = "clean:candidate-review-owner";
  const objectKey =
    "books/book-review-owner/runs/run-review-owner/pages/page-review-owner/candidates/candidate-review-owner/clean.png";
  const artifactBytes = new TextEncoder().encode("clean candidate");
  const artifactSha = await digest(artifactBytes);
  await env.PIPELINE_DB.batch([
    env.PIPELINE_DB.prepare(
      `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
       VALUES (?, ?, 'review', ?, ?)`
    ).bind(bookId, "user-owner", timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
       VALUES (?, ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 3000, ?, ?, ?)`
    ).bind(runId, bookId, timestamp, timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      "INSERT INTO photos VALUES (?, ?, 1, ?, 'accepted', ?)"
    ).bind(photoId, runId, `source:${photoId}`, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO pages
       (page_id, run_id, photo_id, state, initial_candidate_count,
        repair_round_count, approved_candidate_id, approval_source,
        terminal_reason, created_at, updated_at)
       VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
    ).bind(pageId, runId, photoId, timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO operations
       VALUES ('generate-review-owner', ?, ?, 'generate_initial', 'completed',
               0, 1, '{}', NULL, ?, ?, ?)`
    ).bind(runId, pageId, timestamp, timestamp, timestamp),
  ]);
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'analyzing' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'generating' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    `INSERT INTO candidates
     (candidate_id, page_id, operation_id, repair_round_id, generation_kind,
      ordinal, raw_artifact_id, clean_artifact_id, created_at)
     VALUES (?, ?, 'generate-review-owner', NULL, 'initial', 1, NULL, ?, ?)`
  )
    .bind(candidateId, pageId, artifactId, timestamp)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'print_qa' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'needs_human_review', terminal_reason = 'style_below_threshold' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_ARTIFACTS.put(objectKey, artifactBytes, {
    httpMetadata: { contentType: "image/png" },
    customMetadata: {
      artifactId,
      runId,
      sha256: artifactSha,
      schemaVersion: "2026-11-10",
      retentionClass: "derived",
    },
    sha256: await crypto.subtle.digest("SHA-256", artifactBytes),
  });
  await env.PIPELINE_DB.prepare(
    `INSERT INTO artifacts
     (artifact_id, run_id, page_id, producing_operation_id, object_key,
      artifact_kind, schema_version, sha256, byte_size, mime_type, provider,
      model, retention_class, deleted_at, created_at)
     VALUES (?, ?, ?, 'generate-review-owner', ?, 'candidate_clean',
             '2026-11-10', ?, ?, 'image/png', 'mock', 'mock-v1',
             'derived', NULL, ?)`
  )
    .bind(
      artifactId,
      runId,
      pageId,
      objectKey,
      artifactSha,
      artifactBytes.byteLength,
      timestamp
    )
    .run();
  return { bookId, runId, pageId, candidateId, artifactId };
};

const seedAutoApprovedPage = async () => {
  const timestamp = new Date("2026-11-10T12:00:00.000Z").toISOString();
  const bookId = "book-auto-approved";
  const runId = "run-auto-approved";
  const photoId = "photo-auto-approved";
  const pageId = "page-auto-approved";
  const candidateId = "candidate-auto-approved";
  const artifactId = "clean:candidate-auto-approved";
  const objectKey =
    "books/book-auto-approved/runs/run-auto-approved/pages/page-auto-approved/candidates/candidate-auto-approved/clean.png";
  const artifactBytes = new TextEncoder().encode("clean candidate");
  const artifactSha = await digest(artifactBytes);
  await env.PIPELINE_DB.batch([
    env.PIPELINE_DB.prepare(
      `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
       VALUES (?, ?, 'review', ?, ?)`
    ).bind(bookId, "user-owner", timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
       VALUES (?, ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 3000, ?, ?, ?)`
    ).bind(runId, bookId, timestamp, timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      "INSERT INTO photos VALUES (?, ?, 1, ?, 'accepted', ?)"
    ).bind(photoId, runId, `source:${photoId}`, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO pages
       (page_id, run_id, photo_id, state, initial_candidate_count,
        repair_round_count, approved_candidate_id, approval_source,
        terminal_reason, created_at, updated_at)
       VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
    ).bind(pageId, runId, photoId, timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO operations
       VALUES ('generate-auto-approved', ?, ?, 'generate_initial', 'completed',
               0, 1, '{}', NULL, ?, ?, ?)`
    ).bind(runId, pageId, timestamp, timestamp, timestamp),
  ]);
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'analyzing' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'generating' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    `INSERT INTO candidates
     (candidate_id, page_id, operation_id, repair_round_id, generation_kind,
      ordinal, raw_artifact_id, clean_artifact_id, created_at)
     VALUES (?, ?, 'generate-auto-approved', NULL, 'initial', 1, NULL, ?, ?)`
  )
    .bind(candidateId, pageId, artifactId, timestamp)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'print_qa' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  // Mirrors decideStyleQa's dual_qa_passed path: both QA kinds pass, the
  // page moves print_qa -> style_qa -> approved, and approval_source is set
  // to 'automatic' -- it never visits needs_human_review, unlike
  // seedReviewablePage.
  await env.PIPELINE_DB.batch([
    env.PIPELINE_DB.prepare(
      `INSERT INTO qa_results
       (qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at)
       VALUES (?, ?, 'print', 'passed', 1.0, NULL, ?)`
    ).bind(`qa:print:${candidateId}`, candidateId, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO qa_results
       (qa_result_id, candidate_id, qa_kind, status, overall_score, artifact_id, created_at)
       VALUES (?, ?, 'style', 'passed', 1.0, NULL, ?)`
    ).bind(`qa:style:${candidateId}`, candidateId, timestamp),
  ]);
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'style_qa' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    `UPDATE pages SET state = 'approved', approval_source = 'automatic',
       approved_candidate_id = ? WHERE page_id = ?`
  )
    .bind(candidateId, pageId)
    .run();
  await env.PIPELINE_ARTIFACTS.put(objectKey, artifactBytes, {
    httpMetadata: { contentType: "image/png" },
    customMetadata: {
      artifactId,
      runId,
      sha256: artifactSha,
      schemaVersion: "2026-11-10",
      retentionClass: "derived",
    },
    sha256: await crypto.subtle.digest("SHA-256", artifactBytes),
  });
  await env.PIPELINE_DB.prepare(
    `INSERT INTO artifacts
     (artifact_id, run_id, page_id, producing_operation_id, object_key,
      artifact_kind, schema_version, sha256, byte_size, mime_type, provider,
      model, retention_class, deleted_at, created_at)
     VALUES (?, ?, ?, 'generate-auto-approved', ?, 'candidate_clean',
             '2026-11-10', ?, ?, 'image/png', 'mock', 'mock-v1',
             'derived', NULL, ?)`
  )
    .bind(
      artifactId,
      runId,
      pageId,
      objectKey,
      artifactSha,
      artifactBytes.byteLength,
      timestamp
    )
    .run();
  return { bookId, runId, pageId, candidateId };
};

const seedIntakeRejectedPage = async () => {
  const timestamp = new Date("2026-11-10T12:00:00.000Z").toISOString();
  const bookId = "book-intake-rejected";
  const runId = "run-intake-rejected";
  const photoId = "photo-intake-rejected";
  const pageId = "page-intake-rejected";
  await env.PIPELINE_DB.batch([
    env.PIPELINE_DB.prepare(
      `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
       VALUES (?, ?, 'review', ?, ?)`
    ).bind(bookId, "user-owner", timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, completed_at)
       VALUES (?, ?, 'partially_completed', 'pictobook-preschool-v0.1', 7000, 0, ?, ?, ?)`
    ).bind(runId, bookId, timestamp, timestamp, timestamp),
    env.PIPELINE_DB.prepare(
      "INSERT INTO photos VALUES (?, ?, 1, ?, 'rejected', ?)"
    ).bind(photoId, runId, `source:${photoId}`, timestamp),
    env.PIPELINE_DB.prepare(
      `INSERT INTO pages
       (page_id, run_id, photo_id, state, initial_candidate_count,
        repair_round_count, approved_candidate_id, approval_source,
        terminal_reason, created_at, updated_at)
       VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
    ).bind(pageId, runId, photoId, timestamp, timestamp),
  ]);
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'analyzing' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  await env.PIPELINE_DB.prepare(
    "UPDATE pages SET state = 'intake_rejected', terminal_reason = 'too_dark' WHERE page_id = ?"
  )
    .bind(pageId)
    .run();
  return { bookId, runId, photoId, pageId };
};

// Keep sha256Hex in scope for helpers that compute hashes
void sha256Hex;

const digest = async (bytes: Uint8Array): Promise<string> => {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), value =>
    value.toString(16).padStart(2, "0")
  ).join("");
};

const MINI_PNGS = [
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAC0lEQVQImWNgwAIAABUAAbJuDnMAAAAASUVORK5CYII=",
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAFCAIAAADtz9qMAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgoBAAAABBAAFDlc3UAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAYAAAAHCAIAAACk8qu6AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgGAQAAACFAAFDsYaHAAAAAElFTkSuQmCC",
].map(png => Uint8Array.from(atob(png), char => char.charCodeAt(0)));

async function seedPrintablePage({
  runId,
  pageId,
  ordinal,
}: {
  runId: string;
  pageId: string;
  ordinal: number;
}) {
  const photoId = `photo-${pageId}`;
  const candidateId = `candidate-${pageId}-0-1`;
  const artifactId = `clean:${candidateId}`;
  const operationId = `generate:${pageId}`;
  const time = now.toISOString();
  const db = env.PIPELINE_DB;
  await db.batch([
    db
      .prepare("INSERT INTO photos VALUES (?, ?, ?, ?, 'accepted', ?)")
      .bind(photoId, runId, ordinal, `source:${photoId}`, time),
    db
      .prepare(
        `INSERT INTO pages (page_id, run_id, photo_id, state, initial_candidate_count,
          repair_round_count, approved_candidate_id, approval_source, terminal_reason, created_at, updated_at)
         VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
      )
      .bind(pageId, runId, photoId, time, time),
    db
      .prepare(
        "INSERT INTO operations VALUES (?, ?, ?, 'generate_initial', 'completed', 0, 1, '{}', NULL, ?, ?, ?)"
      )
      .bind(operationId, runId, pageId, time, time, time),
    db
      .prepare(
        "INSERT INTO candidates (candidate_id, page_id, operation_id, repair_round_id, generation_kind, ordinal, raw_artifact_id, clean_artifact_id, created_at) VALUES (?, ?, ?, NULL, 'initial', 1, NULL, ?, ?)"
      )
      .bind(candidateId, pageId, operationId, artifactId, time),
    db
      .prepare(
        "INSERT INTO artifacts VALUES (?, ?, ?, ?, ?, 'candidate_clean', 'test', ?, 0, 'image/png', 'mock', 'mock-v1', 'derived', NULL, ?)"
      )
      .bind(
        artifactId,
        runId,
        pageId,
        operationId,
        `test/print/${artifactId}`,
        "0".repeat(64),
        time
      ),
    ...["analyzing", "generating", "print_qa", "needs_human_review"].map(
      state =>
        db
          .prepare("UPDATE pages SET state = ? WHERE page_id = ?")
          .bind(state, pageId)
    ),
  ]);
  return candidateId;
}

async function setPrintableCandidate(
  pageId: string,
  bytes: Uint8Array,
  mimeType = "image/png"
) {
  const artifact = await env.PIPELINE_DB.prepare(
    "SELECT a.artifact_id, a.object_key FROM artifacts a JOIN candidates c ON c.clean_artifact_id = a.artifact_id WHERE c.page_id = ?"
  )
    .bind(pageId)
    .first<{ artifact_id: string; object_key: string }>();
  const sha = await digest(bytes);
  await env.PIPELINE_ARTIFACTS.put(artifact!.object_key, bytes, {
    httpMetadata: { contentType: mimeType },
  });
  await env.PIPELINE_DB.prepare(
    "UPDATE artifacts SET sha256 = ?, byte_size = ?, mime_type = ? WHERE artifact_id = ?"
  )
    .bind(sha, bytes.length, mimeType, artifact!.artifact_id)
    .run();
}

const scalar = async (query: string): Promise<number> => {
  const row =
    await env.PIPELINE_DB.prepare(query).first<Record<string, number>>();
  if (!row) throw new Error(`No result for ${query}`);
  return Object.values(row)[0] ?? 0;
};
