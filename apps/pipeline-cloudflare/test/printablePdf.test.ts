import { env } from "cloudflare:workers";
import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
} from "pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../src/api/auth.js";
import {
  BACK_COVER_QR_URL,
  computeBackCoverQrLayout,
  createPrintablePdf,
  fitInBox,
  generateBackCoverQrMatrix,
  normalizePaperSize,
  PAPER_SIZE_DIMENSIONS,
  PrintablePdfError,
  sanitizeWinAnsi,
} from "../src/api/printablePdf.js";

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

// ---- PNG encoding helpers for Workers runtime ----------------------------

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([input])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function encodePng(
  width: number,
  height: number,
  bitDepth: number,
  colorType: number,
  scanlines: Uint8Array
): Promise<Uint8Array> {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = await deflateBytes(scanlines);
  const chunks = [
    PNG_SIGNATURE,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", new Uint8Array(0)),
  ];
  const total = chunks.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Generates a realistic 1-bit DeviceGray coloring-page PNG with linework
 * (frame + varied geometric strokes per page seed).
 */
async function make1BitGrayPng(
  width: number,
  height: number,
  seed: number
): Promise<Uint8Array> {
  const rowBytes = Math.ceil(width / 8);
  const scanlineBytes = 1 + rowBytes;
  const scanlines = new Uint8Array(height * scanlineBytes);
  const cx = Math.floor(width * (0.35 + ((seed * 17) % 30) / 100));
  const cy = Math.floor(height * (0.35 + ((seed * 23) % 30) / 100));
  const radius = Math.floor(Math.min(width, height) * 0.25);
  const rInner = (radius - 6) * (radius - 6);
  const rOuter = (radius + 6) * (radius + 6);
  const periodX = 110 + (seed % 7) * 13;
  const periodY = 130 + (seed % 5) * 17;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * scanlineBytes;
    scanlines[rowStart] = 0;
    const dy = y - cy;
    const dy2 = dy * dy;
    const yBorder = y < 32 || y >= height - 32;
    const yLine = y % periodY < 4;

    for (let byteIdx = 0; byteIdx < rowBytes; byteIdx += 1) {
      let packed = 0;
      const baseX = byteIdx * 8;
      for (let bit = 0; bit < 8; bit += 1) {
        const x = baseX + bit;
        if (x >= width) break;
        const dx = x - cx;
        const dist2 = dx * dx + dy2;
        const isBlack =
          yBorder ||
          x < 32 ||
          x >= width - 32 ||
          (dist2 >= rInner && dist2 <= rOuter) ||
          (yLine && (x + seed * 11) % 37 < 20) ||
          (x % periodX < 4 && (y + seed * 7) % 41 < 22);
        if (!isBlack) {
          packed |= 1 << (7 - bit);
        }
      }
      scanlines[rowStart + 1 + byteIdx] = packed;
    }
  }
  return encodePng(width, height, 1, 0, scanlines);
}

async function make8BitPng(
  width: number,
  height: number,
  colorType: 0 | 2
): Promise<Uint8Array> {
  const channels = colorType === 0 ? 1 : 3;
  const scanlineBytes = 1 + width * channels;
  const scanlines = new Uint8Array(height * scanlineBytes);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * scanlineBytes;
    scanlines[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const value = (x + y) % 8 === 0 ? 0 : 255;
      for (let c = 0; c < channels; c += 1) {
        scanlines[rowStart + 1 + x * channels + c] = value;
      }
    }
  }
  return encodePng(width, height, 8, colorType, scanlines);
}

