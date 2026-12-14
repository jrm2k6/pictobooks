import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  TextRenderingMode,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  drawObject,
  setFillingColor,
  setLineWidth,
  setStrokingColor,
  setTextRenderingMode,
  PageSizes,
  LineCapStyle,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";
import {
  getCoverTemplate,
  resolveCoverColorMode,
  type CoverFontPreset,
  type CoverTemplateDefinition,
  type CoverTemplateId,
} from "@pictobook/shared/covers";
import { sha256Hex } from "./auth.js";
import { getCoverArtworkBytes } from "./coverAssets.generated.js";
import {
  getCoverFontBytes,
  type CoverFontKey,
} from "./coverFonts.generated.js";
import {
  mockCandidateSvg,
  mockPageDrawing,
} from "../book-run/mockPageDrawing.js";

const MAX_PAGES = 30;
const MAX_BYTES = 32 * 1024 * 1024;
const MAX_PIXELS = 12_000_000;
const PRINT_MARGIN_PT = 36;
const DEFAULT_BOOK_TITLE = "My Coloring Book";
const COVER_COLOPHON_TEXT = "PICTOBOOK.APP";
const NOTES_COLOPHON_PREFIX = "MADE WITH PICTOBOOK.APP";

export type PaperSize = "letter" | "a4";

export const DEFAULT_PAPER_SIZE: PaperSize = "letter";

export const PAPER_SIZE_DIMENSIONS: Record<PaperSize, [number, number]> = {
  letter: PageSizes.Letter,
  a4: PageSizes.A4,
};

export function normalizePaperSize(value: unknown): PaperSize | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "letter" || normalized === "a4") {
    return normalized;
  }
  return null;
}

const WIN_ANSI_EXTENDED = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

const isWinAnsiCodePoint = (code: number): boolean =>
  (code >= 0x20 && code <= 0x7e) ||
  (code >= 0xa0 && code <= 0xff && code !== 0xad) ||
  WIN_ANSI_EXTENDED.has(code);

/**
 * Normalizes and sanitizes arbitrary Unicode text so pdf-lib's WinAnsi
 * StandardFonts can encode every character without throwing.
 */
export function sanitizeWinAnsi(
  input: string | null | undefined,
  allowNewlines = false
): string {
  if (!input) return "";
  const normalized = input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, " ")
    .replace(/\u200c|\u200d|\ufe0e|\ufe0f/g, "");

  let out = "";
  for (const ch of normalized) {
    if (ch === "\n") {
      out += allowNewlines ? "\n" : " ";
      continue;
    }
    if (ch === "\t") {
      out += " ";
      continue;
    }
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    if (isWinAnsiCodePoint(code)) {
      out += ch;
      continue;
    }
    // Attempt ASCII fallback for Latin-extended characters (e.g. ā, ć, ł -> a, c)
    const stripped = ch
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, "");
    if (stripped) {
      out += stripped;
    }
  }

  if (allowNewlines) {
    return out
      .split("\n")
      .map(line => line.replace(/[ ]{2,}/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  return out.replace(/[ ]{2,}/g, " ").trim();
}

/**
 * Normalizes arbitrary Unicode text for an embedded TrueType font, keeping
 * full Latin/diacritic characters supported by the font and cleanly stripping
 * unsupported glyphs (e.g. emojis) so pdf-lib never throws.
 */
function sanitizeForFont(
  input: string | null | undefined,
  font: PDFFont,
  allowNewlines = false
): string {
  if (!input) return "";
  const normalized = input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, " ")
    .replace(/\u200c|\u200d|\ufe0e|\ufe0f/g, "");

  const supported = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of normalized) {
    if (ch === "\n") {
      out += allowNewlines ? "\n" : " ";
      continue;
    }
    if (ch === "\t") {
      out += " ";
      continue;
    }
    const code = ch.codePointAt(0);
    if (code === undefined) continue;
    if (supported.has(code)) {
      out += ch;
      continue;
    }
    const stripped = ch
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, "");
    if (stripped) {
      out += stripped;
    }
  }

  if (allowNewlines) {
    return out
      .split("\n")
      .map(line => line.replace(/[ ]{2,}/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  return out.replace(/[ ]{2,}/g, " ").trim();
}

type PageRow = {
  run_id: string;
  run_kind: string;
  parent_run_id: string | null;
  run_created_at: string;
  run_order: number;
  photo_ordinal: number | null;
  book_title: string | null;
  book_child_name: string | null;
  book_cover_page_id: string | null;
  book_cover_template: string | null;
  book_cover_color_mode: string | null;
  book_dedication_note: string | null;
  book_dedication_from: string | null;
  page_id: string | null;
  included: number | null;
  source_page_id: string | null;
  source_run_id: string | null;
  upload_expired: number;
  state: string | null;
  approval_source: string | null;
  candidate_id: string | null;
  object_key: string | null;
  byte_size: number | null;
  mime_type: string | null;
  sha256: string | null;
};

type BookCoverMetadata = {
  title: string | null;
  childName: string | null;
  coverPageId: string | null;
  coverTemplate: string | null;
  coverColorMode: string | null;
  dedicationNote: string | null;
  dedicationFrom: string | null;
};

type TemplateFonts = {
  title: PDFFont;
  subtitle: PDFFont;
  dedication: PDFFont;
  accent: PDFFont;
  uiRegular: PDFFont;
  uiSemiBold: PDFFont;
};

const FONT_PRESET_KEYS: Record<
  CoverFontPreset,
  {
    title: CoverFontKey;
    subtitle: CoverFontKey;
    dedication: CoverFontKey;
    accent: CoverFontKey;
  }
> = {
  fraunces: {
    title: "frauncesBold",
    subtitle: "frauncesItalic",
    dedication: "frauncesItalic",
    accent: "frauncesBold",
  },
  fredoka: {
    title: "fredokaBold",
    subtitle: "fredokaMedium",
    dedication: "nunitoItalic",
    accent: "fredokaBold",
  },
  baloo: {
    title: "balooExtraBold",
    subtitle: "nunitoBold",
    dedication: "nunitoItalic",
    accent: "balooExtraBold",
  },
  playfair: {
    title: "playfairBold",
    subtitle: "playfairItalic",
    dedication: "playfairItalic",
    accent: "playfairBold",
  },
  berkshire: {
    title: "berkshireRegular",
    subtitle: "loraItalic",
    dedication: "loraItalic",
    accent: "berkshireRegular",
  },
  quicksand: {
    title: "quicksandBold",
    subtitle: "quicksandMedium",
    dedication: "quicksandMedium",
    accent: "quicksandBold",
  },
};

async function embedTemplateFonts(
  pdf: PDFDocument,
  preset: CoverFontPreset
): Promise<TemplateFonts> {
  const keys = FONT_PRESET_KEYS[preset];
  const embedded = new Map<CoverFontKey, PDFFont>();
  const needed = new Set<CoverFontKey>([
    keys.title,
    keys.subtitle,
    keys.dedication,
    keys.accent,
    "jakartaRegular",
    "jakartaSemiBold",
  ]);
  for (const key of Array.from(needed)) {
    const font = await pdf.embedFont(getCoverFontBytes(key), { subset: false });
    embedded.set(key, font);
  }
  return {
    title: embedded.get(keys.title)!,
    subtitle: embedded.get(keys.subtitle)!,
    dedication: embedded.get(keys.dedication)!,
    accent: embedded.get(keys.accent)!,
    uiRegular: embedded.get("jakartaRegular")!,
    uiSemiBold: embedded.get("jakartaSemiBold")!,
  };
}

type EmbeddedPng = {
  ref: PDFRef;
  width: number;
  height: number;
};

type LoadedArtifact =
  | {
      kind: "png";
      originalPageId: string;
      pageId: string;
      png: EmbeddedPng;
    }
  | {
      kind: "mock";
      originalPageId: string;
      pageId: string;
    };

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export class PrintablePdfError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(code);
  }
}

