import { describe, expect, it } from "vitest";
import {
  buildGeminiImageGuidance,
  buildGenerationPromptForStylePack,
  buildPhotoIntakePrompt,
  buildStyleJudgePrompt,
  ELEMENTARY_GEMINI_IMAGE_MODEL,
  ELEMENTARY_STYLE_PACK_VERSION,
  PRESCHOOL_STYLE_PACK_VERSION,
  resolveImageModelForStylePack,
  shouldUseCanonicalReferencesForStylePack,
} from "../src/domain/stylePacks.js";
import {
  calculateUsageCostMicros,
  MODEL_RATE_CARD,
  resolveModelRate,
} from "../src/domain/rateCard.js";

describe("stylePacks", () => {
  it("routes elementary Gemini runs to Nano Banana 3 and keeps preschool on default", () => {
    expect(
      resolveImageModelForStylePack(
        ELEMENTARY_STYLE_PACK_VERSION,
        "gemini",
        "gemini-nano-banana-2.1"
      )
    ).toBe(ELEMENTARY_GEMINI_IMAGE_MODEL);

    expect(
      resolveImageModelForStylePack(
        PRESCHOOL_STYLE_PACK_VERSION,
        "gemini",
        "gemini-nano-banana-2.1"
      )
    ).toBe("gemini-nano-banana-2.1");

    expect(
      resolveImageModelForStylePack(
        ELEMENTARY_STYLE_PACK_VERSION,
        "mock",
        "mock-coloring-page-v1"
      )
    ).toBe("mock-coloring-page-v1");
  });

  it("disables canonical generation references for elementary runs only", () => {
    expect(
      shouldUseCanonicalReferencesForStylePack(ELEMENTARY_STYLE_PACK_VERSION)
    ).toBe(false);
    expect(
      shouldUseCanonicalReferencesForStylePack(PRESCHOOL_STYLE_PACK_VERSION)
    ).toBe(true);
  });

  it("uses elementary storybook prompt & zero-solid-black-fill guidance", () => {
    const prompt = buildGenerationPromptForStylePack(
      ELEMENTARY_STYLE_PACK_VERSION,
      0,
      ""
    );
    expect(prompt).toContain("elementary-school");
    expect(prompt).toContain("NEVER fill dark hair");
    expect(prompt).toContain("never invent new people, pets, or characters");
    expect(prompt).toContain("never zoom out from a close-up or rear view");
    expect(prompt).not.toContain("vary the composition slightly");

    const preschoolPrompt = buildGenerationPromptForStylePack(
      PRESCHOOL_STYLE_PACK_VERSION,
      0,
      ""
    );
    expect(preschoolPrompt).toContain(
      "never invent new people, pets, or characters"
    );
    expect(preschoolPrompt).toContain(
      "never zoom out from a close-up or rear view"
    );
    expect(preschoolPrompt).not.toContain("vary the composition slightly");

    const guidance = buildGeminiImageGuidance(ELEMENTARY_STYLE_PACK_VERSION);
    expect(guidance).toContain("elementary storybook");
    expect(guidance).toContain("never zoom out");
    expect(guidance).not.toContain("preschool");
  });

  it("builds style-pack-aware Style QA prompts with source photo fidelity rules", () => {
    const elementaryJudge = buildStyleJudgePrompt(
      ELEMENTARY_STYLE_PACK_VERSION,
      "# Elementary Bible",
      true
    );
    expect(elementaryJudge).toContain(
      "Image 2 (the candidate coloring-book page)"
    );
    expect(elementaryJudge).toContain("Image 1 as the original source photo");
    expect(elementaryJudge).toContain("elementary-school coloring-book page");
    expect(elementaryJudge).toContain("ZERO solid-black fills");
    expect(elementaryJudge).toContain("score facialVocabulary as 1.0");
    expect(elementaryJudge).toContain("sourceFidelity");
    expect(elementaryJudge).toContain("all seven numeric scores");
    expect(elementaryJudge).not.toContain("preschool");

    const preschoolJudge = buildStyleJudgePrompt(
      PRESCHOOL_STYLE_PACK_VERSION,
      "# Preschool Bible",
      true
    );
    expect(preschoolJudge).toContain("preschool coloring-book page");
    expect(preschoolJudge).toContain("Image 1 as the original source photo");
    expect(preschoolJudge).toContain("score facialVocabulary as 1.0");
    expect(preschoolJudge).toContain("sourceFidelity");
  });

  it("applies relaxed dining/travel intake rules only to elementary", () => {
    const elementaryIntake = buildPhotoIntakePrompt(
      ELEMENTARY_STYLE_PACK_VERSION
    );
    expect(elementaryIntake).toContain("elementary-school coloring-book page");
    expect(elementaryIntake).toContain("cocktails");
    expect(elementaryIntake).toContain("landmarks, murals");
    expect(elementaryIntake).not.toContain("preschool");

    const preschoolIntake = buildPhotoIntakePrompt(
      PRESCHOOL_STYLE_PACK_VERSION
    );
    expect(preschoolIntake).toContain("preschool coloring-book page");
    expect(preschoolIntake).not.toContain("cocktails");
    expect(preschoolIntake).not.toContain("landmarks, murals");
  });

  it("rates gemini-nano-banana-3 usage in the rate card", () => {
    expect(
      MODEL_RATE_CARD["gemini-nano-banana-3"]?.imageOutputMicros?.["2K"]
    ).toBe(50_400);
    expect(resolveModelRate("gemini-nano-banana-3")).not.toBeNull();
    const cost = calculateUsageCostMicros({
      model: "gemini-nano-banana-3",
      resolution: "2K",
      imageCount: 1,
      inputTokens: 2_000,
      outputTokens: 200,
      thinkingTokens: 500,
    });
    // 50,400 + 3,000 (input) + 1,500 (output) + 3,750 (thinking) = 58,650
    expect(cost).toBe(58_650);
  });
});