async function seedPrintableBook(options: {
  bookId: string;
  runId: string;
  userId: string;
  pages: Uint8Array[];
  title?: string;
  childName?: string;
  dedicationNote?: string;
  dedicationFrom?: string;
}) {
  const now = "2026-11-10T12:00:00.000Z";
  const db = env.PIPELINE_DB;
  const bucket = env.PIPELINE_ARTIFACTS;

  await db
    .prepare(
      `INSERT INTO books (book_id, owner_id, status, title, child_name, cover_page_id, dedication_note, dedication_from, created_at, updated_at)
       VALUES (?1, ?2, 'completed', ?3, ?4, ?5, ?6, ?7, ?8, ?8)`
    )
    .bind(
      options.bookId,
      options.userId,
      options.title ?? "Adventure Book",
      options.childName ?? "Leo",
      `${options.runId}-page-1`,
      options.dedicationNote ??
        "Happy Birthday, Leo!\nColor your world bright.",
      options.dedicationFrom ?? "Mom & Dad",
      now
    )
    .run();

  await db
    .prepare(
      `INSERT INTO book_runs (run_id, book_id, status, style_pack_version, cost_ceiling_micros, cost_spent_micros, created_at, updated_at, run_kind)
       VALUES (?1, ?2, 'completed', 'style-v1', 1000000, 0, ?3, ?3, 'primary')`
    )
    .bind(options.runId, options.bookId, now)
    .run();

  for (let index = 0; index < options.pages.length; index += 1) {
    const ordinal = index + 1;
    const pngBytes = options.pages[index]!;
    const photoId = `${options.runId}-photo-${ordinal}`;
    const pageId = `${options.runId}-page-${ordinal}`;
    const opId = `${options.runId}-op-${ordinal}`;
    const candidateId = `${options.runId}-cand-${ordinal}`;
    const artifactId = `${options.runId}-art-${ordinal}`;
    const objectKey = `books/${options.bookId}/runs/${options.runId}/pages/${pageId}/clean.png`;
    const digest = await sha256Hex(pngBytes);

    await bucket.put(objectKey, pngBytes, {
      httpMetadata: { contentType: "image/png" },
    });

    await db.batch([
      db
        .prepare(
          `INSERT INTO photos (photo_id, run_id, ordinal, intake_status, created_at)
           VALUES (?1, ?2, ?3, 'accepted', ?4)`
        )
        .bind(photoId, options.runId, ordinal, now),
      db
        .prepare(
          `INSERT INTO pages (page_id, run_id, photo_id, state, included, created_at, updated_at)
           VALUES (?1, ?2, ?3, 'created', 1, ?4, ?4)`
        )
        .bind(pageId, options.runId, photoId, now),
      db
        .prepare(
          `INSERT INTO operations (operation_id, run_id, page_id, operation_kind, status, created_at, updated_at)
           VALUES (?1, ?2, ?3, 'generate_initial', 'completed', ?4, ?4)`
        )
        .bind(opId, options.runId, pageId, now),
      db
        .prepare(
          `INSERT INTO artifacts (artifact_id, run_id, page_id, producing_operation_id, object_key, artifact_kind, schema_version, sha256, byte_size, mime_type, retention_class, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, 'candidate_clean', '1', ?6, ?7, 'image/png', 'derived', ?8)`
        )
        .bind(
          artifactId,
          options.runId,
          pageId,
          opId,
          objectKey,
          digest,
          pngBytes.byteLength,
          now
        ),
      db
        .prepare(
          `INSERT INTO candidates (candidate_id, page_id, operation_id, generation_kind, ordinal, clean_artifact_id, created_at)
           VALUES (?1, ?2, ?3, 'initial', 1, ?4, ?5)`
        )
        .bind(candidateId, pageId, opId, artifactId, now),
      db
        .prepare(
          `INSERT INTO reviews (review_id, page_id, candidate_id, reviewer_id, decision, created_at)
           VALUES (?1, ?2, ?3, ?4, 'approved', ?5)`
        )
        .bind(
          `${options.runId}-rev-${ordinal}`,
          pageId,
          candidateId,
          options.userId,
          now
        ),
      db
        .prepare(`UPDATE pages SET state = 'analyzing' WHERE page_id = ?1`)
        .bind(pageId),
      db
        .prepare(`UPDATE pages SET state = 'generating' WHERE page_id = ?1`)
        .bind(pageId),
      db
        .prepare(`UPDATE pages SET state = 'print_qa' WHERE page_id = ?1`)
        .bind(pageId),
      db
        .prepare(
          `UPDATE pages SET state = 'needs_human_review' WHERE page_id = ?1`
        )
        .bind(pageId),
      db
        .prepare(
          `UPDATE pages SET state = 'approved', approved_candidate_id = ?2, approval_source = 'human' WHERE page_id = ?1`
        )
        .bind(pageId, candidateId),
    ]);
  }
}