export async function createPrintablePdf(
  database: D1Database,
  bucket: R2Bucket,
  userId: string,
  bookId: string,
  runId: string,
  now: string,
  allowMockSvg: boolean,
  paperSize: PaperSize = DEFAULT_PAPER_SIZE
): Promise<Uint8Array> {
  // Resolve membership, ordering, current slot lineage, book cover/note
  // metadata, and candidate artifacts from one read snapshot.
  const { results } = await database
    .prepare(
      `WITH owned_primary AS (
         SELECT r.run_id, r.book_id,
                b.title AS book_title,
                b.child_name AS book_child_name,
                b.cover_page_id AS book_cover_page_id,
                b.cover_template AS book_cover_template,
                b.cover_color_mode AS book_cover_color_mode,
                b.dedication_note AS book_dedication_note,
                b.dedication_from AS book_dedication_from
         FROM book_runs r
         JOIN books b ON b.book_id = r.book_id
         WHERE b.owner_id = ?1 AND r.book_id = ?2 AND r.run_id = ?3
         AND r.run_kind = 'primary'
         AND NOT EXISTS (
           SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
         )
       ), eligible_runs AS (
         SELECT r.run_id, r.run_kind, r.parent_run_id, r.created_at, r.rowid AS run_order,
                l.source_page_id, l.source_run_id,
                EXISTS (
                  SELECT 1 FROM upload_intents ui JOIN photos up ON up.photo_id = ui.photo_id
                  WHERE ui.run_id = r.run_id AND up.source_artifact_id IS NULL AND ui.expires_at <= ?4
                ) AS upload_expired
         FROM book_runs r
         LEFT JOIN book_run_regenerations l ON l.new_run_id = r.run_id
         WHERE r.book_id = (SELECT book_id FROM owned_primary)
         AND (
           r.run_id = ?3
           OR (r.run_kind = 'page_addition' AND r.parent_run_id = ?3)
           OR l.new_run_id IS NOT NULL
         )
       )
       SELECT r.run_id, r.run_kind, r.parent_run_id,
         r.created_at AS run_created_at, r.run_order, ph.ordinal AS photo_ordinal,
         op.book_title, op.book_child_name, op.book_cover_page_id,
         op.book_cover_template, op.book_cover_color_mode,
         op.book_dedication_note, op.book_dedication_from,
         p.page_id, p.included, r.source_page_id, r.source_run_id, r.upload_expired,
         p.state, p.approval_source, c.candidate_id,
         a.object_key, a.byte_size, a.mime_type, a.sha256
       FROM eligible_runs r
       CROSS JOIN owned_primary op
       LEFT JOIN pages p ON p.run_id = r.run_id
       LEFT JOIN photos ph ON ph.photo_id = p.photo_id AND ph.run_id = r.run_id
       LEFT JOIN candidates c ON c.candidate_id = p.approved_candidate_id AND c.page_id = p.page_id
       LEFT JOIN artifacts a ON a.artifact_id = c.clean_artifact_id
         AND a.run_id = r.run_id AND a.page_id = p.page_id
         AND a.artifact_kind = 'candidate_clean' AND a.deleted_at IS NULL
       WHERE r.run_id = ?3 OR NOT r.upload_expired
       ORDER BY r.created_at DESC, r.run_order ASC, ph.ordinal ASC`
    )
    .bind(userId, bookId, runId, now)
    .all<PageRow>();

  const rootRows = results.filter(row => row.run_id === runId);
  if (!rootRows.length) throw new PrintablePdfError(404, "run_not_found");
  const additionRows = results
    .filter(
      row =>
        row.run_kind === "page_addition" &&
        row.parent_run_id === runId &&
        !row.upload_expired &&
        row.page_id !== null
    )
    .sort(
      (left, right) =>
        left.run_created_at.localeCompare(right.run_created_at) ||
        left.run_order - right.run_order ||
        (left.photo_ordinal ?? 0) - (right.photo_ordinal ?? 0)
    );
  const primary = [...rootRows, ...additionRows].filter(
    row => row.included === 1
  );
  if (
    !primary.length ||
    primary.length > MAX_PAGES ||
    primary.some(row => !row.page_id || row.upload_expired)
  ) {
    throw new PrintablePdfError(409, "printable_pdf_not_ready");
  }

  const bookMeta: BookCoverMetadata = {
    title: rootRows[0]!.book_title,
    childName: rootRows[0]!.book_child_name,
    coverPageId: rootRows[0]!.book_cover_page_id,
    coverTemplate: rootRows[0]!.book_cover_template,
    coverColorMode: rootRows[0]!.book_cover_color_mode,
    dedicationNote: rootRows[0]!.book_dedication_note,
    dedicationFrom: rootRows[0]!.book_dedication_from,
  };

  const latestByTarget = new Map<string, PageRow>();
  for (const row of results) {
    if (
      row.page_id &&
      row.source_page_id &&
      !latestByTarget.has(row.source_page_id)
    ) {
      latestByTarget.set(row.source_page_id, row);
    }
  }
  const resolvedSlots = primary.map(original => {
    const visited = new Set<string>();
    let current = original;
    while (current.page_id) {
      const next = latestByTarget.get(current.page_id);
      if (!next) break;
      if (
        next.source_run_id !== current.run_id ||
        visited.has(current.page_id)
      ) {
        throw new PrintablePdfError(409, "printable_pdf_not_ready");
      }
      visited.add(current.page_id);
      current = next;
    }
    return {
      originalPageId: original.page_id!,
      current,
    };
  });

  let totalBytes = 0;
  const artifacts = resolvedSlots.map(({ originalPageId, current: page }) => {
    if (
      page.state !== "approved" ||
      page.approval_source !== "human" ||
      !page.page_id ||
      !page.object_key ||
      !page.sha256 ||
      !page.candidate_id ||
      !page.byte_size ||
      (page.mime_type !== "image/png" &&
        !(allowMockSvg && page.mime_type === "image/svg+xml"))
    ) {
      throw new PrintablePdfError(409, "printable_pdf_not_ready");
    }
    totalBytes += page.byte_size;
    return {
      originalPageId,
      pageId: page.page_id,
      key: page.object_key,
      size: page.byte_size,
      checksum: page.sha256,
      mimeType: page.mime_type,
      candidateId: page.candidate_id,
    };
  });
  if (totalBytes > MAX_BYTES) {
    throw new PrintablePdfError(409, "printable_pdf_too_large");
  }

  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(fontkit);
  const loadedArtifacts: LoadedArtifact[] = [];

  for (const artifact of artifacts) {
    const object = await bucket.get(artifact.key);
    if (!object || object.size !== artifact.size) {
      await object?.body.cancel();
      throw new PrintablePdfError(409, "printable_pdf_not_ready");
    }
    const bytes = new Uint8Array(await object.arrayBuffer());
    if ((await sha256Hex(bytes)) !== artifact.checksum) {
      throw new PrintablePdfError(409, "printable_pdf_not_ready");
    }

    if (artifact.mimeType === "image/png") {
      loadedArtifacts.push({
        kind: "png",
        originalPageId: artifact.originalPageId,
        pageId: artifact.pageId,
        png: embedPng(pdf, bytes),
      });
    } else {
      const semanticAttempt = Number(artifact.candidateId.split("-").at(-2));
      if (
        new TextDecoder().decode(bytes) !==
        mockCandidateSvg(artifact.candidateId, semanticAttempt)
      ) {
        throw new PrintablePdfError(409, "printable_pdf_not_ready");
      }
      loadedArtifacts.push({
        kind: "mock",
        originalPageId: artifact.originalPageId,
        pageId: artifact.pageId,
      });
    }
  }

  const template = getCoverTemplate(bookMeta.coverTemplate);
  const colorMode = resolveCoverColorMode(bookMeta.coverColorMode);
  const fonts = await embedTemplateFonts(pdf, template.fontPreset);
  const artworkAsset = getCoverArtworkBytes(template.id, colorMode);
  const coverArtwork:
    | { kind: "png"; png: EmbeddedPng }
    | { kind: "jpg"; jpg: PDFImage } =
    artworkAsset.mimeType === "image/png"
      ? { kind: "png", png: embedPng(pdf, artworkAsset.bytes) }
      : { kind: "jpg", jpg: await pdf.embedJpg(artworkAsset.bytes) };

  const pageDimensions = PAPER_SIZE_DIMENSIONS[paperSize];

  // Page 1: Template Front Cover
  const coverPage = pdf.addPage(pageDimensions);
  drawCoverPage(coverPage, bookMeta, template, coverArtwork, fonts);

  // Interior pages: all included approved pages in order
  for (const loaded of loadedArtifacts) {
    const page = pdf.addPage(pageDimensions);
    const interiorBox: Rect = {
      x: PRINT_MARGIN_PT,
      y: PRINT_MARGIN_PT,
      width: page.getWidth() - 2 * PRINT_MARGIN_PT,
      height: page.getHeight() - 2 * PRINT_MARGIN_PT,
    };
    drawArtifactInBox(page, loaded, interiorBox);
  }

  // Last Page: Matching Back Dedication & Bookplate Page
  const backPage = pdf.addPage(pageDimensions);
  const colophonYear = /^\d{4}/.test(now) ? now.slice(0, 4) : "2026";
  drawBackPage(backPage, bookMeta, template, fonts, colophonYear);

  return pdf.save();
}

