import { env } from "cloudflare:workers";
import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ProductionBookRun,
  type ImageArtifactResult,
  type ImageOperationInput,
  type ImageProcessor,
  type WorkflowSteps,
} from "../src/book-run/bookRun.js";
import { createSyntheticBookRun } from "../src/book-run/syntheticBookRun.js";
import { LocalMockImageProcessor } from "../src/book-run/localMockImageProcessor.js";
import { R2ArtifactStore } from "../src/storage/r2ArtifactStore.js";
import { objectKeys } from "../src/domain/objectKeys.js";

class ImmediateSteps implements WorkflowSteps {
  readonly names: string[] = [];

  async do<T extends Rpc.Serializable<T>>(
    name: string,
    configOrCallback: WorkflowStepConfig | (() => Promise<T>),
    maybeCallback?: () => Promise<T>
  ): Promise<T> {
    this.names.push(name);
    const callback =
      typeof configOrCallback === "function" ? configOrCallback : maybeCallback;
    if (!callback) throw new Error(`Missing callback for ${name}`);
    return callback();
  }
}

class FakeImageProcessor implements ImageProcessor {
  cleanup(input: ImageOperationInput): Promise<ImageArtifactResult> {
    return this.write(
      input,
      "image/png",
      new TextEncoder().encode(`clean:${input.input.sha256}`)
    );
  }

  printQa(input: ImageOperationInput): Promise<ImageArtifactResult> {
    const assessment = {
      status: "passed" as const,
      score: 1,
      widthPx: 2480,
      heightPx: 3508,
      isCorrectAspectRatio: true,
      isBlackAndWhiteOnly: true,
      blackPixelRatio: 0.1,
      whitePixelRatio: 0.9,
      grayPixelRatio: 0,
    };
    return this.write(
      input,
      "application/json",
      new TextEncoder().encode(JSON.stringify({ assessment })),
      assessment
    );
  }

  private async write(
    input: ImageOperationInput,
    mimeType: "image/png" | "application/json",
    body: Uint8Array,
    assessment?: ImageArtifactResult["assessment"]
  ): Promise<ImageArtifactResult> {
    const digest = await crypto.subtle.digest("SHA-256", body);
    const sha256 = Array.from(new Uint8Array(digest), value =>
      value.toString(16).padStart(2, "0")
    ).join("");
    await env.PIPELINE_ARTIFACTS.put(input.output.objectKey, body, {
      httpMetadata: { contentType: mimeType },
      customMetadata: {
        artifactid: input.output.artifactId,
        sha256,
        schemaversion: "2026-11-08",
      },
      sha256: digest,
    });
    return {
      operationId: input.operationId,
      status: "created",
      artifact: {
        artifactId: input.output.artifactId,
        objectKey: input.output.objectKey,
        sourceArtifactId: input.input.artifactId,
        sha256,
        byteSize: body.byteLength,
        mimeType,
      },
      assessment,
    };
  }
}

class NormalizingFakeImageProcessor extends FakeImageProcessor {
  normalize(input: ImageOperationInput): Promise<ImageArtifactResult> {
    return this.cleanup(input);
  }
}

class ConcurrencyTrackingImageProcessor extends FakeImageProcessor {
  private inFlight = 0;
  maxInFlight = 0;

  constructor(
    private readonly delayMs: number,
    private readonly options: { failNormalizePageIds?: Set<string> } = {}
  ) {
    super();
  }

  async normalize(input: ImageOperationInput): Promise<ImageArtifactResult> {
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    try {
      await new Promise(resolve => setTimeout(resolve, this.delayMs));
      if (this.options.failNormalizePageIds?.has(input.pageId)) {
        throw new Error(`Simulated normalize failure for ${input.pageId}`);
      }
      return await super.cleanup(input);
    } finally {
      this.inFlight -= 1;
    }
  }
}