function collectImageXObjects(pdf: PDFDocument) {
  const images: Array<{
    width: number;
    height: number;
    bitsPerComponent: number;
    colorSpace: string;
    decodeBitsPerComponent: number;
    decodeColors: number;
    decodeColumns: number;
    decodePredictor: number;
  }> = [];

  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(PDFName.of("Subtype"));
    if (subtype !== PDFName.of("Image")) continue;
    const decodeParms = obj.dict.lookupMaybe(
      PDFName.of("DecodeParms"),
      PDFDict
    );
    images.push({
      width: obj.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber(),
      height: obj.dict.lookup(PDFName.of("Height"), PDFNumber).asNumber(),
      bitsPerComponent: obj.dict
        .lookup(PDFName.of("BitsPerComponent"), PDFNumber)
        .asNumber(),
      colorSpace: obj.dict
        .lookup(PDFName.of("ColorSpace"), PDFName)
        .decodeText(),
      decodeBitsPerComponent:
        decodeParms
          ?.lookupMaybe(PDFName.of("BitsPerComponent"), PDFNumber)
          ?.asNumber() ?? -1,
      decodeColors:
        decodeParms?.lookupMaybe(PDFName.of("Colors"), PDFNumber)?.asNumber() ??
        -1,
      decodeColumns:
        decodeParms
          ?.lookupMaybe(PDFName.of("Columns"), PDFNumber)
          ?.asNumber() ?? -1,
      decodePredictor:
        decodeParms
          ?.lookupMaybe(PDFName.of("Predictor"), PDFNumber)
          ?.asNumber() ?? -1,
    });
  }
  return images;
}

