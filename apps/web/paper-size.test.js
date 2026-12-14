import { describe, expect, it } from "vitest";
import {
  defaultPaperSizeForLocale,
  pdfFilenameForPaperSize,
  resolvePaperSize,
} from "./paper-size.js";

describe("paper-size helpers", () => {
  it("defaults to A4 for French locales and US Letter otherwise", () => {
    expect(defaultPaperSizeForLocale("fr")).toBe("a4");
    expect(defaultPaperSizeForLocale("fr-FR")).toBe("a4");
    expect(defaultPaperSizeForLocale("FR")).toBe("a4");
    expect(defaultPaperSizeForLocale("en")).toBe("letter");
    expect(defaultPaperSizeForLocale("en-US")).toBe("letter");
    expect(defaultPaperSizeForLocale(undefined)).toBe("letter");
    expect(defaultPaperSizeForLocale(null)).toBe("letter");
  });

  it("follows locale changes until the user explicitly selects a paper size", () => {
    expect(resolvePaperSize(null, "en")).toBe("letter");
    expect(resolvePaperSize(null, "fr")).toBe("a4");
    expect(resolvePaperSize(undefined, "fr")).toBe("a4");

    // Once explicitly chosen, locale switches do not clobber the user's choice
    expect(resolvePaperSize("letter", "fr")).toBe("letter");
    expect(resolvePaperSize("a4", "en")).toBe("a4");
  });

  it("returns distinct filenames for US Letter and A4 downloads", () => {
    expect(pdfFilenameForPaperSize("letter")).toBe("pictobook.pdf");
    expect(pdfFilenameForPaperSize("a4")).toBe("pictobook-a4.pdf");
  });
});
