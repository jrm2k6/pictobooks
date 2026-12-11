import {
  PDFDocument,
  StandardFonts,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  drawObject,
  PageSizes,
  LineCapStyle,
  rgb,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";
import { sha256Hex } from "./auth.js";
import {
  mockCandidateSvg,
  mockPageDrawing,
} from "../book-run/mockPageDrawing.js";

const MAX_PAGES = 30;
const MAX_BYTES = 32 * 1024 * 1024;
const MAX_PIXELS = 12_000_000;
const PRINT_MARGIN_PT = 36;
const DEFAULT_BOOK_TITLE = "My Coloring Book";
const COLOPHON_TEXT = "Made with Pictobook";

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
  dedicationNote: string | null;
  dedicationFrom: string | null;
};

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
  allowMockSvg: boolean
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

  const fonts = {
    serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
    serifItalic: await pdf.embedFont(StandardFonts.TimesRomanItalic),
    sans: await pdf.embedFont(StandardFonts.Helvetica),
  };

  // Page 1: Composed Front Cover
  const coverArtifact =
    (bookMeta.coverPageId
      ? loadedArtifacts.find(
          item =>
            item.originalPageId === bookMeta.coverPageId ||
            item.pageId === bookMeta.coverPageId
        )
      : undefined) ?? loadedArtifacts[0]!;
  const coverPage = pdf.addPage(PageSizes.Letter);
  drawCoverPage(coverPage, bookMeta, coverArtifact, fonts);

  // Interior pages: all included approved pages in order
  for (const loaded of loadedArtifacts) {
    const page = pdf.addPage(PageSizes.Letter);
    const interiorBox: Rect = {
      x: PRINT_MARGIN_PT,
      y: PRINT_MARGIN_PT,
      width: page.getWidth() - 2 * PRINT_MARGIN_PT,
      height: page.getHeight() - 2 * PRINT_MARGIN_PT,
    };
    drawArtifactInBox(page, loaded, interiorBox);
  }

  // Last Page: Back / Dedication Note Page
  const backPage = pdf.addPage(PageSizes.Letter);
  drawBackPage(backPage, bookMeta, fonts);

  return pdf.save();
}

function drawBookBorder(page: PDFPage, outerWidth = 2.25) {
  const w = page.getWidth();
  const h = page.getHeight();
  const m = PRINT_MARGIN_PT;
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
    borderColor: rgb(0.28, 0.28, 0.28),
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
  coverArtifact: LoadedArtifact,
  fonts: { serifBold: PDFFont; serifItalic: PDFFont; sans: PDFFont }
) {
  drawBookBorder(page, 2.5);

  const pageWidth = page.getWidth();
  const titleText = sanitizeWinAnsi(book.title, false) || DEFAULT_BOOK_TITLE;
  const maxTextWidth = pageWidth - 2 * (PRINT_MARGIN_PT + 32);

  let titleSize = 30;
  let titleLines = wrapText(
    titleText,
    fonts.serifBold,
    titleSize,
    maxTextWidth,
    2
  );
  if (
    titleLines.length > 1 ||
    fonts.serifBold.widthOfTextAtSize(titleText, titleSize) > maxTextWidth
  ) {
    titleSize = 24;
    titleLines = wrapText(
      titleText,
      fonts.serifBold,
      titleSize,
      maxTextWidth,
      2
    );
  }

  let cursorY = 702;
  const titleLineHeight = titleSize * 1.25;
  for (const line of titleLines) {
    drawCenteredText(page, line, cursorY, fonts.serifBold, titleSize);
    cursorY -= titleLineHeight;
  }

  const childName = sanitizeWinAnsi(book.childName, false);
  if (childName) {
    const subtitle = `A coloring book for ${childName}`;
    const subtitleLines = wrapText(
      subtitle,
      fonts.serifItalic,
      16,
      maxTextWidth,
      2
    );
    cursorY -= 4;
    for (const line of subtitleLines) {
      drawCenteredText(
        page,
        line,
        cursorY,
        fonts.serifItalic,
        16,
        rgb(0.25, 0.25, 0.25)
      );
      cursorY -= 20;
    }
  }

  const footerY = PRINT_MARGIN_PT + 24;
  const illustrationTop = cursorY - 12;
  const illustrationBottom = footerY + 28;
  const illustrationPaddingX = PRINT_MARGIN_PT + 32;
  const illustrationBox: Rect = {
    x: illustrationPaddingX,
    y: illustrationBottom,
    width: pageWidth - 2 * illustrationPaddingX,
    height: Math.max(120, illustrationTop - illustrationBottom),
  };

  drawArtifactInBox(page, coverArtifact, illustrationBox);

  drawCenteredText(
    page,
    COLOPHON_TEXT,
    footerY,
    fonts.sans,
    10,
    rgb(0.42, 0.42, 0.42)
  );
}

