import { describe, expect, it } from "vitest";
import {
  MODEL_RATE_CARD,
  RATE_CARD_EFFECTIVE_DATE,
  RATE_CARD_VERSION,
  calculateUsageCostMicros,
  resolveModelRate,
} from "../src/domain/rateCard.js";

describe("rateCard", () => {
  it("exposes versioned metadata and source URLs for production models", () => {
    expect(RATE_CARD_VERSION).toBe("2026-11-23");
    expect(RATE_CARD_EFFECTIVE_DATE).toBe("2026-11-23");
    expect(
      MODEL_RATE_CARD["gemini-nano-banana-2.1"]?.imageOutputMicros?.["2K"]
    ).toBe(50_400);
    expect(MODEL_RATE_CARD["gemini-nano-banana-2.1"]?.sourceUrl).toContain(
      "gemini-nano-banana-2.1"
    );
    expect(MODEL_RATE_CARD["gemini-3.8-flash"]?.sourceUrl).toContain(
      "gemini-3.8-flash"
    );
  });

  it("resolves exact model IDs, models/ prefixes, and versioned snapshots", () => {
    expect(resolveModelRate("gemini-nano-banana-2.1")).not.toBeNull();
    expect(resolveModelRate("models/gemini-3.8-flash")).not.toBeNull();
    expect(resolveModelRate("gemini-3.8-flash-001")).not.toBeNull();
    expect(resolveModelRate("gemini-nano-banana-2.1-preview")).not.toBeNull();
    expect(resolveModelRate("unknown-model")).toBeNull();
    expect(resolveModelRate("")).toBeNull();
    expect(resolveModelRate(null)).toBeNull();
  });

  it("calculates 2K image output plus token costs for gemini-nano-banana-2.1", () => {
    // Two 2K candidates = 2 * 50,400 = 100,800 micros ($0.1008)
    expect(
      calculateUsageCostMicros({
        model: "gemini-nano-banana-2.1",
        resolution: "2K",
        imageCount: 2,
      })
    ).toBe(100_800);

    // 1 image (50,400) + 4,000 input (1,000) + 200 output (300) + 1,000 thinking (1,500) = 53,200
    expect(
      calculateUsageCostMicros({
        model: "gemini-nano-banana-2.1",
        resolution: "2K",
        imageCount: 1,
        inputTokens: 4_000,
        outputTokens: 200,
        thinkingTokens: 1_000,
      })
    ).toBe(53_200);
  });

  it("calculates token costs for gemini-3.8-flash (intake and style QA)", () => {
    // 10,000 input ($0.30/M -> 3,000) + 400 output ($2.50/M -> 1,000) + 800 thinking ($2.50/M -> 2,000) = 6,000
    expect(
      calculateUsageCostMicros({
        model: "gemini-3.8-flash",
        inputTokens: 10_000,
        outputTokens: 400,
        thinkingTokens: 800,
      })
    ).toBe(6_000);

    // Snapshot version matches the base rate card entry
    expect(
      calculateUsageCostMicros({
        model: "gemini-3.8-flash-001",
        inputTokens: 1_000,
        outputTokens: 200,
        thinkingTokens: 0,
      })
    ).toBe(800);
  });

  it("returns null when the model is unknown or no usage data is present", () => {
    expect(
      calculateUsageCostMicros({
        model: "mock-v1",
        inputTokens: 1_000,
        outputTokens: 500,
      })
    ).toBeNull();

    expect(
      calculateUsageCostMicros({
        model: "gemini-3.8-flash",
        inputTokens: null,
        outputTokens: null,
        thinkingTokens: null,
      })
    ).toBeNull();

    expect(
      calculateUsageCostMicros({
        model: "gemini-nano-banana-2.1",
        resolution: "2K",
        imageCount: 0,
      })
    ).toBeNull();
  });
});