describe("createPrintablePdf 1-bit and 8-bit PNG embedding", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
  });

  it("embeds 1-bit DeviceGray PNGs alongside 8-bit Grayscale and 8-bit RGB PNGs", async () => {
    const oneBitGray = await make1BitGrayPng(64, 96, 1);
    const eightBitGray = await make8BitPng(48, 72, 0);
    const eightBitRgb = await make8BitPng(40, 60, 2);

    await seedPrintableBook({
      bookId: "book-mixed",
      runId: "run-mixed",
      userId: "user-1",
      pages: [oneBitGray, eightBitGray, eightBitRgb],
    });

    const pdfBytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-mixed",
      "run-mixed",
      "2026-11-10T12:00:00.000Z",
      false
    );

    const pdf = await PDFDocument.load(pdfBytes);
    // Cover + 3 interior pages + back dedication page = 5 pages
    expect(pdf.getPageCount()).toBe(5);

    const images = collectImageXObjects(pdf);
    // Cover template artwork (1275x1650) + 3 interior coloring pages = 4 images
    expect(images).toHaveLength(4);
    expect(images).toEqual(
      expect.arrayContaining([
        {
          width: 1275,
          height: 1650,
          bitsPerComponent: 8,
          colorSpace: "DeviceGray",
          decodeBitsPerComponent: 8,
          decodeColors: 1,
          decodeColumns: 1275,
          decodePredictor: 15,
        },
        {
          width: 64,
          height: 96,
          bitsPerComponent: 1,
          colorSpace: "DeviceGray",
          decodeBitsPerComponent: 1,
          decodeColors: 1,
          decodeColumns: 64,
          decodePredictor: 15,
        },
        {
          width: 48,
          height: 72,
          bitsPerComponent: 8,
          colorSpace: "DeviceGray",
          decodeBitsPerComponent: 8,
          decodeColors: 1,
          decodeColumns: 48,
          decodePredictor: 15,
        },
        {
          width: 40,
          height: 60,
          bitsPerComponent: 8,
          colorSpace: "DeviceRGB",
          decodeBitsPerComponent: 8,
          decodeColors: 3,
          decodeColumns: 40,
          decodePredictor: 15,
        },
      ])
    );
  });

  it("rejects unsupported PNG bit depths such as 1-bit RGB", async () => {
    const badPng = await make1BitGrayPng(32, 32, 1);
    // Mutate colorType from 0 (Gray) to 2 (RGB) while keeping bitDepth=1
    badPng[25] = 2;

    await seedPrintableBook({
      bookId: "book-bad-bitdepth",
      runId: "run-bad-bitdepth",
      userId: "user-1",
      pages: [badPng],
    });

    await expect(
      createPrintablePdf(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        "user-1",
        "book-bad-bitdepth",
        "run-bad-bitdepth",
        "2026-11-10T12:00:00.000Z",
        false
      )
    ).rejects.toMatchObject({
      status: 409,
      code: "printable_pdf_not_ready",
    } satisfies Partial<PrintablePdfError>);
  });

  it("rejects books exceeding the 30-page maximum", async () => {
    const tiny1Bit = await make1BitGrayPng(32, 32, 1);
    const thirtyOnePages = Array.from({ length: 31 }, () => tiny1Bit);

    await seedPrintableBook({
      bookId: "book-31",
      runId: "run-31",
      userId: "user-1",
      pages: thirtyOnePages,
    });

    await expect(
      createPrintablePdf(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        "user-1",
        "book-31",
        "run-31",
        "2026-11-10T12:00:00.000Z",
        false
      )
    ).rejects.toMatchObject({
      status: 409,
      code: "printable_pdf_not_ready",
    } satisfies Partial<PrintablePdfError>);
  });

  it("builds a complete 30-page 2K (1700x2200) 1-bit PNG printable PDF with cover and dedication", async () => {
    const width = 1700;
    const height = 2200;
    const pages: Uint8Array[] = [];
    let totalPngBytes = 0;
    for (let i = 0; i < 30; i += 1) {
      const png = await make1BitGrayPng(width, height, i + 1);
      pages.push(png);
      totalPngBytes += png.byteLength;
    }

    await seedPrintableBook({
      bookId: "book-30-stress",
      runId: "run-30-stress",
      userId: "user-stress",
      pages,
      title: "30-Page Coloring Adventure",
      childName: "Maya",
      dedicationNote: "Thirty pages of memories made just for you.",
      dedicationFrom: "Grandma & Grandpa",
    });

    const startedAt = performance.now();
    const pdfBytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-stress",
      "book-30-stress",
      "run-30-stress",
      "2026-11-10T12:00:00.000Z",
      false
    );
    const elapsedMs = Math.round(performance.now() - startedAt);

    console.info(
      `[30-page 2K 1-bit PDF stress] totalPngBytes=${totalPngBytes} finalPdfBytes=${pdfBytes.byteLength} elapsedMs=${elapsedMs}`
    );

    const pdf = await PDFDocument.load(pdfBytes);
    // Cover + 30 interior pages + dedication page = 32 pages
    expect(pdf.getPageCount()).toBe(32);

    const images = collectImageXObjects(pdf);
    // Cover template artwork + 30 interior pages = 31 images
    expect(images).toHaveLength(31);
    const interiorImages = images.filter(img => img.width === width);
    expect(interiorImages).toHaveLength(30);
    for (const image of interiorImages) {
      expect(image).toEqual({
        width,
        height,
        bitsPerComponent: 1,
        colorSpace: "DeviceGray",
        decodeBitsPerComponent: 1,
        decodeColors: 1,
        decodeColumns: width,
        decodePredictor: 15,
      });
    }
    expect(totalPngBytes).toBeLessThan(32 * 1024 * 1024);
    expect(pdfBytes.byteLength).toBeGreaterThan(totalPngBytes * 0.9);
  }, 30_000);

  it("renders color-mode Christmas cover template and Unicode accented names cleanly", async () => {
    const png = await make1BitGrayPng(64, 96, 1);
    await seedPrintableBook({
      bookId: "book-christmas",
      runId: "run-christmas",
      userId: "user-1",
      pages: [png],
    });
    await env.PIPELINE_DB.prepare(
      `UPDATE books
       SET title = ?, child_name = ?, dedication_note = ?, dedication_from = ?,
           cover_template = ?, cover_color_mode = ?
       WHERE book_id = ?`
    )
      .bind(
        "Sofía & Łukasz's Christmas",
        "Sofía",
        "Merry Christmas from Grandma & Grandpa!",
        "Grandma & Grandpa",
        "christmas",
        "color",
        "book-christmas"
      )
      .run();

    const pdfBytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-christmas",
      "run-christmas",
      "2026-12-11T12:00:00.000Z",
      false
    );

    const pdf = await PDFDocument.load(pdfBytes);
    expect(pdf.getPageCount()).toBe(3); // cover + 1 interior + back dedication
    const images = collectImageXObjects(pdf);
    // Color cover JPEG (1275x1650 DeviceRGB) + 1 interior PNG (64x96 DeviceGray)
    expect(images).toHaveLength(2);
    expect(images).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          width: 1275,
          height: 1650,
          colorSpace: "DeviceRGB",
        }),
        expect.objectContaining({
          width: 64,
          height: 96,
          colorSpace: "DeviceGray",
        }),
      ])
    );
  });
});

