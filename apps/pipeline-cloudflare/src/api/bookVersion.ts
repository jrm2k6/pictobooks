import { sha256Hex } from "./auth.js";

export type LiveBookPreviewPage = {
  ordinal: number;
  originalPageId: string;
  pageId: string;
  candidateId: string;
  cleanArtifactId: string;
  cleanObjectKey: string;
  cleanByteSize: number;
  cleanMimeType: string;
  cleanSha256: string;
  thumbnailArtifactId: string | null;
  thumbnailObjectKey: string | null;
};

export type LiveBookPreview = {
  bookId: string;
  primaryRunId: string | null;
  title: string | null;
  childName: string | null;
  coverPageId: string | null;
  coverTemplate: string | null;
  coverColorMode: string | null;
  dedicationNote: string | null;
  dedicationFrom: string | null;
  includedPageCount: number;
  humanApprovedPageCount: number;
  queuedPhotoCount: number;
  hasExpiredRootUpload: boolean;
  hasLineageConflict: boolean;
  pages: LiveBookPreviewPage[];
};

type BookMetaRow = {
  book_id: string;
  title: string | null;
  child_name: string | null;
  cover_page_id: string | null;
  cover_template: string | null;
  cover_color_mode: string | null;
  dedication_note: string | null;
  dedication_from: string | null;
};

type LineageRow = {
  run_id: string;
  run_kind: string;
  parent_run_id: string | null;
  run_created_at: string;
  run_order: number;
  photo_ordinal: number | null;
  page_id: string | null;
  included: number | null;
  source_page_id: string | null;
  source_run_id: string | null;
  upload_expired: number;
  state: string | null;
  approval_source: string | null;
  candidate_id: string | null;
  clean_artifact_id: string | null;
  clean_object_key: string | null;
  clean_byte_size: number | null;
  clean_mime_type: string | null;
  clean_sha256: string | null;
  thumb_artifact_id: string | null;
  thumb_object_key: string | null;
};

