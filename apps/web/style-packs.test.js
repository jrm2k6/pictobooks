import { describe, expect, it } from "vitest";
import {
  DEFAULT_STYLE_PACK_VERSION,
  ELEMENTARY_STYLE_PACK_VERSION,
  normalizeStylePackVersion,
  PRESCHOOL_STYLE_PACK_VERSION,
  STYLE_PACK_OPTIONS,
} from "./style-packs.js";

describe("style-packs", () => {
  it("exposes preschool and elementary style options", () => {
    expect(STYLE_PACK_OPTIONS.map(o => o.version)).toEqual([
      PRESCHOOL_STYLE_PACK_VERSION,
      ELEMENTARY_STYLE_PACK_VERSION,
    ]);
  });

  it("normalizes supported versions and falls back to preschool", () => {
    expect(normalizeStylePackVersion(PRESCHOOL_STYLE_PACK_VERSION)).toBe(
      PRESCHOOL_STYLE_PACK_VERSION
    );
    expect(normalizeStylePackVersion(ELEMENTARY_STYLE_PACK_VERSION)).toBe(
      ELEMENTARY_STYLE_PACK_VERSION
    );
    expect(normalizeStylePackVersion(undefined)).toBe(
      DEFAULT_STYLE_PACK_VERSION
    );
    expect(normalizeStylePackVersion("unknown-style")).toBe(
      DEFAULT_STYLE_PACK_VERSION
    );
  });
});