describe("paper size support (US Letter & A4)", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
  });

  it("normalizes valid paper sizes and rejects unsupported values", () => {
    expect(normalizePaperSize("letter")).toBe("letter");
    expect(normalizePaperSize("LETTER")).toBe("letter");
    expect(normalizePaperSize(" a4 ")).toBe("a4");
    expect(normalizePaperSize("A4")).toBe("a4");
    expect(normalizePaperSize("")).toBeNull();
    expect(normalizePaperSize("legal")).toBeNull();
    expect(normalizePaperSize("a5")).toBeNull();
    expect(normalizePaperSize(null)).toBeNull();
    expect(normalizePaperSize(undefined)).toBeNull();
    expect(normalizePaperSize(4)).toBeNull();
  });

  it("scales artwork uniformly without clipping or distortion on US Letter and A4", () => {
    const [letterW, letterH] = PAPER_SIZE_DIMENSIONS.letter;
    const [a4W, a4H] = PAPER_SIZE_DIMENSIONS.a4;
    const margin = 36;

    // Cover artwork (1275x1650, aspect ~0.7727) fitted into full A4 page
    const coverOnA4 = fitInBox(
      { x: 0, y: 0, width: a4W, height: a4H },
      1275,
      1650
    );
    expect(coverOnA4.width).toBeCloseTo(a4W, 2);
    expect(coverOnA4.height).toBeLessThan(a4H);
    expect(coverOnA4.x).toBeCloseTo(0, 2);
    expect(coverOnA4.y).toBeCloseTo((a4H - coverOnA4.height) / 2, 2);
    expect(coverOnA4.width / coverOnA4.height).toBeCloseTo(1275 / 1650, 4);

    // Interior 1700x2200 artwork fitted into Letter and A4 interior boxes
    const interiorLetter = fitInBox(
      {
        x: margin,
        y: margin,
        width: letterW - 2 * margin,
        height: letterH - 2 * margin,
      },
      1700,
      2200
    );
    expect(interiorLetter.x).toBeGreaterThanOrEqual(margin - 0.01);
    expect(interiorLetter.y).toBeGreaterThanOrEqual(margin - 0.01);
    expect(interiorLetter.x + interiorLetter.width).toBeLessThanOrEqual(
      letterW - margin + 0.01
    );
    expect(interiorLetter.y + interiorLetter.height).toBeLessThanOrEqual(
      letterH - margin + 0.01
    );
    expect(interiorLetter.width / interiorLetter.height).toBeCloseTo(
      1700 / 2200,
      4
    );

    const interiorA4 = fitInBox(
      {
        x: margin,
        y: margin,
        width: a4W - 2 * margin,
        height: a4H - 2 * margin,
      },
      1700,
      2200
    );
    expect(interiorA4.x).toBeGreaterThanOrEqual(margin - 0.01);
    expect(interiorA4.y).toBeGreaterThanOrEqual(margin - 0.01);
    expect(interiorA4.x + interiorA4.width).toBeLessThanOrEqual(
      a4W - margin + 0.01
    );
    expect(interiorA4.y + interiorA4.height).toBeLessThanOrEqual(
      a4H - margin + 0.01
    );
    expect(interiorA4.width / interiorA4.height).toBeCloseTo(1700 / 2200, 4);
  });

  it("renders all pages with US Letter MediaBox by default and A4 MediaBox when requested", async () => {
    const png = await make1BitGrayPng(120, 160, 1);
    await seedPrintableBook({
      bookId: "book-paper-sizes",
      runId: "run-paper-sizes",
      userId: "user-1",
      pages: [png],
      title: "Les vacances de Léa",
      childName: "Léa",
      dedicationNote: "Un souvenir à colorier ensemble.",
      dedicationFrom: "Maman & Papa",
    });

    const defaultBytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-paper-sizes",
      "run-paper-sizes",
      "2026-12-14T12:00:00.000Z",
      false
    );
    const defaultPdf = await PDFDocument.load(defaultBytes);
    expect(defaultPdf.getPageCount()).toBe(3);
    for (const page of defaultPdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(612, 2);
      expect(page.getHeight()).toBeCloseTo(792, 2);
    }

    const a4Bytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-paper-sizes",
      "run-paper-sizes",
      "2026-12-14T12:00:00.000Z",
      false,
      "a4"
    );
    const a4Pdf = await PDFDocument.load(a4Bytes);
    expect(a4Pdf.getPageCount()).toBe(3);
    for (const page of a4Pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(595.28, 2);
      expect(page.getHeight()).toBeCloseTo(841.89, 2);
    }
  });

  it("renders A4 back page empty-state bookplate without dedication note cleanly", async () => {
    const png = await make1BitGrayPng(64, 96, 2);
    await seedPrintableBook({
      bookId: "book-a4-empty-note",
      runId: "run-a4-empty-note",
      userId: "user-1",
      pages: [png],
      title: "Empty Note A4",
      childName: "",
      dedicationNote: "",
      dedicationFrom: "",
    });

    const a4Bytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-a4-empty-note",
      "run-a4-empty-note",
      "2026-12-14T12:00:00.000Z",
      false,
      "a4"
    );
    const a4Pdf = await PDFDocument.load(a4Bytes);
    expect(a4Pdf.getPageCount()).toBe(3);
    for (const page of a4Pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(595.28, 2);
      expect(page.getHeight()).toBeCloseTo(841.89, 2);
    }
  });

  it("renders color-mode JPEG cover on A4 with artwork-anchored colophon", async () => {
    const png = await make1BitGrayPng(64, 96, 3);
    await seedPrintableBook({
      bookId: "book-a4-color",
      runId: "run-a4-color",
      userId: "user-1",
      pages: [png],
      title: "Noël en famille",
      childName: "Chloé",
      dedicationNote: "Joyeux Noël !",
      dedicationFrom: "Papi & Mamie",
    });
    await env.PIPELINE_DB.prepare(
      `UPDATE books SET cover_template = ?, cover_color_mode = ? WHERE book_id = ?`
    )
      .bind("christmas", "color", "book-a4-color")
      .run();

    const a4Bytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-a4-color",
      "run-a4-color",
      "2026-12-14T12:00:00.000Z",
      false,
      "a4"
    );
    const a4Pdf = await PDFDocument.load(a4Bytes);
    expect(a4Pdf.getPageCount()).toBe(3);
    for (const page of a4Pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(595.28, 2);
      expect(page.getHeight()).toBeCloseTo(841.89, 2);
    }

    const images = collectImageXObjects(a4Pdf);
    expect(images).toHaveLength(2);
    expect(images).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          width: 1275,
          height: 1650,
          colorSpace: "DeviceRGB",
        }),
        expect.objectContaining({
          width: 64,
          height: 96,
          colorSpace: "DeviceGray",
        }),
      ])
    );

    // Confirm the fitted artwork Y offset on A4 keeps the colophon safely inside
    // home-printer margins (~35.76 + 20 = ~55.76 pt instead of hardcoded 20 pt)
    const [a4W, a4H] = PAPER_SIZE_DIMENSIONS.a4;
    const coverFit = fitInBox(
      { x: 0, y: 0, width: a4W, height: a4H },
      1275,
      1650
    );
    expect(coverFit.y + 20).toBeGreaterThan(50);
  });
});