describe("Durable Book Run workflow", () => {
  beforeEach(async () => {
    await reset();
    const migrations = Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[];
    await applyD1Migrations(env.PIPELINE_DB, migrations);
  });

  it("repairs once, approves on dual QA, and replays without charges or Candidates", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_pass_after_repair",
    });
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeImageProcessor(),
      () => "2026-11-10T12:00:00.000Z"
    );
    const first = await pipeline.run(created.runId, new ImmediateSteps());

    expect(first.status).toBe("completed");
    expect(await scalar("SELECT count(*) FROM candidates")).toBe(5);
    expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(2);
    expect(await scalar("SELECT cost_spent_micros FROM book_runs")).toBe(5_000);
    expect(await scalar("SELECT repair_round_count FROM pages")).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'approved' AND approval_source = 'automatic'"
      )
    ).toBe(1);

    const replay = await pipeline.run(created.runId, new ImmediateSteps());
    expect(replay.status).toBe("completed");
    expect(await scalar("SELECT count(*) FROM candidates")).toBe(5);
    expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(2);
    expect(await scalar("SELECT cost_spent_micros FROM book_runs")).toBe(5_000);
  });

  it("completes a mock page run using only the local R2 image processor", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_pass_initial",
    });
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new LocalMockImageProcessor(env.PIPELINE_ARTIFACTS),
      () => "2026-11-10T12:00:00.000Z"
    );

    const result = await pipeline.run(created.runId, new ImmediateSteps());

    expect(result.status).toBe("completed");
    expect(
      await scalar("SELECT count(*) FROM pages WHERE state = 'approved'")
    ).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM artifacts WHERE mime_type = 'image/svg+xml'"
      )
    ).toBeGreaterThan(0);
  });

  it("stops after the second Repair Round", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_never_pass",
    });
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeImageProcessor(),
      () => "2026-11-10T12:00:00.000Z"
    );

    const result = await pipeline.run(created.runId, new ImmediateSteps());

    expect(result.status).toBe("partially_completed");
    expect(await scalar("SELECT count(*) FROM candidates")).toBe(7);
    expect(await scalar("SELECT count(*) FROM repair_rounds")).toBe(2);
    expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(3);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'needs_human_review' AND terminal_reason = 'maximum_rounds_reached'"
      )
    ).toBe(1);
  });

  it("stops before provider submission when the cost ceiling is insufficient", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_pass_initial",
    });
    await env.PIPELINE_DB.prepare(
      "UPDATE book_runs SET cost_ceiling_micros = 2999 WHERE run_id = ?"
    )
      .bind(created.runId)
      .run();
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeImageProcessor(),
      () => "2026-11-10T12:00:00.000Z"
    );

    const result = await pipeline.run(created.runId, new ImmediateSteps());

    expect(result.status).toBe("partially_completed");
    expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(0);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'budget_exhausted'"
      )
    ).toBe(1);
  });

  it("records an infrastructure failure as terminal review state", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_pass_initial",
    });
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new FakeImageProcessor(),
      () => "2026-11-10T12:00:00.000Z"
    );
    await env.PIPELINE_DB.prepare(
      "UPDATE book_runs SET status = 'running' WHERE run_id = ?"
    )
      .bind(created.runId)
      .run();
    await env.PIPELINE_DB.prepare(
      "UPDATE pages SET state = 'analyzing' WHERE run_id = ?"
    )
      .bind(created.runId)
      .run();
    await env.PIPELINE_DB.prepare(
      "UPDATE pages SET state = 'generating' WHERE run_id = ?"
    )
      .bind(created.runId)
      .run();

    await pipeline.failRun(created.runId, "workflow_step_failed");

    expect(
      await scalar("SELECT count(*) FROM book_runs WHERE status = 'failed'")
    ).toBe(1);
    expect(
      await scalar(
        "SELECT count(*) FROM pages WHERE state = 'provider_failed' AND terminal_reason = 'workflow_step_failed'"
      )
    ).toBe(1);
  });

  describe("Gemini photo intake analysis", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("stops a page at intake_rejected when Gemini rejects the source photo and never starts generation", async () => {
      const { runId } = await createGeminiBookRun("intake-reject");
      const calls = stubGeminiIntakeFetch({
        status: "rejected",
        reasons: ["too_dark"],
        message: "This photo is too dark to use.",
      });
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new FakeImageProcessor(),
        () => "2026-11-10T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toContain(
        "/models/gemini-3.8-flash:generateContent"
      );
      expect(calls[0]?.url).not.toContain("gemini-nano-banana-2.1");
      expect(calls[0]?.body).toMatchObject({
        generationConfig: {
          responseMimeType: "application/json",
        },
      });
      expect(
        await scalar(
          "SELECT count(*) FROM pages WHERE state = 'intake_rejected' AND terminal_reason = 'too_dark'"
        )
      ).toBe(1);
      expect(
        await scalar(
          "SELECT count(*) FROM photos WHERE intake_status = 'rejected'"
        )
      ).toBe(1);
      expect(await scalar("SELECT count(*) FROM candidates")).toBe(0);
      expect(
        await scalar(
          "SELECT count(*) FROM operations WHERE operation_kind = 'analyze_photo' AND status = 'completed'"
        )
      ).toBe(1);

      // Replaying the run must not re-call Gemini or change the outcome.
      vi.stubGlobal("fetch", async (): Promise<Response> => {
        throw new Error("Gemini should not be called again on replay");
      });
      const replay = await pipeline.run(runId, new ImmediateSteps());
      expect(replay.status).toBe("partially_completed");
      expect(
        await scalar(
          "SELECT count(*) FROM operations WHERE operation_kind = 'analyze_photo'"
        )
      ).toBe(1);
    });

    it("stops a page at intake_needs_review when Gemini flags the source photo as borderline", async () => {
      const { runId } = await createGeminiBookRun("intake-review", {
        visionModel: "gemini-4-hydrogen",
      });
      const calls = stubGeminiIntakeFetch({
        status: "needs_review",
        reasons: ["too_cluttered"],
        message: "This photo has a lot going on in the background.",
      });
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new FakeImageProcessor(),
        () => "2026-11-10T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toContain(
        "/models/gemini-4-hydrogen:generateContent"
      );
      expect(
        await scalar(
          "SELECT count(*) FROM pages WHERE state = 'intake_needs_review' AND terminal_reason = 'too_cluttered'"
        )
      ).toBe(1);
      expect(
        await scalar(
          "SELECT count(*) FROM photos WHERE intake_status = 'needs_review'"
        )
      ).toBe(1);
      expect(await scalar("SELECT count(*) FROM candidates")).toBe(0);
    });

    it("accepts the photo using the vision model and proceeds to generation with the image model", async () => {
      const { runId } = await createGeminiBookRun("intake-accept");
      const calls: Array<{ url: string }> = [];
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL): Promise<Response> => {
          const url = String(input);
          calls.push({ url });
          if (url.includes("/models/gemini-3.8-flash:generateContent")) {
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            status: "accepted",
                            reasons: [],
                            message: "Clear family photo.",
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          return new Response("generation stub failure", { status: 500 });
        }
      );
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new NormalizingFakeImageProcessor(),
        () => "2026-11-10T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );
      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(calls[0]?.url).toContain(
        "/models/gemini-3.8-flash:generateContent"
      );
      expect(
        calls.some(call =>
          call.url.includes("/models/gemini-nano-banana-2.1:generateContent")
        )
      ).toBe(true);
      expect(
        await scalar(
          "SELECT count(*) FROM photos WHERE intake_status = 'accepted'"
        )
      ).toBe(1);
      expect(
        await scalar(
          "SELECT count(*) FROM pages WHERE state = 'provider_failed' AND terminal_reason = 'workflow_step_failed'"
        )
      ).toBe(1);
    });

    it("falls back to gemini-3.8-flash when a gemini run has the default mock style_judge_model", async () => {
      const { runId } = await createGeminiBookRun("intake-fallback", {
        visionModel: "mock-style-v1",
      });
      const calls = stubGeminiIntakeFetch({
        status: "rejected",
        reasons: ["too_blurry"],
        message: "This photo is too blurry.",
      });
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new FakeImageProcessor(),
        () => "2026-11-10T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toContain(
        "/models/gemini-3.8-flash:generateContent"
      );
    });

    it("persists Gemini usage metadata, returned model, resolution, usage cost, and latency for intake, generation, and style QA", async () => {
      const { runId } = await createGeminiBookRun("usage-tracking");
      // 1x1 transparent PNG in base64
      const tinyPngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
      let flashCalls = 0;
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL): Promise<Response> => {
          const url = String(input);
          if (url.includes("/models/gemini-3.8-flash:generateContent")) {
            flashCalls += 1;
            if (flashCalls === 1) {
              // Photo intake
              return new Response(
                JSON.stringify({
                  modelVersion: "gemini-3.8-flash-001",
                  usageMetadata: {
                    promptTokenCount: 2000,
                    candidatesTokenCount: 100,
                    thoughtsTokenCount: 400,
                  },
                  candidates: [
                    {
                      content: {
                        parts: [
                          {
                            text: JSON.stringify({
                              status: "accepted",
                              reasons: [],
                              message: "Clear photo.",
                            }),
                          },
                        ],
                      },
                    },
                  ],
                }),
                { headers: { "content-type": "application/json" } }
              );
            }
            // Style QA
            return new Response(
              JSON.stringify({
                modelVersion: "gemini-3.8-flash-001",
                usageMetadata: {
                  promptTokenCount: 3000,
                  candidatesTokenCount: 200,
                  thoughtsTokenCount: 600,
                },
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            dimensions: {
                              lineWeight: 0.9,
                              facialVocabulary: 0.9,
                              detailDensity: 0.9,
                              proportions: 0.9,
                              backgroundRestraint: 0.9,
                              coloringAreaSize: 0.9,
                              sourceFidelity: 0.9,
                            },
                            findings: [],
                            correctionPrompt: "",
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          if (url.includes("/models/gemini-nano-banana-2.1:generateContent")) {
            return new Response(
              JSON.stringify({
                modelVersion: "gemini-nano-banana-2.1",
                usageMetadata: {
                  promptTokenCount: 4000,
                  candidatesTokenCount: 200,
                  thoughtsTokenCount: 1000,
                },
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          inlineData: {
                            mimeType: "image/png",
                            data: tinyPngBase64,
                          },
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          return new Response("unexpected url", { status: 500 });
        }
      );

      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new NormalizingFakeImageProcessor(),
        () => "2026-11-25T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );
      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("completed");
      expect(
        await scalar(
          `SELECT cost_spent_micros FROM book_runs WHERE run_id = '${runId}'`
        )
      ).toBe(1500);

      const attempts = await env.PIPELINE_DB.prepare(
        `SELECT operation_kind, model, returned_model, resolution,
                estimated_cost_micros, actual_cost_micros,
                input_tokens, output_tokens, thinking_tokens,
                usage_cost_micros, latency_ms
         FROM provider_attempts
         WHERE run_id = ?
         ORDER BY rowid ASC`
      )
        .bind(runId)
        .all<{
          operation_kind: string | null;
          model: string;
          returned_model: string | null;
          resolution: string | null;
          estimated_cost_micros: number;
          actual_cost_micros: number | null;
          input_tokens: number | null;
          output_tokens: number | null;
          thinking_tokens: number | null;
          usage_cost_micros: number | null;
          latency_ms: number | null;
        }>();

      expect(attempts.results).toHaveLength(3);
      expect(attempts.results[0]).toMatchObject({
        operation_kind: "intake",
        model: "gemini-3.8-flash",
        returned_model: "gemini-3.8-flash-001",
        resolution: null,
        estimated_cost_micros: 0,
        actual_cost_micros: 0,
        input_tokens: 2000,
        output_tokens: 100,
        thinking_tokens: 400,
        usage_cost_micros: 1850,
      });
      expect(attempts.results[0]?.latency_ms).toBeGreaterThanOrEqual(0);

      expect(attempts.results[1]).toMatchObject({
        operation_kind: "generate",
        model: "gemini-nano-banana-2.1",
        returned_model: "gemini-nano-banana-2.1",
        resolution: "2K",
        estimated_cost_micros: 1000,
        actual_cost_micros: 1000,
        input_tokens: 4000,
        output_tokens: 200,
        thinking_tokens: 1000,
        usage_cost_micros: 53200,
      });
      expect(attempts.results[1]?.latency_ms).toBeGreaterThanOrEqual(0);

      expect(attempts.results[2]).toMatchObject({
        operation_kind: "style_qa",
        model: "gemini-3.8-flash",
        returned_model: "gemini-3.8-flash-001",
        resolution: null,
        estimated_cost_micros: 500,
        actual_cost_micros: 500,
        input_tokens: 3000,
        output_tokens: 200,
        thinking_tokens: 600,
        usage_cost_micros: 2900,
      });
      expect(attempts.results[2]?.latency_ms).toBeGreaterThanOrEqual(0);
    });

    it("rejects high-style candidates that fail sourceFidelity and approves the faithful candidate instead", async () => {
      const { runId, pageId } = await createGeminiBookRun("source-fidelity");
      await env.PIPELINE_DB.prepare(
        `UPDATE book_run_execution_configs
         SET initial_candidate_count = 2
         WHERE run_id = ?`
      )
        .bind(runId)
        .run();
      await env.PIPELINE_DB.prepare(
        `UPDATE book_runs SET cost_ceiling_micros = 20000 WHERE run_id = ?`
      )
        .bind(runId)
        .run();

      const tinyPngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
      let flashCalls = 0;
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL): Promise<Response> => {
          const url = String(input);
          if (url.includes("/models/gemini-3.8-flash:generateContent")) {
            flashCalls += 1;
            if (flashCalls === 1) {
              return new Response(
                JSON.stringify({
                  candidates: [
                    {
                      content: {
                        parts: [
                          {
                            text: JSON.stringify({
                              status: "accepted",
                              reasons: [],
                              message: "Clear photo.",
                            }),
                          },
                        ],
                      },
                    },
                  ],
                }),
                { headers: { "content-type": "application/json" } }
              );
            }
            // Candidate 1: high pure-style scores (mean 0.786 >= 0.68) but low sourceFidelity (zoomed out / invented room)
            // Candidate 2: slightly lower style scores but high sourceFidelity (0.88)
            const dimensions =
              flashCalls === 2
                ? {
                    lineWeight: 0.86,
                    facialVocabulary: 0.86,
                    detailDensity: 0.86,
                    proportions: 0.86,
                    backgroundRestraint: 0.86,
                    coloringAreaSize: 0.86,
                    sourceFidelity: 0.34,
                  }
                : {
                    lineWeight: 0.72,
                    facialVocabulary: 0.72,
                    detailDensity: 0.72,
                    proportions: 0.72,
                    backgroundRestraint: 0.72,
                    coloringAreaSize: 0.72,
                    sourceFidelity: 0.88,
                  };
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            dimensions,
                            findings:
                              flashCalls === 2
                                ? [
                                    "Zoomed out and invented an off-frame living room and hidden face.",
                                  ]
                                : [],
                            correctionPrompt:
                              flashCalls === 2
                                ? "Preserve the close-up framing of the source photo."
                                : "",
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          if (url.includes("/models/gemini-nano-banana-2.1:generateContent")) {
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          inlineData: {
                            mimeType: "image/png",
                            data: tinyPngBase64,
                          },
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          return new Response("unexpected url", { status: 500 });
        }
      );

      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new NormalizingFakeImageProcessor(),
        () => "2026-12-17T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );
      const result = await pipeline.run(runId, new ImmediateSteps());
      expect(result.status).toBe("completed");

      const page = await env.PIPELINE_DB.prepare(
        "SELECT state, approved_candidate_id FROM pages WHERE page_id = ?"
      )
        .bind(pageId)
        .first<{ state: string; approved_candidate_id: string | null }>();
      expect(page).toEqual({
        state: "approved",
        approved_candidate_id: `candidate-${pageId}-0-2`,
      });

      const qaRows = await env.PIPELINE_DB.prepare(
        `SELECT candidate_id, status, overall_score
         FROM qa_results
         WHERE qa_kind = 'style' AND candidate_id LIKE ?
         ORDER BY candidate_id ASC`
      )
        .bind(`candidate-${pageId}-%`)
        .all<{ candidate_id: string; status: string; overall_score: number }>();
      expect(qaRows.results).toHaveLength(2);
      expect(qaRows.results[0]?.status).toBe("needs_review");
      expect(qaRows.results[0]?.overall_score).toBeGreaterThan(0.68);
      expect(qaRows.results[1]?.status).toBe("passed");
    });

    it("rejects overly dense candidates that fail the colorability dimension floor despite a passing mean", async () => {
      const { runId, pageId } = await createGeminiBookRun("colorability-floor");
      await env.PIPELINE_DB.prepare(
        `UPDATE book_run_execution_configs
         SET initial_candidate_count = 2
         WHERE run_id = ?`
      )
        .bind(runId)
        .run();
      await env.PIPELINE_DB.prepare(
        `UPDATE book_runs SET cost_ceiling_micros = 20000 WHERE run_id = ?`
      )
        .bind(runId)
        .run();

      const tinyPngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
      let flashCalls = 0;
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL): Promise<Response> => {
          const url = String(input);
          if (url.includes("/models/gemini-3.8-flash:generateContent")) {
            flashCalls += 1;
            if (flashCalls === 1) {
              return new Response(
                JSON.stringify({
                  candidates: [
                    {
                      content: {
                        parts: [
                          {
                            text: JSON.stringify({
                              status: "accepted",
                              reasons: [],
                              message: "Clear photo.",
                            }),
                          },
                        ],
                      },
                    },
                  ],
                }),
                { headers: { "content-type": "application/json" } }
              );
            }
            // Candidate 1: mean 0.696 >= 0.68 and sourceFidelity 0.75 >= 0.60,
            // but detailDensity 0.58 < 0.62 and coloringAreaSize 0.60 < 0.62
            const dimensions =
              flashCalls === 2
                ? {
                    lineWeight: 0.72,
                    facialVocabulary: 0.8,
                    detailDensity: 0.58,
                    proportions: 0.74,
                    backgroundRestraint: 0.68,
                    coloringAreaSize: 0.6,
                    sourceFidelity: 0.75,
                  }
                : {
                    lineWeight: 0.72,
                    facialVocabulary: 0.78,
                    detailDensity: 0.7,
                    proportions: 0.74,
                    backgroundRestraint: 0.72,
                    coloringAreaSize: 0.72,
                    sourceFidelity: 0.74,
                  };
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            dimensions,
                            findings:
                              flashCalls === 2
                                ? [
                                    "Blossom clusters and roof rafters are overly dense for pencil coloring.",
                                  ]
                                : [],
                            correctionPrompt:
                              flashCalls === 2
                                ? "Simplify the cherry blossoms into larger, cohesive petal clusters."
                                : "",
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          if (url.includes("/models/gemini-nano-banana-2.1:generateContent")) {
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          inlineData: {
                            mimeType: "image/png",
                            data: tinyPngBase64,
                          },
                        },
                      ],
                    },
                  },
                ],
              }),
              { headers: { "content-type": "application/json" } }
            );
          }
          return new Response("unexpected url", { status: 500 });
        }
      );

      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        new NormalizingFakeImageProcessor(),
        () => "2026-12-17T12:00:00.000Z",
        { apiKey: "test-gemini-key" }
      );
      const result = await pipeline.run(runId, new ImmediateSteps());
      expect(result.status).toBe("completed");

      const page = await env.PIPELINE_DB.prepare(
        "SELECT state, approved_candidate_id FROM pages WHERE page_id = ?"
      )
        .bind(pageId)
        .first<{ state: string; approved_candidate_id: string | null }>();
      expect(page).toEqual({
        state: "approved",
        approved_candidate_id: `candidate-${pageId}-0-2`,
      });

      const qaRows = await env.PIPELINE_DB.prepare(
        `SELECT candidate_id, status, overall_score
         FROM qa_results
         WHERE qa_kind = 'style' AND candidate_id LIKE ?
         ORDER BY candidate_id ASC`
      )
        .bind(`candidate-${pageId}-%`)
        .all<{ candidate_id: string; status: string; overall_score: number }>();
      expect(qaRows.results).toHaveLength(2);
      expect(qaRows.results[0]?.status).toBe("needs_review");
      expect(qaRows.results[0]?.overall_score).toBeGreaterThan(0.68);
      expect(qaRows.results[1]?.status).toBe("passed");
    });
  });

  describe("Bounded page concurrency", () => {
    it("runs up to pageConcurrency pages in flight simultaneously without exceeding the cap", async () => {
      const { runId } = await createMockBookRun(5, {
        executionProfile: "mock_pass_initial",
      });
      const processor = new ConcurrencyTrackingImageProcessor(25);
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        processor,
        () => "2026-11-10T12:00:00.000Z",
        {},
        { pageConcurrency: 3 }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("completed");
      expect(
        await scalar("SELECT count(*) FROM pages WHERE state = 'approved'")
      ).toBe(5);
      expect(processor.maxInFlight).toBe(3);
    });

    it("clamps pageConcurrency to the 1..4 policy range", async () => {
      const { runId } = await createMockBookRun(5, {
        executionProfile: "mock_pass_initial",
      });
      const processor = new ConcurrencyTrackingImageProcessor(25);
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        processor,
        () => "2026-11-10T12:00:00.000Z",
        {},
        { pageConcurrency: 10 }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("completed");
      expect(processor.maxInFlight).toBe(4);
    });

    it("never exceeds cost_ceiling_micros when concurrent pages race for budget", async () => {
      const { runId } = await createMockBookRun(4, {
        executionProfile: "mock_pass_initial",
        initialCandidateCount: 3,
        candidateCostMicros: 1_000,
        costCeilingMicros: 6_000,
      });
      const processor = new ConcurrencyTrackingImageProcessor(20);
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        processor,
        () => "2026-11-10T12:00:00.000Z",
        {},
        { pageConcurrency: 4 }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(
        await scalar("SELECT cost_spent_micros FROM book_runs")
      ).toBeLessThanOrEqual(6_000);
      expect(await scalar("SELECT cost_spent_micros FROM book_runs")).toBe(
        6_000
      );
      expect(
        await scalar("SELECT count(*) FROM pages WHERE state = 'approved'")
      ).toBe(2);
      expect(
        await scalar(
          "SELECT count(*) FROM pages WHERE state = 'budget_exhausted'"
        )
      ).toBe(2);
      expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(2);

      // Replaying the settled run must preserve spend and terminal states.
      const replay = await pipeline.run(runId, new ImmediateSteps());
      expect(replay.status).toBe("partially_completed");
      expect(await scalar("SELECT cost_spent_micros FROM book_runs")).toBe(
        6_000
      );
      expect(await scalar("SELECT count(*) FROM provider_attempts")).toBe(2);
    });

    it("isolates a page failure so sibling concurrent pages still complete", async () => {
      const { runId, pageIds } = await createMockBookRun(3, {
        executionProfile: "mock_pass_initial",
      });
      const failingPageId = pageIds[1]!;
      const processor = new ConcurrencyTrackingImageProcessor(20, {
        failNormalizePageIds: new Set([failingPageId]),
      });
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        processor,
        () => "2026-11-10T12:00:00.000Z",
        {},
        { pageConcurrency: 3 }
      );

      const result = await pipeline.run(runId, new ImmediateSteps());

      expect(result.status).toBe("partially_completed");
      expect(
        await scalar("SELECT count(*) FROM pages WHERE state = 'approved'")
      ).toBe(2);
      expect(
        await scalar(
          `SELECT count(*) FROM pages WHERE page_id = '${failingPageId}' AND state = 'provider_failed'`
        )
      ).toBe(1);
      expect(
        await scalar(
          "SELECT count(*) FROM book_runs WHERE status = 'partially_completed'"
        )
      ).toBe(1);
      expect(
        await scalar("SELECT count(*) FROM books WHERE status = 'review'")
      ).toBe(1);
    });

    it("preserves sequential execution when pageConcurrency is 1", async () => {
      const { runId, pageIds } = await createMockBookRun(3, {
        executionProfile: "mock_pass_initial",
      });
      const processor = new ConcurrencyTrackingImageProcessor(15);
      const steps = new ImmediateSteps();
      const pipeline = new ProductionBookRun(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        processor,
        () => "2026-11-10T12:00:00.000Z",
        {},
        { pageConcurrency: 1 }
      );

      const result = await pipeline.run(runId, steps);

      expect(result.status).toBe("completed");
      expect(processor.maxInFlight).toBe(1);
      expect(
        await scalar("SELECT count(*) FROM pages WHERE state = 'approved'")
      ).toBe(3);

      const [firstPageId, secondPageId, thirdPageId] = pageIds;
      const lastIndexOf = (pageId: string) =>
        steps.names.reduce(
          (latest, name, index) => (name.includes(pageId) ? index : latest),
          -1
        );
      const firstIndexOf = (pageId: string) =>
        steps.names.findIndex(name => name.includes(pageId));

      expect(lastIndexOf(firstPageId!)).toBeLessThan(
        firstIndexOf(secondPageId!)
      );
      expect(lastIndexOf(secondPageId!)).toBeLessThan(
        firstIndexOf(thirdPageId!)
      );
    });
  });

  it("registers candidate_thumb artifacts and sets thumb_artifact_id on candidates", async () => {
    const created = await createSyntheticBookRun(env, {
      pageCount: 1,
      executionProfile: "mock_pass_initial",
    });
    const pipeline = new ProductionBookRun(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      new LocalMockImageProcessor(env.PIPELINE_ARTIFACTS),
      () => "2026-11-10T12:00:00.000Z"
    );
    const result = await pipeline.run(created.runId, new ImmediateSteps());
    expect(result.status).toBe("completed");

    const candidates = await env.PIPELINE_DB.prepare(
      `SELECT c.candidate_id, c.clean_artifact_id, c.thumb_artifact_id
       FROM candidates c
       JOIN pages p ON p.page_id = c.page_id
       WHERE p.run_id = ?`
    )
      .bind(created.runId)
      .all<{
        candidate_id: string;
        clean_artifact_id: string | null;
        thumb_artifact_id: string | null;
      }>();
    expect(candidates.results.length).toBeGreaterThan(0);

    for (const candidate of candidates.results) {
      expect(candidate.thumb_artifact_id).toBe(
        `thumb:${candidate.candidate_id}`
      );
      const thumbArtifact = await env.PIPELINE_DB.prepare(
        `SELECT artifact_id, artifact_kind, retention_class, object_key
         FROM artifacts WHERE artifact_id = ?`
      )
        .bind(candidate.thumb_artifact_id)
        .first<{
          artifact_id: string;
          artifact_kind: string;
          retention_class: string;
          object_key: string;
        }>();
      expect(thumbArtifact).toMatchObject({
        artifact_id: `thumb:${candidate.candidate_id}`,
        artifact_kind: "candidate_thumb",
        retention_class: "derived",
      });
      expect(thumbArtifact?.object_key).toMatch(
        new RegExp(`/candidates/${candidate.candidate_id}/thumb\\.webp$`)
      );
      const relation = await env.PIPELINE_DB.prepare(
        `SELECT relation_kind FROM artifact_relations
         WHERE artifact_id = ? AND source_artifact_id = ?`
      )
        .bind(candidate.thumb_artifact_id, candidate.clean_artifact_id)
        .first<{ relation_kind: string }>();
      expect(relation?.relation_kind).toBe("derived_from");
      const r2Object = await env.PIPELINE_ARTIFACTS.head(
        thumbArtifact!.object_key
      );
      expect(r2Object).not.toBeNull();
    }
  });
});