export function generateUrlSafeToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]!);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function countQueuedPhotosForPrimaryRun(
  database: D1Database,
  primaryRunId: string
): Promise<number> {
  const row = await database
    .prepare(
      `SELECT count(*) AS count
       FROM photos ph
       WHERE ph.run_id = ?1
         AND ph.source_artifact_id IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM pages p
           WHERE p.run_id = ph.run_id AND p.photo_id = ph.photo_id
         )
         AND NOT EXISTS (
           SELECT 1
           FROM book_runs cr
           JOIN photos cph ON cph.run_id = cr.run_id
           WHERE cr.parent_run_id = ph.run_id
             AND cr.run_kind = 'page_addition'
             AND cph.source_artifact_id = ph.source_artifact_id
         )`
    )
    .bind(primaryRunId)
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export async function resolveLiveBookPreview(
  database: D1Database,
  bookId: string,
  nowIso: string,
  explicitPrimaryRunId?: string,
  options?: { ownerId?: string }
): Promise<LiveBookPreview | null> {
  const book = options?.ownerId
    ? await database
        .prepare(
          `SELECT book_id, title, child_name, cover_page_id, cover_template,
                  cover_color_mode, dedication_note, dedication_from
           FROM books
           WHERE book_id = ? AND owner_id = ?
           LIMIT 1`
        )
        .bind(bookId, options.ownerId)
        .first<BookMetaRow>()
    : await database
        .prepare(
          `SELECT book_id, title, child_name, cover_page_id, cover_template,
                  cover_color_mode, dedication_note, dedication_from
           FROM books
           WHERE book_id = ?
           LIMIT 1`
        )
        .bind(bookId)
        .first<BookMetaRow>();
  if (!book) return null;

  const primaryRun = explicitPrimaryRunId
    ? await database
        .prepare(
          `SELECT r.run_id
           FROM book_runs r
           WHERE r.book_id = ? AND r.run_id = ? AND r.run_kind = 'primary'
             AND NOT EXISTS (
               SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
             )
           LIMIT 1`
        )
        .bind(bookId, explicitPrimaryRunId)
        .first<{ run_id: string }>()
    : await database
        .prepare(
          `SELECT r.run_id
           FROM book_runs r
           WHERE r.book_id = ? AND r.run_kind = 'primary'
             AND NOT EXISTS (
               SELECT 1 FROM book_run_regenerations l WHERE l.new_run_id = r.run_id
             )
           ORDER BY r.created_at DESC, r.rowid DESC
           LIMIT 1`
        )
        .bind(bookId)
        .first<{ run_id: string }>();

  if (!primaryRun) {
    return {
      bookId: book.book_id,
      primaryRunId: null,
      title: book.title,
      childName: book.child_name,
      coverPageId: book.cover_page_id,
      coverTemplate: book.cover_template,
      coverColorMode: book.cover_color_mode,
      dedicationNote: book.dedication_note,
      dedicationFrom: book.dedication_from,
      includedPageCount: 0,
      humanApprovedPageCount: 0,
      queuedPhotoCount: 0,
      hasExpiredRootUpload: false,
      hasLineageConflict: false,
      pages: [],
    };
  }

  const primaryRunId = primaryRun.run_id;

  const [lineageResult, queuedPhotoCount] = await Promise.all([
    database
      .prepare(
        `WITH eligible_runs AS (
           SELECT r.run_id, r.run_kind, r.parent_run_id, r.created_at, r.rowid AS run_order,
                  l.source_page_id, l.source_run_id,
                  EXISTS (
                    SELECT 1 FROM upload_intents ui JOIN photos up ON up.photo_id = ui.photo_id
                    WHERE ui.run_id = r.run_id AND up.source_artifact_id IS NULL AND ui.expires_at <= ?3
                  ) AS upload_expired
           FROM book_runs r
           LEFT JOIN book_run_regenerations l ON l.new_run_id = r.run_id
           WHERE r.book_id = ?1
           AND (
             r.run_id = ?2
             OR (r.run_kind = 'page_addition' AND r.parent_run_id = ?2)
             OR l.new_run_id IS NOT NULL
           )
         )
         SELECT r.run_id, r.run_kind, r.parent_run_id,
                r.created_at AS run_created_at, r.run_order, ph.ordinal AS photo_ordinal,
                p.page_id, p.included, r.source_page_id, r.source_run_id, r.upload_expired,
                p.state, p.approval_source, c.candidate_id,
                ca.artifact_id AS clean_artifact_id, ca.object_key AS clean_object_key,
                ca.byte_size AS clean_byte_size, ca.mime_type AS clean_mime_type,
                ca.sha256 AS clean_sha256,
                ta.artifact_id AS thumb_artifact_id, ta.object_key AS thumb_object_key
         FROM eligible_runs r
         LEFT JOIN pages p ON p.run_id = r.run_id
         LEFT JOIN photos ph ON ph.photo_id = p.photo_id AND ph.run_id = r.run_id
         LEFT JOIN candidates c ON c.candidate_id = p.approved_candidate_id AND c.page_id = p.page_id
         LEFT JOIN artifacts ca ON ca.artifact_id = c.clean_artifact_id
           AND ca.run_id = r.run_id AND ca.page_id = p.page_id
           AND ca.artifact_kind = 'candidate_clean' AND ca.deleted_at IS NULL
         LEFT JOIN artifacts ta ON ta.artifact_id = c.thumb_artifact_id
           AND ta.run_id = r.run_id AND ta.page_id = p.page_id
           AND ta.artifact_kind = 'candidate_thumb' AND ta.deleted_at IS NULL
         WHERE r.run_id = ?2 OR NOT r.upload_expired
         ORDER BY r.created_at DESC, r.run_order ASC, ph.ordinal ASC`
      )
      .bind(bookId, primaryRunId, nowIso)
      .all<LineageRow>(),
    countQueuedPhotosForPrimaryRun(database, primaryRunId),
  ]);

  const results = lineageResult.results;
  const allRootRows = results.filter(row => row.run_id === primaryRunId);
  const hasExpiredRootUpload = allRootRows.some(
    row => row.upload_expired === 1
  );
  const rootRows = allRootRows
    .filter(row => row.page_id !== null)
    .sort(
      (left, right) => (left.photo_ordinal ?? 0) - (right.photo_ordinal ?? 0)
    );

  const additionRows = results
    .filter(
      row =>
        row.run_kind === "page_addition" &&
        row.parent_run_id === primaryRunId &&
        !row.upload_expired &&
        row.page_id !== null
    )
    .sort(
      (left, right) =>
        left.run_created_at.localeCompare(right.run_created_at) ||
        left.run_order - right.run_order ||
        (left.photo_ordinal ?? 0) - (right.photo_ordinal ?? 0)
    );

  const primaryIncluded = [...rootRows, ...additionRows].filter(
    row => row.included === 1
  );

  const latestByTarget = new Map<string, LineageRow>();
  for (const row of results) {
    if (
      row.page_id &&
      row.source_page_id &&
      !latestByTarget.has(row.source_page_id)
    ) {
      latestByTarget.set(row.source_page_id, row);
    }
  }

  const pages: LiveBookPreviewPage[] = [];
  let humanApprovedPageCount = 0;
  let hasLineageConflict = false;

  for (const original of primaryIncluded) {
    const visited = new Set<string>();
    let current = original;
    let cycleOrMismatch = false;
    while (current.page_id) {
      const next = latestByTarget.get(current.page_id);
      if (!next) break;
      if (
        next.source_run_id !== current.run_id ||
        visited.has(current.page_id)
      ) {
        cycleOrMismatch = true;
        hasLineageConflict = true;
        break;
      }
      visited.add(current.page_id);
      current = next;
    }

    if (
      !cycleOrMismatch &&
      current.state === "approved" &&
      current.approval_source === "human"
    ) {
      humanApprovedPageCount += 1;
      if (
        current.page_id &&
        current.candidate_id &&
        current.clean_artifact_id &&
        current.clean_object_key &&
        current.clean_byte_size !== null &&
        current.clean_mime_type &&
        current.clean_sha256
      ) {
        pages.push({
          ordinal: pages.length + 1,
          originalPageId: original.page_id!,
          pageId: current.page_id,
          candidateId: current.candidate_id,
          cleanArtifactId: current.clean_artifact_id,
          cleanObjectKey: current.clean_object_key,
          cleanByteSize: Number(current.clean_byte_size),
          cleanMimeType: current.clean_mime_type,
          cleanSha256: current.clean_sha256,
          thumbnailArtifactId: current.thumb_artifact_id ?? null,
          thumbnailObjectKey: current.thumb_object_key ?? null,
        });
      }
    }
  }

  return {
    bookId: book.book_id,
    primaryRunId,
    title: book.title,
    childName: book.child_name,
    coverPageId: book.cover_page_id,
    coverTemplate: book.cover_template,
    coverColorMode: book.cover_color_mode,
    dedicationNote: book.dedication_note,
    dedicationFrom: book.dedication_from,
    includedPageCount: primaryIncluded.length,
    humanApprovedPageCount,
    queuedPhotoCount,
    hasExpiredRootUpload,
    hasLineageConflict,
    pages,
  };
}

export async function computeBookVersionHash(
  preview: Pick<
    LiveBookPreview,
    | "title"
    | "childName"
    | "coverTemplate"
    | "coverColorMode"
    | "dedicationNote"
    | "dedicationFrom"
    | "queuedPhotoCount"
    | "pages"
  >
): Promise<string> {
  const canonical = JSON.stringify({
    title: preview.title ?? null,
    childName: preview.childName ?? null,
    coverTemplate: preview.coverTemplate ?? null,
    coverColorMode: preview.coverColorMode ?? null,
    dedicationNote: preview.dedicationNote ?? null,
    dedicationFrom: preview.dedicationFrom ?? null,
    queuedPhotoCount: preview.queuedPhotoCount,
    pages: preview.pages.map(page => ({
      ordinal: page.ordinal,
      originalPageId: page.originalPageId,
      pageId: page.pageId,
      candidateId: page.candidateId,
      cleanArtifactId: page.cleanArtifactId,
    })),
  });
  return sha256Hex(canonical);
}