function drawBookBorder(
  page: PDFPage,
  frameStyle: "double" | "dashed",
  outerWidth = 2.0
) {
  const w = page.getWidth();
  const h = page.getHeight();
  const m = PRINT_MARGIN_PT;
  if (frameStyle === "dashed") {
    page.drawRectangle({
      x: m,
      y: m,
      width: w - 2 * m,
      height: h - 2 * m,
      borderColor: rgb(0.14, 0.14, 0.14),
      borderWidth: 2.2,
      borderDashArray: [8, 6],
    });
    return;
  }
  page.drawRectangle({
    x: m,
    y: m,
    width: w - 2 * m,
    height: h - 2 * m,
    borderColor: rgb(0.12, 0.12, 0.12),
    borderWidth: outerWidth,
  });
  const inset = 8;
  page.drawRectangle({
    x: m + inset,
    y: m + inset,
    width: w - 2 * (m + inset),
    height: h - 2 * (m + inset),
    borderColor: rgb(0.32, 0.32, 0.32),
    borderWidth: 0.75,
  });
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  color = rgb(0.1, 0.1, 0.1)
) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, {
    x: (page.getWidth() - width) / 2,
    y,
    size,
    font,
    color,
  });
}

function drawCenteredHollowText(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  strokeWidth = 1.5
) {
  const width = font.widthOfTextAtSize(text, size);
  page.pushOperators(
    pushGraphicsState(),
    setLineWidth(strokeWidth),
    setStrokingColor(rgb(0.08, 0.08, 0.08)),
    setFillingColor(rgb(1, 1, 1)),
    setTextRenderingMode(TextRenderingMode.FillAndOutline)
  );
  page.drawText(text, {
    x: (page.getWidth() - width) / 2,
    y,
    size,
    font,
    color: rgb(1, 1, 1),
  });
  page.pushOperators(popGraphicsState());
}

