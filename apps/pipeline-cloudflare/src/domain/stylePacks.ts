export const PRESCHOOL_STYLE_PACK_VERSION = "pictobook-preschool-v0.1" as const;
export const ELEMENTARY_STYLE_PACK_VERSION =
  "pictobook-elementary-v0.1" as const;

export type SupportedStylePackVersion =
  | typeof PRESCHOOL_STYLE_PACK_VERSION
  | typeof ELEMENTARY_STYLE_PACK_VERSION;

export const ELEMENTARY_GEMINI_IMAGE_MODEL = "gemini-nano-banana-3";

export const isElementaryStylePack = (
  stylePackVersion: string | null | undefined
): boolean => stylePackVersion === ELEMENTARY_STYLE_PACK_VERSION;

/**
 * Resolve the image generation model for a run's style pack.
 * Elementary style packs route to Nano Banana 3 when running on Gemini;
 * preschool and custom/test style packs use the configured default model.
 */
export const resolveImageModelForStylePack = (
  stylePackVersion: string,
  provider: string,
  defaultModel: string
): string => {
  if (provider === "gemini" && isElementaryStylePack(stylePackVersion)) {
    return ELEMENTARY_GEMINI_IMAGE_MODEL;
  }
  return defaultModel;
};

/**
 * Elementary Nano Banana 3 runs generate prompt-only (no canonical reference
 * images needed for generation); preschool runs continue to attach approved
 * canonical references.
 */
export const shouldUseCanonicalReferencesForStylePack = (
  stylePackVersion: string
): boolean => !isElementaryStylePack(stylePackVersion);

export const buildGenerationPromptForStylePack = (
  stylePackVersion: string,
  slot: number,
  corrections: string | null | undefined
): string => {
  const basePrompt = isElementaryStylePack(stylePackVersion)
    ? [
        "Create an engaging elementary-school children's coloring-book page (ages 7 to 11) in a clean modern storybook illustration style based on the source photo.",
        "Preserve strong, warm, friendly likenesses, natural poses, recognizable clothing folds, simplified decorative patterns, pet markings, and welcoming background storytelling. Use pure black ink outlines on a pure white background with a subtle line-weight hierarchy (medium outer silhouettes, slightly thinner clean interior lines).",
        "CRITICAL COLORABILITY RULES: Leave EVERY interior area pure white so kids can color it in. NEVER fill dark hair, black-and-white pet fur, dark clothing, shadows, or sunglasses lenses with solid black ink—always draw them as white open shapes bounded by clean black outlines. Do NOT draw scratchy beard stubble, cross-hatching, stippling, gray shading, gravel/mulch pebble noise, or printed text/logos on clothing or signs.",
        `Generate candidate variation ${slot + 1}; vary the composition slightly while preserving the same subject and style.`,
      ]
    : [
        "Create a printable black-and-white coloring-book line illustration based on the source photo.",
        "Preserve the main subject and recognizable traits. Use confident clean outlines, simple faces, large open coloring areas, and a restrained or empty background. Do not add captions, lettering, gray fills, hatching, frames, decorative textures, or tiny enclosed coloring zones.",
        `Generate candidate variation ${slot + 1}; vary the composition slightly while preserving the same subject and style.`,
      ];

  return [
    ...basePrompt,
    corrections
      ? `CORRECTIONS FROM PRIOR JUDGE AND REVIEW\n${corrections}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
};

export const buildGeminiImageGuidance = (stylePackVersion?: string): string => {
  if (isElementaryStylePack(stylePackVersion)) {
    return "Use the first image as the source photo. Preserve the recognizable subjects, poses, and setting while converting them into a crisp black-and-white elementary storybook coloring-book illustration following the style bible above. Keep every interior coloring area pure white with zero solid-black hair/fur/clothing fills. Output only the illustration, without text, borders, or gray shading.";
  }
  return "Use the first image as the source photo. The remaining images, if any, are approved style references. Preserve the recognizable subject and pose while converting it into a clean black-and-white preschool coloring-book illustration. Output only the illustration, without text, borders, or gray shading.";
};
