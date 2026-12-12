export const COVER_TEMPLATE_IDS = [
  "classic-storybook",
  "crayon-doodle",
  "birthday-party",
  "cozy-winter",
  "christmas",
  "wildflower-meadow",
  "starry-adventure",
] as const;

export type CoverTemplateId = (typeof COVER_TEMPLATE_IDS)[number];

export const COVER_COLOR_MODES = ["bw", "color"] as const;
export type CoverColorMode = (typeof COVER_COLOR_MODES)[number];

export const DEFAULT_COVER_TEMPLATE: CoverTemplateId = "classic-storybook";
export const DEFAULT_COVER_COLOR_MODE: CoverColorMode = "bw";

export type CoverFontPreset =
  | "fraunces"
  | "fredoka"
  | "baloo"
  | "playfair"
  | "berkshire"
  | "quicksand";

export type CoverTemplateDefinition = {
  id: CoverTemplateId;
  name: string;
  tagline: string;
  fontPreset: CoverFontPreset;
  fontLabel: string;
  hollowTitle: boolean;
  notesFrameStyle: "double" | "dashed";
  /**
   * Safe text area as fractions of US Letter page dimensions (top/right/bottom/left).
   * Shared by both the web preview overlay and the PDF generator so text stays centered
   * inside each illustration's open white space.
   */
  safeZone: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  artwork: {
    bw: string;
    color: string;
  };
};

export const COVER_TEMPLATES: readonly CoverTemplateDefinition[] = [
  {
    id: "classic-storybook",
    name: "Classic Storybook",
    tagline: "Timeless heirloom frame",
    fontPreset: "fraunces",
    fontLabel: "Fraunces",
    hollowTitle: false,
    notesFrameStyle: "double",
    safeZone: { top: 0.18, right: 0.18, bottom: 0.22, left: 0.18 },
    artwork: {
      bw: "/covers/classic-storybook-bw.png",
      color: "/covers/classic-storybook-color.jpg",
    },
  },
  {
    id: "crayon-doodle",
    name: "Crayon & Doodle",
    tagline: "Playful art studio",
    fontPreset: "fredoka",
    fontLabel: "Fredoka",
    hollowTitle: true,
    notesFrameStyle: "dashed",
    safeZone: { top: 0.18, right: 0.2, bottom: 0.2, left: 0.2 },
    artwork: {
      bw: "/covers/crayon-doodle-bw.png",
      color: "/covers/crayon-doodle-color.jpg",
    },
  },
  {
    id: "birthday-party",
    name: "Birthday Party",
    tagline: "Balloons, bunting & cake",
    fontPreset: "baloo",
    fontLabel: "Baloo 2",
    hollowTitle: true,
    notesFrameStyle: "double",
    safeZone: { top: 0.19, right: 0.2, bottom: 0.28, left: 0.2 },
    artwork: {
      bw: "/covers/birthday-party-bw.png",
      color: "/covers/birthday-party-color.jpg",
    },
  },
  {
    id: "christmas",
    name: "Christmas",
    tagline: "Tree, gifts & ornaments",
    fontPreset: "fraunces",
    fontLabel: "Fraunces",
    hollowTitle: false,
    notesFrameStyle: "double",
    safeZone: { top: 0.2, right: 0.2, bottom: 0.29, left: 0.2 },
    artwork: {
      bw: "/covers/christmas-bw.png",
      color: "/covers/christmas-color.jpg",
    },
  },
  {
    id: "cozy-winter",
    name: "Cozy Winter",
    tagline: "Snowflakes, mittens & pines",
    fontPreset: "playfair",
    fontLabel: "Playfair Display",
    hollowTitle: false,
    notesFrameStyle: "double",
    safeZone: { top: 0.2, right: 0.21, bottom: 0.26, left: 0.21 },
    artwork: {
      bw: "/covers/cozy-winter-bw.png",
      color: "/covers/cozy-winter-color.jpg",
    },
  },
  {
    id: "wildflower-meadow",
    name: "Wildflower Meadow",
    tagline: "Floral wreath & butterflies",
    fontPreset: "berkshire",
    fontLabel: "Berkshire Swash",
    hollowTitle: false,
    notesFrameStyle: "double",
    safeZone: { top: 0.2, right: 0.22, bottom: 0.2, left: 0.22 },
    artwork: {
      bw: "/covers/wildflower-meadow-bw.png",
      color: "/covers/wildflower-meadow-color.jpg",
    },
  },
  {
    id: "starry-adventure",
    name: "Starry Adventure",
    tagline: "Rocket, moon & planets",
    fontPreset: "quicksand",
    fontLabel: "Quicksand",
    hollowTitle: false,
    notesFrameStyle: "double",
    safeZone: { top: 0.21, right: 0.21, bottom: 0.24, left: 0.21 },
    artwork: {
      bw: "/covers/starry-adventure-bw.png",
      color: "/covers/starry-adventure-color.jpg",
    },
  },
] as const;

const TEMPLATE_BY_ID = new Map<CoverTemplateId, CoverTemplateDefinition>(
  COVER_TEMPLATES.map(template => [template.id, template])
);

export function isCoverTemplateId(value: unknown): value is CoverTemplateId {
  return (
    typeof value === "string" && TEMPLATE_BY_ID.has(value as CoverTemplateId)
  );
}

export function isCoverColorMode(value: unknown): value is CoverColorMode {
  return value === "bw" || value === "color";
}

export function resolveCoverTemplateId(value: unknown): CoverTemplateId {
  return isCoverTemplateId(value) ? value : DEFAULT_COVER_TEMPLATE;
}

export function resolveCoverColorMode(value: unknown): CoverColorMode {
  return isCoverColorMode(value) ? value : DEFAULT_COVER_COLOR_MODE;
}

export function getCoverTemplate(value: unknown): CoverTemplateDefinition {
  return TEMPLATE_BY_ID.get(resolveCoverTemplateId(value))!;
}
