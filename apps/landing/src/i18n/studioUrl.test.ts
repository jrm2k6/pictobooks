import { describe, expect, it } from "vitest";
import { appendUtmParams, getGiftUrl, getStudioUrl } from "./index";

describe("appendUtmParams and Studio URL forwarding", () => {
  it("appends only allowlisted utm_* parameters and ignores other query params", () => {
    const result = appendUtmParams(
      "https://studio.pictobook.app",
      "?utm_source=meta&utm_medium=paid&utm_campaign=christmas_2026&utm_content=christmas_gift&fbclid=abc123&foo=bar"
    );
    const parsed = new URL(result);
    expect(parsed.origin).toBe("https://studio.pictobook.app");
    expect(parsed.searchParams.get("utm_source")).toBe("meta");
    expect(parsed.searchParams.get("utm_medium")).toBe("paid");
    expect(parsed.searchParams.get("utm_campaign")).toBe("christmas_2026");
    expect(parsed.searchParams.get("utm_content")).toBe("christmas_gift");
    expect(parsed.searchParams.has("fbclid")).toBe(false);
    expect(parsed.searchParams.has("foo")).toBe(false);
  });

  it("preserves lang=fr on localized Studio and Gift URLs", () => {
    const search =
      "?utm_source=meta&utm_medium=paid&utm_campaign=christmas_2026_fr";
    const studio = new URL(getStudioUrl("fr", { search }));
    expect(studio.searchParams.get("lang")).toBe("fr");
    expect(studio.searchParams.get("utm_source")).toBe("meta");
    expect(studio.searchParams.get("utm_campaign")).toBe("christmas_2026_fr");

    const gift = new URL(getGiftUrl("fr", { search }));
    expect(gift.pathname).toBe("/gift");
    expect(gift.searchParams.get("lang")).toBe("fr");
    expect(gift.searchParams.get("utm_source")).toBe("meta");
  });

  it("omits UTM params when includeUtms is false (canonical SEO links)", () => {
    const search = "?utm_source=meta&utm_campaign=christmas_2026";
    expect(getStudioUrl("en", { includeUtms: false, search })).toBe(
      "https://studio.pictobook.app"
    );
    expect(getStudioUrl("fr", { includeUtms: false, search })).toBe(
      "https://studio.pictobook.app/?lang=fr"
    );
  });

  it("returns original URL unchanged when no UTM params are present", () => {
    expect(appendUtmParams("https://studio.pictobook.app", "")).toBe(
      "https://studio.pictobook.app"
    );
    expect(appendUtmParams("https://studio.pictobook.app", "?fbclid=xyz")).toBe(
      "https://studio.pictobook.app"
    );
  });
});