function drawTrackedCenteredText(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  letterSpacing: number,
  color = rgb(0.38, 0.38, 0.38)
) {
  const chars = Array.from(text);
  if (!chars.length) return;
  const totalWidth =
    chars.reduce((sum, ch) => sum + font.widthOfTextAtSize(ch, size), 0) +
    letterSpacing * Math.max(0, chars.length - 1);
  let cursorX = (page.getWidth() - totalWidth) / 2;
  for (const ch of chars) {
    page.drawText(ch, { x: cursorX, y, size, font, color });
    cursorX += font.widthOfTextAtSize(ch, size) + letterSpacing;
  }
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split("\n");

  for (const paragraph of paragraphs) {
    if (lines.length >= maxLines) break;
    if (paragraph.trim() === "") {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      continue;
    }
    const words = paragraph.split(" ");
    let current = "";
    for (const word of words) {
      if (lines.length >= maxLines) break;
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          if (lines.length >= maxLines) {
            current = "";
            break;
          }
        }
        // If a single word exceeds maxWidth, split it safely across lines.
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              if (lines.length >= maxLines) {
                chunk = "";
                break;
              }
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
  }
  return lines;
}

function drawCoverPage(
  page: PDFPage,
  book: BookCoverMetadata,
  template: CoverTemplateDefinition,
  artwork: { kind: "png"; png: EmbeddedPng } | { kind: "jpg"; jpg: PDFImage },
  fonts: TemplateFonts
) {
  const pageWidth = page.getWidth();
  const pageHeight = page.getHeight();
  const fullBox: Rect = { x: 0, y: 0, width: pageWidth, height: pageHeight };

  let artworkRect: Rect;
  if (artwork.kind === "png") {
    artworkRect = fitInBox(fullBox, artwork.png.width, artwork.png.height);
    drawEmbeddedPng(page, artwork.png, fullBox);
  } else {
    const fit = fitInBox(fullBox, artwork.jpg.width, artwork.jpg.height);
    artworkRect = fit;
    page.drawImage(artwork.jpg, {
      x: fit.x,
      y: fit.y,
      width: fit.width,
      height: fit.height,
    });
  }

  const safeLeft = template.safeZone.left * artworkRect.width;
  const safeRight = template.safeZone.right * artworkRect.width;
  const safeTop = template.safeZone.top * artworkRect.height;
  const safeBottom = template.safeZone.bottom * artworkRect.height;
  const maxTextWidth = artworkRect.width - safeLeft - safeRight;

  const titleText =
    sanitizeForFont(book.title, fonts.title, false) || DEFAULT_BOOK_TITLE;
  const childName = sanitizeForFont(book.childName, fonts.subtitle, false);
  const subtitleText = childName
    ? `A coloring book for ${childName}`
    : "A personalized coloring book";

  // 3-tier dynamic title sizing to fit short and long titles cleanly
  let titleSize = 40;
  let titleLines = wrapText(titleText, fonts.title, titleSize, maxTextWidth, 3);
  if (titleLines.length > 2 || titleText.length > 24) {
    titleSize = 33;
    titleLines = wrapText(titleText, fonts.title, titleSize, maxTextWidth, 3);
  }
  if (titleLines.length > 2 || titleText.length > 44) {
    titleSize = 26;
    titleLines = wrapText(titleText, fonts.title, titleSize, maxTextWidth, 3);
  }
  const titleLineHeight = titleSize * 1.18;

  const subtitleSize = 18;
  const subtitleLineHeight = 23;
  const subtitleLines = wrapText(
    subtitleText,
    fonts.subtitle,
    subtitleSize,
    maxTextWidth * 0.94,
    2
  );

  const ruleGapTop = 16;
  const ruleGapBottom = 22;
  const totalBlockHeight =
    titleLines.length * titleLineHeight +
    ruleGapTop +
    ruleGapBottom +
    subtitleLines.length * subtitleLineHeight;

  const safeCenterY =
    artworkRect.y +
    safeBottom +
    (artworkRect.height - safeTop - safeBottom) / 2;
  let cursorY = safeCenterY + totalBlockHeight / 2 - titleSize * 0.82;

  for (const line of titleLines) {
    if (template.hollowTitle) {
      drawCenteredHollowText(
        page,
        line,
        cursorY,
        fonts.title,
        titleSize,
        titleSize >= 34 ? 1.55 : 1.25
      );
    } else {
      drawCenteredText(
        page,
        line,
        cursorY,
        fonts.title,
        titleSize,
        rgb(0.09, 0.09, 0.09)
      );
    }
    cursorY -= titleLineHeight;
  }

  // Subtle centered divider rule between title and subtitle
  const ruleY = cursorY + titleLineHeight - titleSize * 0.25 - ruleGapTop;
  const ruleHalf = 46;
  page.drawLine({
    start: { x: pageWidth / 2 - ruleHalf, y: ruleY },
    end: { x: pageWidth / 2 + ruleHalf, y: ruleY },
    thickness: 1.0,
    color: rgb(0.28, 0.28, 0.28),
  });

  cursorY = ruleY - ruleGapBottom;
  for (const line of subtitleLines) {
    drawCenteredText(
      page,
      line,
      cursorY,
      fonts.subtitle,
      subtitleSize,
      rgb(0.22, 0.22, 0.22)
    );
    cursorY -= subtitleLineHeight;
  }

  // Quiet front-cover colophon anchored to the fitted artwork frame
  drawTrackedCenteredText(
    page,
    COVER_COLOPHON_TEXT,
    artworkRect.y + 20,
    fonts.uiSemiBold,
    8.5,
    1.5,
    rgb(0.42, 0.42, 0.42)
  );
}