const createMockBookRun = async (
  pageCount: number,
  options: {
    executionProfile?:
      | "mock_pass_initial"
      | "mock_pass_after_repair"
      | "mock_never_pass";
    initialCandidateCount?: number;
    candidateCostMicros?: number;
    costCeilingMicros?: number;
  } = {}
) => {
  const suffix = crypto.randomUUID();
  const bookId = `book-conc-${suffix}`;
  const runId = `run-conc-${suffix}`;
  const now = "2026-11-10T12:00:00.000Z";
  const executionProfile = options.executionProfile ?? "mock_pass_initial";
  const initialCandidateCount = options.initialCandidateCount ?? 2;
  const candidateCostMicros = options.candidateCostMicros ?? 1_000;
  const costCeilingMicros =
    options.costCeilingMicros ?? pageCount * 7 * candidateCostMicros;

  const statements: D1PreparedStatement[] = [
    env.PIPELINE_DB.prepare(
      `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
       VALUES (?, 'test-owner', 'draft', ?, ?)`
    ).bind(bookId, now, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros,
        cost_spent_micros, created_at, updated_at, completed_at)
       VALUES (?, ?, 'created', 'pictobook-preschool-v0.1', ?, 0, ?, ?, NULL)`
    ).bind(runId, bookId, costCeilingMicros, now, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_run_execution_configs
       (run_id, provider, model, style_judge_model, execution_profile,
        candidate_cost_micros, style_judge_cost_micros, initial_candidate_count, created_at)
       VALUES (?, 'mock', 'mock-coloring-page-v1', 'mock-style-v1', ?, ?, 0, ?, ?)`
    ).bind(
      runId,
      executionProfile,
      candidateCostMicros,
      initialCandidateCount,
      now
    ),
  ];

  const pageIds: string[] = [];
  const pages: Array<{
    pageId: string;
    photoId: string;
    sourceArtifactId: string;
  }> = [];
  for (let ordinal = 1; ordinal <= pageCount; ordinal += 1) {
    const padded = String(ordinal).padStart(2, "0");
    const photoId = `photo-${padded}-${suffix}`;
    const pageId = `page-${padded}-${suffix}`;
    const sourceArtifactId = `source:${photoId}`;
    pageIds.push(pageId);
    pages.push({ pageId, photoId, sourceArtifactId });
    statements.push(
      env.PIPELINE_DB.prepare(
        `INSERT INTO photos
         (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
         VALUES (?, ?, ?, NULL, 'pending', ?)`
      ).bind(photoId, runId, ordinal, now),
      env.PIPELINE_DB.prepare(
        `INSERT INTO pages
         (page_id, run_id, photo_id, state, initial_candidate_count,
          repair_round_count, approved_candidate_id, approval_source,
          terminal_reason, created_at, updated_at)
         VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
      ).bind(pageId, runId, photoId, now, now)
    );
  }
  await env.PIPELINE_DB.batch(statements);

  const artifacts = new R2ArtifactStore(
    env.PIPELINE_ARTIFACTS,
    env.PIPELINE_DB
  );
  for (const page of pages) {
    await artifacts.putImmutable({
      artifactId: page.sourceArtifactId,
      runId,
      pageId: page.pageId,
      objectKey: objectKeys.sourcePhoto({
        bookId,
        runId,
        photoId: page.photoId,
        revision: "v1.jpg",
      }),
      artifactKind: "source_photo",
      schemaVersion: "2026-11-10",
      body: new TextEncoder().encode(`source bytes for ${page.pageId}`),
      mimeType: "image/jpeg",
      provider: "upload",
      model: "none",
      retentionClass: "source",
      createdAt: now,
    });
    await env.PIPELINE_DB.prepare(
      "UPDATE photos SET source_artifact_id = ? WHERE photo_id = ?"
    )
      .bind(page.sourceArtifactId, page.photoId)
      .run();
  }

  return { bookId, runId, pageIds };
};

const createGeminiBookRun = async (
  suffix: string,
  options: { imageModel?: string; visionModel?: string } = {}
) => {
  const bookId = `book-${suffix}-${crypto.randomUUID()}`;
  const runId = `run-${suffix}-${crypto.randomUUID()}`;
  const photoId = `photo-${suffix}`;
  const pageId = `page-${suffix}`;
  const sourceArtifactId = `source:${photoId}`;
  const now = "2026-11-10T12:00:00.000Z";
  const stylePackVersion = "pictobook-preschool-v0.1";
  const imageModel = options.imageModel ?? "gemini-nano-banana-2.1";
  const visionModel = options.visionModel ?? "gemini-3.8-flash";

  await env.PIPELINE_DB.batch([
    env.PIPELINE_DB.prepare(
      `INSERT INTO books (book_id, owner_id, status, created_at, updated_at)
       VALUES (?, 'test-owner', 'draft', ?, ?)`
    ).bind(bookId, now, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_runs
       (run_id, book_id, status, style_pack_version, cost_ceiling_micros,
        cost_spent_micros, created_at, updated_at, completed_at)
       VALUES (?, ?, 'created', ?, 7000, 0, ?, ?, NULL)`
    ).bind(runId, bookId, stylePackVersion, now, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO book_run_execution_configs
       (run_id, provider, model, style_judge_model, execution_profile,
        candidate_cost_micros, style_judge_cost_micros, initial_candidate_count, created_at)
       VALUES (?, 'gemini', ?, ?, 'mock_pass_initial', 1000, 500, 1, ?)`
    ).bind(runId, imageModel, visionModel, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO photos (photo_id, run_id, ordinal, source_artifact_id, intake_status, created_at)
       VALUES (?, ?, 1, NULL, 'pending', ?)`
    ).bind(photoId, runId, now),
    env.PIPELINE_DB.prepare(
      `INSERT INTO pages
       (page_id, run_id, photo_id, state, initial_candidate_count,
        repair_round_count, approved_candidate_id, approval_source,
        terminal_reason, created_at, updated_at)
       VALUES (?, ?, ?, 'created', 0, 0, NULL, NULL, NULL, ?, ?)`
    ).bind(pageId, runId, photoId, now, now),
  ]);

  const artifacts = new R2ArtifactStore(
    env.PIPELINE_ARTIFACTS,
    env.PIPELINE_DB
  );
  await artifacts.putImmutable({
    artifactId: sourceArtifactId,
    runId,
    pageId,
    objectKey: objectKeys.sourcePhoto({
      bookId,
      runId,
      photoId,
      revision: "v1.jpg",
    }),
    artifactKind: "source_photo",
    schemaVersion: "2026-11-10",
    body: new TextEncoder().encode("fake source photo bytes"),
    mimeType: "image/jpeg",
    provider: "upload",
    model: "none",
    retentionClass: "source",
    createdAt: now,
  });
  await env.PIPELINE_DB.prepare(
    "UPDATE photos SET source_artifact_id = ? WHERE photo_id = ?"
  )
    .bind(sourceArtifactId, photoId)
    .run();

  await env.PIPELINE_ARTIFACTS.put(
    objectKeys.styleBible(stylePackVersion),
    "# Pictobook Preschool Style Bible\n\nKeep lines clean and simple."
  );

  return { bookId, runId, photoId, pageId };
};

const stubGeminiIntakeFetch = (result: {
  status: "accepted" | "rejected" | "needs_review";
  reasons: string[];
  message: string;
}) => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      calls.push({
        url: String(input),
        body: init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {},
      });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(result) }],
              },
            },
          ],
        }),
        { headers: { "content-type": "application/json" } }
      );
    }
  );
  return calls;
};

const scalar = async (query: string): Promise<number> => {
  const row =
    await env.PIPELINE_DB.prepare(query).first<Record<string, number>>();
  if (!row) throw new Error(`No row returned for ${query}`);
  return Object.values(row)[0] ?? 0;
};
