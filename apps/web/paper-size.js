export const PAPER_SIZES = ["letter", "a4"];

/**
 * Returns the default printable PDF paper size for a UI locale.
 * French defaults to A4 (210 × 297 mm); English defaults to US Letter (8.5 × 11 in).
 *
 * @param {string | null | undefined} locale
 * @returns {"letter" | "a4"}
 */
export function defaultPaperSizeForLocale(locale) {
  if (typeof locale === "string" && locale.toLowerCase().startsWith("fr")) {
    return "a4";
  }
  return "letter";
}

/**
 * Resolves the effective paper size from an optional explicit user override
 * and the current UI locale. When no explicit override is set, switching the
 * UI locale automatically updates the default paper size.
 *
 * @param {"letter" | "a4" | null | undefined} selectedPaperSize
 * @param {string | null | undefined} locale
 * @returns {"letter" | "a4"}
 */
export function resolvePaperSize(selectedPaperSize, locale) {
  return selectedPaperSize ?? defaultPaperSizeForLocale(locale);
}

/**
 * Returns the suggested download filename for the chosen paper size.
 *
 * @param {"letter" | "a4"} paperSize
 * @returns {string}
 */
export function pdfFilenameForPaperSize(paperSize) {
  return paperSize === "a4" ? "pictobook-a4.pdf" : "pictobook.pdf";
}