function drawNotesHeaderOrnament(
  page: PDFPage,
  templateId: CoverTemplateId,
  centerX: number,
  topY: number
) {
  const ink = rgb(0.16, 0.16, 0.16);
  const w = 150;
  const x = centerX - w / 2;

  switch (templateId) {
    case "crayon-doodle":
      page.drawSvgPath(
        "M 10 18 C 25 6 40 24 55 12 C 70 0 85 20 100 12 C 115 4 130 22 140 12",
        {
          x,
          y: topY,
          borderColor: ink,
          borderWidth: 1.7,
          borderLineCap: LineCapStyle.Round,
        }
      );
      break;
    case "birthday-party":
      page.drawSvgPath(
        "M 5 4 Q 75 20 145 4 M 20 9 L 34 12 L 26 24 Z M 52 13 L 66 15 L 58 27 Z M 84 15 L 98 13 L 92 27 Z M 116 12 L 130 9 L 124 24 Z",
        {
          x,
          y: topY,
          borderColor: ink,
          borderWidth: 1.3,
          borderLineCap: LineCapStyle.Round,
        }
      );
      break;
    case "christmas":
      page.drawSvgPath(
        "M 12 16 Q 42 8 62 16 M 88 16 Q 108 8 138 16 M 75 4 L 78 12 L 86 12 L 80 17 L 82 25 L 75 20 L 68 25 L 70 17 L 64 12 L 72 12 Z",
        {
          x,
          y: topY,
          borderColor: ink,
          borderWidth: 1.35,
          borderLineCap: LineCapStyle.Round,
        }
      );
      break;
    case "cozy-winter":
      page.drawSvgPath(
        "M 12 15 H 58 M 92 15 H 138 M 75 4 V 26 M 64 15 H 86 M 67 7 L 83 23 M 83 7 L 67 23",
        {
          x,
          y: topY,
          borderColor: ink,
          borderWidth: 1.35,
          borderLineCap: LineCapStyle.Round,
        }
      );
      break;
    case "wildflower-meadow":
      page.drawSvgPath(
        "M 12 16 C 34 10 50 20 66 15 M 84 15 C 100 20 116 10 138 16",
        {
          x,
          y: topY,
          borderColor: ink,
          borderWidth: 1.3,
          borderLineCap: LineCapStyle.Round,
        }
      );
      page.drawCircle({
        x: centerX,
        y: topY - 15,
        size: 3.5,
        borderColor: ink,
        borderWidth: 1.2,
      });
      for (const [dx, dy] of [
        [0, 6],
        [0, -6],
        [6, 0],
        [-6, 0],
      ]) {
        page.drawCircle({
          x: centerX + dx,
          y: topY - 15 + dy,
          size: 2.3,
          borderColor: ink,
          borderWidth: 1.1,
        });
      }
      break;
    case "starry-adventure":
      page.drawSvgPath("M 12 17 L 42 10 L 60 19 M 90 19 L 108 10 L 138 17", {
        x,
        y: topY,
        borderColor: ink,
        borderWidth: 1.2,
        borderDashArray: [3, 3],
        borderLineCap: LineCapStyle.Round,
      });
      page.drawSvgPath("M 79 6 A 9 9 0 1 0 79 24 A 6.8 6.8 0 1 1 79 6 Z", {
        x,
        y: topY,
        borderColor: ink,
        borderWidth: 1.35,
      });
      break;
    case "classic-storybook":
    default:
      page.drawSvgPath("M 10 16 Q 42 5 64 16 M 86 16 Q 108 5 140 16", {
        x,
        y: topY,
        borderColor: ink,
        borderWidth: 1.3,
        borderLineCap: LineCapStyle.Round,
      });
      page.drawCircle({
        x: centerX,
        y: topY - 16,
        size: 3.5,
        borderColor: ink,
        borderWidth: 1.2,
      });
      break;
  }
}

