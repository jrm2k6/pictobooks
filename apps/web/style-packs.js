export const PRESCHOOL_STYLE_PACK_VERSION = "pictobook-preschool-v0.1";
export const ELEMENTARY_STYLE_PACK_VERSION = "pictobook-elementary-v0.1";
export const DEFAULT_STYLE_PACK_VERSION = PRESCHOOL_STYLE_PACK_VERSION;

export const STYLE_PACK_OPTIONS = [
  {
    id: "preschool",
    version: PRESCHOOL_STYLE_PACK_VERSION,
    label: "Preschool",
    ageRange: "Ages 3–6",
    description: "Big, simple shapes and bold outlines made for crayons.",
  },
  {
    id: "elementary",
    version: ELEMENTARY_STYLE_PACK_VERSION,
    label: "Elementary",
    ageRange: "Ages 7–11",
    description:
      "Richer storybook detail and scenery made for colored pencils.",
  },
];

/**
 * Returns localized style pack options when `t` is provided, falling back to
 * the default English labels.
 *
 * @param {(key: string) => string} [t]
 */
export function getStylePackOptions(t) {
  if (typeof t !== "function") {
    return STYLE_PACK_OPTIONS;
  }
  return STYLE_PACK_OPTIONS.map(option => ({
    ...option,
    label: t(`stylePacks.${option.id}.label`),
    ageRange: t(`stylePacks.${option.id}.ageRange`),
    description: t(`stylePacks.${option.id}.description`),
  }));
}

const SUPPORTED = new Set(STYLE_PACK_OPTIONS.map(option => option.version));

/**
 * Normalize an incoming style pack version (e.g. from URL search params),
 * falling back to the preschool default when missing or unrecognized.
 */
export function normalizeStylePackVersion(value) {
  if (typeof value === "string" && SUPPORTED.has(value)) {
    return value;
  }
  return DEFAULT_STYLE_PACK_VERSION;
}
