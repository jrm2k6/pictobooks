import {
  NEGATIVE_STYLE_PROMPT as PRESCHOOL_NEGATIVE_STYLE_PROMPT,
  POSITIVE_STYLE_PROMPT as PRESCHOOL_POSITIVE_STYLE_PROMPT,
  STYLE_PACK_VERSION as PRESCHOOL_STYLE_PACK_VERSION,
} from "./pictobookPreschoolV01.js";

export const ELEMENTARY_STYLE_PACK_VERSION =
  "pictobook-elementary-v0.1" as const;

export type StylePackVersion =
  | typeof PRESCHOOL_STYLE_PACK_VERSION
  | typeof ELEMENTARY_STYLE_PACK_VERSION;

export const STYLE_PACK_VERSIONS: readonly StylePackVersion[] = [
  PRESCHOOL_STYLE_PACK_VERSION,
  ELEMENTARY_STYLE_PACK_VERSION,
] as const;

export const ELEMENTARY_POSITIVE_STYLE_PROMPT = [
  "Create an engaging elementary-school children's coloring-book page (ages 7 to 11) in a clean modern storybook illustration style.",
  "Use A4 portrait composition with generous print margins.",
  "Use pure black ink outlines on a pure white background.",
  "Use crisp, smooth, continuous, closed outlines with a subtle line-weight hierarchy: medium outlines for main subjects and slightly thinner clean lines for interior details.",
  "Keep medium-rich detail suitable for colored pencils and fine-tip markers: include recognizable clothing folds, simplified decorative fabric or knit patterns, expressive flowing hair sections, pet fur contours and outlined markings, and a welcoming, recognizable background setting.",
  "Preserve strong, warm, friendly likenesses of the people and pets from the photo.",
  "Preserve the source photo's camera framing, crop, viewpoint, and subject scale—do NOT zoom out to invent off-frame bodies, rooms, furniture, or faces that are turned away or cropped out.",
  "CRITICAL COLORABILITY RULES: Leave EVERY interior area pure white so kids can color it in. NEVER fill dark hair, black-and-white pet fur, dark clothing, shadows, or sunglasses lenses with solid black ink—always draw dark hair and dark markings as white open shapes bounded by clean black outlines.",
  "Do NOT draw scratchy beard stubble, cross-hatching, stippling, or gray shading. Omit light facial stubble cleanly or draw fuller facial hair as a simple smooth white outlined shape.",
  "Simplify intricate lace, knits, leaves, and ground textures (gravel, mulch, pebbles, speckled pillows) into deliberate, closed, colorable shapes or clean open surfaces with occasional simple tufts rather than tiny scribbles.",
  "Replace any printed text or logos on clothing or signs with clean geometric shapes or blank areas.",
  "No captions, titles, borders, page numbers, watermarks, or text.",
].join(" ");

export const ELEMENTARY_NEGATIVE_STYLE_PROMPT = [
  "photorealistic",
  "grayscale",
  "gray shading",
  "shadows",
  "gradients",
  "solid black hair fill",
  "filled black regions",
  "solid black silhouettes",
  "dark filled sunglasses",
  "cross-hatching",
  "stippling",
  "beard stubble dashes",
  "tiny scratch marks",
  "sketchy lines",
  "messy lines",
  "microscopic uncolorable dots",
  "gravel texture",
  "mulch texture",
  "speckled noise",
  "clothing logos",
  "clothing text",
  "text",
  "letters",
  "captions",
  "page numbers",
  "border",
  "watermark",
  "uncanny face",
  "distorted hands",
  "distorted eyes",
  "extra fingers",
  "malformed limbs",
].join(", ");

export type StylePackDefinition = {
  version: StylePackVersion;
  defaultGeminiImageModel: string;
  useCanonicalReferencesForGeneration: boolean;
  styleBibleRelativePath: string;
  positivePrompt: string;
  negativePrompt: string;
  briefComplexity: "simple" | "medium";
  briefClosingLine: string;
  outputRequirements: string[];
};

const STYLE_PACKS: Record<StylePackVersion, StylePackDefinition> = {
  [PRESCHOOL_STYLE_PACK_VERSION]: {
    version: PRESCHOOL_STYLE_PACK_VERSION,
    defaultGeminiImageModel: "gemini-nano-banana-2.1",
    useCanonicalReferencesForGeneration: true,
    styleBibleRelativePath: "docs/pictobook-preschool-style-bible.md",
    positivePrompt: PRESCHOOL_POSITIVE_STYLE_PROMPT,
    negativePrompt: PRESCHOOL_NEGATIVE_STYLE_PROMPT,
    briefComplexity: "simple",
    briefClosingLine:
      "Reinterpret the photo cleanly with sparse background and large closed shapes.",
    outputRequirements: [
      "portrait page, approximately A4 proportions",
      "pure white background and solid black outlines",
      "no gray, shading, hatching, gradients, color, text, border, or watermark-like marks",
      "bold, smooth, closed shapes with large areas that children ages 3-6 can color",
      "friendly anatomy, uncluttered composition, generous margins",
      "return only the finished coloring page image",
    ],
  },
  [ELEMENTARY_STYLE_PACK_VERSION]: {
    version: ELEMENTARY_STYLE_PACK_VERSION,
    defaultGeminiImageModel: "gemini-nano-banana-3",
    useCanonicalReferencesForGeneration: false,
    styleBibleRelativePath: "docs/pictobook-elementary-style-bible.md",
    positivePrompt: ELEMENTARY_POSITIVE_STYLE_PROMPT,
    negativePrompt: ELEMENTARY_NEGATIVE_STYLE_PROMPT,
    briefComplexity: "medium",
    briefClosingLine:
      "Translate the photo into crisp modern storybook line art with medium-rich colorable detail, pure-white interiors, and zero solid-black fills.",
    outputRequirements: [
      "portrait page, approximately A4 proportions",
      "pure white background and pure black ink outlines only",
      "no gray, shading, hatching, gradients, color, text, border, watermark-like marks, or solid-black hair/fur/clothing fills",
      "crisp smooth closed shapes with subtle line-weight hierarchy suitable for colored pencils (ages 7-11)",
      "warm likeness, natural anatomy, recognizable setting, generous margins",
      "return only the finished coloring page image",
    ],
  },
};

export const isStylePackVersion = (value: string): value is StylePackVersion =>
  (STYLE_PACK_VERSIONS as readonly string[]).includes(value);

export const getStylePack = (
  version: StylePackVersion = PRESCHOOL_STYLE_PACK_VERSION
): StylePackDefinition => STYLE_PACKS[version];