function drawBookplateCrest(
  page: PDFPage,
  templateId: CoverTemplateId,
  centerX: number,
  centerY: number
) {
  const ink = rgb(0.14, 0.14, 0.14);
  const scale = 1.05;
  const x = centerX - 50 * scale;
  const y = centerY + 50 * scale;

  const pathsByTemplate: Record<CoverTemplateId, string> = {
    "classic-storybook":
      "M 18 68 C 28 62 42 62 50 70 C 58 62 72 62 82 68 L 82 36 C 72 30 58 30 50 38 C 42 30 28 30 18 36 Z M 50 38 L 50 70 M 50 14 L 53 22 L 62 22 L 55 27 L 57 35 L 50 30 L 43 35 L 45 27 L 38 22 L 47 22 Z",
    "crayon-doodle":
      "M 24 72 L 62 34 L 74 46 L 36 84 L 20 88 Z M 54 42 L 66 54 M 32 64 L 44 76 M 74 20 L 77 27 L 84 27 L 78 31 L 80 38 L 74 34 L 68 38 L 70 31 L 64 27 L 71 27 Z",
    "birthday-party":
      "M 24 48 H 76 V 80 H 24 Z M 24 58 Q 37 66 50 58 Q 63 66 76 58 M 38 48 V 34 M 50 48 V 32 M 62 48 V 34",
    christmas:
      "M 50 18 L 32 44 H 41 L 26 64 H 37 L 22 82 H 78 L 63 64 H 74 L 59 44 H 68 Z M 45 82 V 90 H 55 V 82",
    "cozy-winter":
      "M 50 16 V 84 M 16 50 H 84 M 26 26 L 74 74 M 74 26 L 26 74 M 43 24 L 50 30 L 57 24 M 43 76 L 50 70 L 57 76 M 24 43 L 30 50 L 24 57 M 76 43 L 70 50 L 76 57",
    "wildflower-meadow":
      "M 50 40 A 10 10 0 1 0 50 60 A 10 10 0 1 0 50 40 Z M 50 18 C 56 24 56 34 50 40 C 44 34 44 24 50 18 Z M 50 60 C 56 66 56 76 50 82 C 44 76 44 66 50 60 Z M 18 50 C 24 44 34 44 40 50 C 34 56 24 56 18 50 Z M 60 50 C 66 44 76 44 82 50 C 76 56 66 56 60 50 Z",
    "starry-adventure":
      "M 50 32 A 18 18 0 1 0 50 68 A 18 18 0 1 0 50 32 Z M 18 62 C 14 54 32 42 56 38 C 80 34 88 40 82 48 C 76 56 54 64 34 66 C 24 67 20 65 18 62 Z",
  };

  page.drawSvgPath(pathsByTemplate[templateId], {
    x,
    y,
    scale,
    borderColor: ink,
    borderWidth: 2.0,
    borderLineCap: LineCapStyle.Round,
  });
}