function readPageContentStream(pdf: PDFDocument, pageIndex: number): string {
  const page = pdf.getPage(pageIndex);
  const contents = page.node.get(PDFName.of("Contents"));
  const streams: PDFRawStream[] = [];
  if (contents instanceof PDFRawStream) {
    streams.push(contents);
  } else if (contents) {
    const lookedUp = pdf.context.lookup(contents);
    if (lookedUp instanceof PDFRawStream) {
      streams.push(lookedUp);
    } else if (lookedUp instanceof PDFArray) {
      for (let i = 0; i < lookedUp.size(); i += 1) {
        const entry = lookedUp.lookup(i);
        if (entry instanceof PDFRawStream) {
          streams.push(entry);
        }
      }
    }
  }
  const decoder = new TextDecoder("latin1");
  return streams
    .map(stream => decoder.decode(decodePDFRawStream(stream).decode()))
    .join("\n");
}

function assertFinderPattern(
  data: boolean[][],
  topRow: number,
  leftCol: number
) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const onOuterRing = r === 0 || r === 6 || c === 0 || c === 6;
      const inCenter3x3 = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      const expected = onOuterRing || inCenter3x3;
      expect(data[topRow + r]![leftCol + c]).toBe(expected);
    }
  }
}

describe("back cover vector QR code", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
  });

  it("generates a deterministic square QR matrix with valid finder patterns for the UTM URL", () => {
    expect(BACK_COVER_QR_URL).toBe(
      "https://pictobook.app/?utm_source=printed_book&utm_medium=qr"
    );

    const first = generateBackCoverQrMatrix(BACK_COVER_QR_URL);
    const second = generateBackCoverQrMatrix(BACK_COVER_QR_URL);

    expect(first).toEqual(second);
    expect(first.size).toBeGreaterThanOrEqual(21);
    expect(first.data).toHaveLength(first.size);
    for (const row of first.data) {
      expect(row).toHaveLength(first.size);
    }

    // Standard QR 7x7 finder patterns in top-left, top-right, and bottom-left corners
    assertFinderPattern(first.data, 0, 0);
    assertFinderPattern(first.data, 0, first.size - 7);
    assertFinderPattern(first.data, first.size - 7, 0);
  });

  it("positions the QR code within safe margins without colliding with the colophon or checklist on Letter and A4", () => {
    const matrix = generateBackCoverQrMatrix(BACK_COVER_QR_URL);
    const innerBorderInset = 36 + 8;

    for (const paperSize of ["letter", "a4"] as const) {
      const [pageWidth] = PAPER_SIZE_DIMENSIONS[paperSize];
      const layout = computeBackCoverQrLayout(pageWidth, matrix.size);

      expect(layout.size).toBeGreaterThanOrEqual(48);
      expect(layout.size).toBeLessThanOrEqual(56);
      expect(layout.quietZoneModules).toBeGreaterThanOrEqual(2);
      expect(layout.moduleSize).toBeGreaterThan(1);

      // Centered horizontally and safely inside the decorative inner border
      expect(layout.x + layout.size / 2).toBeCloseTo(pageWidth / 2, 4);
      expect(layout.x).toBeGreaterThan(innerBorderInset);
      expect(layout.x + layout.size).toBeLessThan(pageWidth - innerBorderInset);

      // Cleanly above the colophon text and cleanly below the Row 3 checkboxes
      expect(layout.y).toBeGreaterThan(layout.colophonBaselineY + 10);
      expect(layout.y + layout.size).toBeLessThan(layout.row3Y - 10);
    }
  });

  it("draws the vector QR code on the back page (and not on interior pages) for both US Letter and A4", async () => {
    const png = await make1BitGrayPng(64, 96, 5);
    await seedPrintableBook({
      bookId: "book-qr",
      runId: "run-qr",
      userId: "user-1",
      pages: [png],
      title: "QR Keepsake Book",
      childName: "Noah",
      dedicationNote: Array.from(
        { length: 8 },
        (_, i) => `Line ${i + 1}: A wonderful memory to color together.`
      ).join("\n"),
      dedicationFrom: "Aunt Claire",
    });

    const matrix = generateBackCoverQrMatrix(BACK_COVER_QR_URL);
    let expectedDarkRuns = 0;
    for (const row of matrix.data) {
      let inRun = false;
      for (const cell of row) {
        if (cell && !inRun) {
          expectedDarkRuns += 1;
          inRun = true;
        } else if (!cell) {
          inRun = false;
        }
      }
    }

    for (const paperSize of ["letter", "a4"] as const) {
      const pdfBytes = await createPrintablePdf(
        env.PIPELINE_DB,
        env.PIPELINE_ARTIFACTS,
        "user-1",
        "book-qr",
        "run-qr",
        "2026-12-16T12:00:00.000Z",
        false,
        paperSize
      );

      const pdf = await PDFDocument.load(pdfBytes);
      expect(pdf.getPageCount()).toBe(3);

      // Vector QR adds zero raster Image XObjects (still cover + 1 interior page)
      expect(collectImageXObjects(pdf)).toHaveLength(2);

      // Interior page (index 1) stays completely clean (no QR dark-ink fills)
      const interiorStream = readPageContentStream(pdf, 1);
      expect(interiorStream).not.toContain("0.16 0.16 0.16 rg");

      // Back page (index 2) contains the white quiet-zone box and every merged dark run
      const backStream = readPageContentStream(pdf, 2);
      expect(backStream).toContain("1 1 1 rg");
      const darkRunMatches = backStream.match(/0\.16 0\.16 0\.16 rg/g) ?? [];
      expect(darkRunMatches).toHaveLength(expectedDarkRuns);
    }
  });
});