function drawBackPage(
  page: PDFPage,
  book: BookCoverMetadata,
  fonts: { serifBold: PDFFont; serifItalic: PDFFont; sans: PDFFont }
) {
  drawBookBorder(page, 2.0);

  const pageWidth = page.getWidth();
  const maxNoteWidth = pageWidth - 2 * (PRINT_MARGIN_PT + 60);
  const noteText = sanitizeWinAnsi(book.dedicationNote, true);
  const fromText = sanitizeWinAnsi(book.dedicationFrom, false);

  const dividerHalf = 54;
  const centerX = pageWidth / 2;

  if (noteText) {
    const noteSize = 16;
    const lineHeight = 25;
    const noteLines = wrapText(
      noteText,
      fonts.serifItalic,
      noteSize,
      maxNoteWidth,
      12
    );
    const blockHeight = noteLines.length * lineHeight + (fromText ? 34 : 0);
    const centerBandY = 485;
    let cursorY = centerBandY + blockHeight / 2 - noteSize;

    // Subtle top rule
    page.drawLine({
      start: { x: centerX - dividerHalf, y: cursorY + 30 },
      end: { x: centerX + dividerHalf, y: cursorY + 30 },
      thickness: 0.75,
      color: rgb(0.45, 0.45, 0.45),
    });

    for (const line of noteLines) {
      if (line) {
        drawCenteredText(
          page,
          line,
          cursorY,
          fonts.serifItalic,
          noteSize,
          rgb(0.15, 0.15, 0.15)
        );
      }
      cursorY -= lineHeight;
    }

    if (fromText) {
      const fromLine = `\u2014 ${fromText}`;
      const wrappedFrom = wrapText(
        fromLine,
        fonts.serifBold,
        14,
        maxNoteWidth,
        2
      );
      cursorY -= 8;
      for (const line of wrappedFrom) {
        drawCenteredText(
          page,
          line,
          cursorY,
          fonts.serifBold,
          14,
          rgb(0.15, 0.15, 0.15)
        );
        cursorY -= 20;
      }
    }

    // Subtle bottom rule
    page.drawLine({
      start: { x: centerX - dividerHalf, y: cursorY - 6 },
      end: { x: centerX + dividerHalf, y: cursorY - 6 },
      thickness: 0.75,
      color: rgb(0.45, 0.45, 0.45),
    });
  } else {
    drawCenteredText(
      page,
      "A Keepsake Coloring Book",
      500,
      fonts.serifItalic,
      18,
      rgb(0.25, 0.25, 0.25)
    );
    page.drawLine({
      start: { x: centerX - dividerHalf, y: 478 },
      end: { x: centerX + dividerHalf, y: 478 },
      thickness: 0.75,
      color: rgb(0.45, 0.45, 0.45),
    });
    if (fromText) {
      drawCenteredText(
        page,
        `From ${fromText}`,
        448,
        fonts.serifBold,
        14,
        rgb(0.18, 0.18, 0.18)
      );
    }
  }

  // Kid-friendly "Colored by ______________________" line
  const coloredByY = 195;
  const label = "Colored by ";
  const labelSize = 14;
  const labelWidth = fonts.sans.widthOfTextAtSize(label, labelSize);
  const lineLength = 210;
  const totalWidth = labelWidth + lineLength;
  const startX = (pageWidth - totalWidth) / 2;

  page.drawText(label, {
    x: startX,
    y: coloredByY,
    size: labelSize,
    font: fonts.sans,
    color: rgb(0.15, 0.15, 0.15),
  });
  page.drawLine({
    start: { x: startX + labelWidth + 2, y: coloredByY - 2 },
    end: { x: startX + totalWidth, y: coloredByY - 2 },
    thickness: 1.1,
    color: rgb(0.2, 0.2, 0.2),
  });

  // Colophon
  drawCenteredText(
    page,
    COLOPHON_TEXT,
    PRINT_MARGIN_PT + 24,
    fonts.sans,
    10,
    rgb(0.42, 0.42, 0.42)
  );
}

function fitInBox(box: Rect, imageWidth: number, imageHeight: number) {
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