function drawBackPage(
  page: PDFPage,
  book: BookCoverMetadata,
  template: CoverTemplateDefinition,
  fonts: TemplateFonts,
  colophonYear: string
) {
  drawBookBorder(page, template.notesFrameStyle, 2.0);

  const pageWidth = page.getWidth();
  const pageHeight = page.getHeight();
  const centerX = pageWidth / 2;
  const maxNoteWidth = pageWidth - 2 * (PRINT_MARGIN_PT + 64);
  const middleOffset = (pageHeight - PageSizes.Letter[1]) / 2;

  // 1. Ex-Libris Bookplate Header (anchored to top margin)
  drawNotesHeaderOrnament(page, template.id, centerX, pageHeight - 74);

  drawTrackedCenteredText(
    page,
    "THIS COLORING BOOK BELONGS TO",
    pageHeight - 120,
    fonts.uiSemiBold,
    9.5,
    1.6,
    rgb(0.35, 0.35, 0.35)
  );

  const childName = sanitizeForFont(book.childName, fonts.accent, false);
  if (childName) {
    let nameSize = 28;
    if (fonts.accent.widthOfTextAtSize(childName, nameSize) > maxNoteWidth) {
      nameSize = 22;
    }
    drawCenteredText(
      page,
      childName,
      pageHeight - 160,
      fonts.accent,
      nameSize,
      rgb(0.1, 0.1, 0.1)
    );
  } else {
    page.drawLine({
      start: { x: centerX - 125, y: pageHeight - 158 },
      end: { x: centerX + 125, y: pageHeight - 158 },
      thickness: 1.1,
      color: rgb(0.22, 0.22, 0.22),
    });
  }

  // 2. Dedication Card (or Intentional Colorable Bookplate Empty State)
  const noteText = sanitizeForFont(book.dedicationNote, fonts.dedication, true);
  const fromText = sanitizeForFont(book.dedicationFrom, fonts.accent, false);
  const dividerHalf = 68;

  if (noteText) {
    const noteSize = 15.5;
    const lineHeight = 24;
    const noteLines = wrapText(
      noteText,
      fonts.dedication,
      noteSize,
      maxNoteWidth,
      10
    );
    const blockHeight = noteLines.length * lineHeight + (fromText ? 34 : 0);
    const centerBandY = 435 + middleOffset;
    let cursorY = centerBandY + blockHeight / 2 - noteSize;

    // Top rule
    page.drawLine({
      start: { x: centerX - dividerHalf, y: cursorY + 30 },
      end: { x: centerX + dividerHalf, y: cursorY + 30 },
      thickness: 0.8,
      color: rgb(0.45, 0.45, 0.45),
    });

    for (const line of noteLines) {
      if (line) {
        drawCenteredText(
          page,
          line,
          cursorY,
          fonts.dedication,
          noteSize,
          rgb(0.14, 0.14, 0.14)
        );
      }
      cursorY -= lineHeight;
    }

    if (fromText) {
      const fromLine = `\u2014 ${fromText}`;
      const wrappedFrom = wrapText(fromLine, fonts.accent, 14, maxNoteWidth, 2);
      cursorY -= 8;
      for (const line of wrappedFrom) {
        drawCenteredText(
          page,
          line,
          cursorY,
          fonts.accent,
          14,
          rgb(0.12, 0.12, 0.12)
        );
        cursorY -= 20;
      }
    }

    // Bottom rule
    page.drawLine({
      start: { x: centerX - dividerHalf, y: cursorY - 6 },
      end: { x: centerX + dividerHalf, y: cursorY - 6 },
      thickness: 0.8,
      color: rgb(0.45, 0.45, 0.45),
    });
  } else {
    // Purposeful Colorable Bookplate empty state
    page.drawLine({
      start: { x: centerX - dividerHalf, y: 520 + middleOffset },
      end: { x: centerX + dividerHalf, y: 520 + middleOffset },
      thickness: 0.8,
      color: rgb(0.45, 0.45, 0.45),
    });

    drawBookplateCrest(page, template.id, centerX, 444 + middleOffset);

    const fallbackLine = fromText
      ? `With love from ${fromText}`
      : "A Keepsake Coloring Book";
    drawCenteredText(
      page,
      fallbackLine,
      368 + middleOffset,
      fonts.accent,
      15,
      rgb(0.18, 0.18, 0.18)
    );

    page.drawLine({
      start: { x: centerX - dividerHalf, y: 344 + middleOffset },
      end: { x: centerX + dividerHalf, y: 344 + middleOffset },
      thickness: 0.8,
      color: rgb(0.45, 0.45, 0.45),
    });
  }

  // 3. Keepsake "Time Capsule" Strip
  const capsuleLeft = PRINT_MARGIN_PT + 54;
  const capsuleRight = pageWidth - (PRINT_MARGIN_PT + 54);
  const capsuleWidth = capsuleRight - capsuleLeft;

  // Subtle separator above time capsule
  page.drawLine({
    start: { x: capsuleLeft, y: 248 },
    end: { x: capsuleRight, y: 248 },
    thickness: 0.6,
    color: rgb(0.75, 0.75, 0.75),
  });

  // Row 1: Colored by ____________________________
  const row1Y = 214;
  const labelSize = 11.5;
  const coloredLabel = "Colored by ";
  const coloredWidth = fonts.uiRegular.widthOfTextAtSize(
    coloredLabel,
    labelSize
  );
  page.drawText(coloredLabel, {
    x: capsuleLeft,
    y: row1Y,
    size: labelSize,
    font: fonts.uiRegular,
    color: rgb(0.18, 0.18, 0.18),
  });
  page.drawLine({
    start: { x: capsuleLeft + coloredWidth + 4, y: row1Y - 2 },
    end: { x: capsuleRight, y: row1Y - 2 },
    thickness: 0.95,
    color: rgb(0.24, 0.24, 0.24),
  });

  // Row 2: Age _________    Date _______________________
  const row2Y = 180;
  const ageLabel = "Age ";
  const ageLabelW = fonts.uiRegular.widthOfTextAtSize(ageLabel, labelSize);
  const ageEndX = capsuleLeft + capsuleWidth * 0.32;
  page.drawText(ageLabel, {
    x: capsuleLeft,
    y: row2Y,
    size: labelSize,
    font: fonts.uiRegular,
    color: rgb(0.18, 0.18, 0.18),
  });
  page.drawLine({
    start: { x: capsuleLeft + ageLabelW + 4, y: row2Y - 2 },
    end: { x: ageEndX, y: row2Y - 2 },
    thickness: 0.95,
    color: rgb(0.24, 0.24, 0.24),
  });

  const dateStartX = ageEndX + 24;
  const dateLabel = "Date ";
  const dateLabelW = fonts.uiRegular.widthOfTextAtSize(dateLabel, labelSize);
  page.drawText(dateLabel, {
    x: dateStartX,
    y: row2Y,
    size: labelSize,
    font: fonts.uiRegular,
    color: rgb(0.18, 0.18, 0.18),
  });
  page.drawLine({
    start: { x: dateStartX + dateLabelW + 4, y: row2Y - 2 },
    end: { x: capsuleRight, y: row2Y - 2 },
    thickness: 0.95,
    color: rgb(0.24, 0.24, 0.24),
  });

  // Row 3: [ ] Crayons   [ ] Markers   [ ] Colored pencils
  const row3Y = 142;
  const checkSize = 10.5;
  const boxSize = 9.5;
  const items = ["Crayons", "Markers", "Colored pencils"];
  const gapBetweenItems = 22;
  const itemWidths = items.map(
    item => boxSize + 6 + fonts.uiRegular.widthOfTextAtSize(item, checkSize)
  );
  const totalCheckWidth =
    itemWidths.reduce((a, b) => a + b, 0) +
    gapBetweenItems * (items.length - 1);
  let checkX = centerX - totalCheckWidth / 2;
  for (let i = 0; i < items.length; i++) {
    page.drawRectangle({
      x: checkX,
      y: row3Y - 1,
      width: boxSize,
      height: boxSize,
      borderColor: rgb(0.22, 0.22, 0.22),
      borderWidth: 0.95,
    });
    page.drawText(items[i]!, {
      x: checkX + boxSize + 6,
      y: row3Y,
      size: checkSize,
      font: fonts.uiRegular,
      color: rgb(0.26, 0.26, 0.26),
    });
    checkX += itemWidths[i]! + gapBetweenItems;
  }

  // 4. Refined Colophon
  drawTrackedCenteredText(
    page,
    `${NOTES_COLOPHON_PREFIX} \u00B7 ${colophonYear}`,
    PRINT_MARGIN_PT + 22,
    fonts.uiSemiBold,
    8.5,
    1.5,
    rgb(0.42, 0.42, 0.42)
  );
}