function parseCidFontWidths(wArray: PDFArray): Map<number, number> {
  const widths = new Map<number, number>();
  let idx = 0;
  while (idx < wArray.size()) {
    const startObj = wArray.lookup(idx);
    const nextObj = wArray.lookup(idx + 1);
    if (startObj instanceof PDFNumber && nextObj instanceof PDFArray) {
      const startCid = startObj.asNumber();
      for (let i = 0; i < nextObj.size(); i += 1) {
        const val = nextObj.lookup(i);
        if (val instanceof PDFNumber) {
          widths.set(startCid + i, val.asNumber());
        }
      }
      idx += 2;
      continue;
    }
    if (
      startObj instanceof PDFNumber &&
      nextObj instanceof PDFNumber &&
      idx + 2 < wArray.size()
    ) {
      const widthObj = wArray.lookup(idx + 2);
      if (widthObj instanceof PDFNumber) {
        for (
          let cid = startObj.asNumber();
          cid <= nextObj.asNumber();
          cid += 1
        ) {
          widths.set(cid, widthObj.asNumber());
        }
      }
      idx += 3;
      continue;
    }
    idx += 1;
  }
  return widths;
}

function assertAllDrawnGlyphsHaveExplicitWidths(
  pdf: PDFDocument,
  pageIndex: number
) {
  const page = pdf.getPage(pageIndex);
  const resources = page.node.lookup(PDFName.of("Resources"), PDFDict);
  const fontDict = resources.lookup(PDFName.of("Font"), PDFDict);

  const fontWidthsByResource = new Map<string, Map<number, number>>();
  for (const [key, value] of fontDict.entries()) {
    const type0 = pdf.context.lookup(value, PDFDict);
    const descendants = type0.lookup(PDFName.of("DescendantFonts"), PDFArray);
    const cidFont = descendants.lookup(0, PDFDict);
    const wArray = cidFont.lookup(PDFName.of("W"), PDFArray);
    fontWidthsByResource.set(key.decodeText(), parseCidFontWidths(wArray));
  }

  const stream = readPageContentStream(pdf, pageIndex);
  let activeFont: string | null = null;
  let checkedGlyphCount = 0;

  const tokenRegex = /\/([^\s/]+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]+)>\s+Tj/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(stream)) !== null) {
    if (match[1]) {
      activeFont = match[1];
      continue;
    }
    const hex = match[2]!;
    expect(activeFont).not.toBeNull();
    const widths = fontWidthsByResource.get(activeFont!);
    expect(widths).toBeDefined();
    expect(hex.length % 4).toBe(0);
    for (let i = 0; i < hex.length; i += 4) {
      const gid = parseInt(hex.slice(i, i + 4), 16);
      expect(
        widths!.has(gid),
        `Missing /W entry for font ${activeFont} gid ${gid}`
      ).toBe(true);
      checkedGlyphCount += 1;
    }
  }

  expect(checkedGlyphCount).toBeGreaterThan(0);
}

