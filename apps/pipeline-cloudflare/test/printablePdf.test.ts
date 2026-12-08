import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { sanitizeWinAnsi } from "../src/api/printablePdf.js";

describe("sanitizeWinAnsi", () => {
  it("preserves ASCII, Latin-1 accents, and WinAnsi smart punctuation", async () => {
    const input = "“Élodie’s” Summer — José & Zoë (2026)!";
    const sanitized = sanitizeWinAnsi(input, false);
    expect(sanitized).toBe(input);

    // Confirm pdf-lib StandardFonts can encode every character without throwing
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRomanBold);
    expect(font.widthOfTextAtSize(sanitized, 18)).toBeGreaterThan(0);
  });

  it("normalizes NFD accents and strips emojis/non-WinAnsi scripts safely", async () => {
    const input = "Cafe\u0301 🎨❤️✨ こんにちは — A\u0304BC";
    const sanitized = sanitizeWinAnsi(input, false);
    expect(sanitized).toBe("Café — ABC");

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    expect(font.widthOfTextAtSize(sanitized, 14)).toBeGreaterThan(0);
  });

  it("preserves newlines only when allowNewlines is true", () => {
    const input = "Line 1\r\nLine 2\n\n\nLine 3";
    expect(sanitizeWinAnsi(input, false)).toBe("Line 1 Line 2 Line 3");
    expect(sanitizeWinAnsi(input, true)).toBe("Line 1\nLine 2\n\nLine 3");
  });

  it("returns empty string for null, undefined, or emoji-only inputs", () => {
    expect(sanitizeWinAnsi(null)).toBe("");
    expect(sanitizeWinAnsi(undefined)).toBe("");
    expect(sanitizeWinAnsi("🎨🚀❤️")).toBe("");
  });
});