export function fitInBox(box: Rect, imageWidth: number, imageHeight: number) {
  const scale = Math.min(box.width / imageWidth, box.height / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
    scale,
  };
}

function drawArtifactInBox(page: PDFPage, artifact: LoadedArtifact, box: Rect) {
  if (artifact.kind === "png") {
    drawEmbeddedPng(page, artifact.png, box);
  } else {
    drawMockPage(page, box);
  }
}

// Clean pages from Sharp are non-interlaced PNGs. PDF uses the same
// deflate and row filters, so we can embed IDAT without expanding pixels.
function embedPng(pdf: PDFDocument, bytes: Uint8Array): EmbeddedPng {
  const invalidImage = () =>
    new PrintablePdfError(409, "printable_pdf_not_ready");
  const header = [137, 80, 78, 71, 13, 10, 26, 10];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 45 ||
    !header.every((byte, index) => byte === bytes[index]) ||
    view.getUint32(8) !== 13 ||
    view.getUint32(12) !== 0x49484452
  ) {
    throw invalidImage();
  }

  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  const colors = colorType === 0 ? 1 : colorType === 2 ? 3 : 0;
  const validBitDepth =
    (colorType === 0 && (bitDepth === 1 || bitDepth === 8)) ||
    (colorType === 2 && bitDepth === 8);
  if (
    !width ||
    !height ||
    width * height > MAX_PIXELS ||
    !colors ||
    !validBitDepth ||
    bytes[26] !== 0 ||
    bytes[27] !== 0 ||
    bytes[28] !== 0
  ) {
    throw invalidImage();
  }

  const chunks: Uint8Array[] = [];
  let dataSize = 0;
  let foundEnd = false;
  for (let offset = 33; offset + 12 <= bytes.length; ) {
    const size = view.getUint32(offset);
    const type = view.getUint32(offset + 4);
    const next = offset + 12 + size;
    if (next > bytes.length) throw invalidImage();
    if (type === 0x49444154) {
      chunks.push(bytes.subarray(offset + 8, next - 4));
      dataSize += size;
    }
    if (type === 0x49454e44) {
      foundEnd = size === 0 && next === bytes.length;
      break;
    }
    offset = next;
  }
  if (!foundEnd || !dataSize) throw invalidImage();

  const compressed = new Uint8Array(dataSize);
  let dataOffset = 0;
  for (const chunk of chunks) {
    compressed.set(chunk, dataOffset);
    dataOffset += chunk.length;
  }

  const context = pdf.context;
  const ref = context.register(
    context.stream(compressed, {
      Type: "XObject",
      Subtype: "Image",
      Width: width,
      Height: height,
      BitsPerComponent: bitDepth,
      ColorSpace: colors === 1 ? "DeviceGray" : "DeviceRGB",
      Filter: "FlateDecode",
      DecodeParms: {
        Predictor: 15,
        Columns: width,
        Colors: colors,
        BitsPerComponent: bitDepth,
      },
    })
  );
  return { ref, width, height };
}

function drawEmbeddedPng(page: PDFPage, png: EmbeddedPng, box: Rect) {
  const name = page.node.newXObject("Image", png.ref);
  const fit = fitInBox(box, png.width, png.height);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(fit.width, 0, 0, fit.height, fit.x, fit.y),
    drawObject(name),
    popGraphicsState()
  );
}

function drawMockPage(page: PDFPage, box: Rect) {
  const { width, height, frame, paths, circles } = mockPageDrawing;
  const fit = fitInBox(box, width, height);
  const black = rgb(0, 0, 0);
  const white = rgb(1, 1, 1);
  const { x, y, width: w, height: h, radius: r, stroke } = frame;
  const right = x + w;
  const bottom = y + h;
  page.drawSvgPath(
    `M${x + r} ${y} H${right - r} Q${right} ${y} ${right} ${y + r}
     V${bottom - r} Q${right} ${bottom} ${right - r} ${bottom}
     H${x + r} Q${x} ${bottom} ${x} ${bottom - r}
     V${y + r} Q${x} ${y} ${x + r} ${y} Z`,
    {
      x: fit.x,
      y: fit.y + fit.height,
      scale: fit.scale,
      borderColor: black,
      borderWidth: stroke,
    }
  );
  for (const circle of circles) {
    page.drawCircle({
      x: fit.x + circle.x * fit.scale,
      y: fit.y + (height - circle.y) * fit.scale,
      size: circle.radius * fit.scale,
      color: circle.stroke ? white : black,
      borderColor: black,
      borderWidth: circle.stroke * fit.scale,
    });
  }
  for (const path of paths) {
    page.drawSvgPath(path.d, {
      x: fit.x,
      y: fit.y + fit.height,
      scale: fit.scale,
      borderColor: black,
      borderWidth: path.stroke,
      borderLineCap: path.round ? LineCapStyle.Round : LineCapStyle.Butt,
    });
  }
}