describe("embedded cover font glyph widths", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(
      env.PIPELINE_DB,
      Reflect.get(env, "TEST_MIGRATIONS") as D1Migration[]
    );
  });

  it("emits explicit CIDFont /W widths for GSUB-substituted glyphs (Fraunces rvrn and ligatures)", async () => {
    const png = await make1BitGrayPng(64, 96, 5);
    await seedPrintableBook({
      bookId: "book-gsub-fraunces",
      runId: "run-gsub-fraunces",
      userId: "user-1",
      pages: [png],
      title: "Elementary Instagram Post",
      childName: "Elementary Instagram Post",
      coverTemplate: "classic-storybook",
      coverColorMode: "bw",
      dedicationNote: "A waffle office gift for Élodie, José & Zoë.",
      dedicationFrom: "Mom & Dad",
    });

    const pdfBytes = await createPrintablePdf(
      env.PIPELINE_DB,
      env.PIPELINE_ARTIFACTS,
      "user-1",
      "book-gsub-fraunces",
      "run-gsub-fraunces",
      "2026-12-18T12:00:00.000Z",
      false,
      "letter"
    );

    const pdf = await PDFDocument.load(pdfBytes);
    expect(pdf.getPageCount()).toBe(3);

    // Every glyph drawn on both front cover (page 0) and back cover (page 2)
    // must have an explicit width in /W so viewers never fall back to 1000-em gaps.
    assertAllDrawnGlyphsHaveExplicitWidths(pdf, 0);
    assertAllDrawnGlyphsHaveExplicitWidths(pdf, 2);
  });
});
