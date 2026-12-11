import {
  ApiProblem,
  MAX_PHOTOS_PER_RUN,
  MIN_PHOTOS,
  PREVIEW_PAGE_COUNT,
} from "./pipelineApi.js";

/**
 * Persists the customer's chosen source-photo order before generation starts.
 * The caller is responsible for wrapping this operation in the API's
 * idempotency helper and translating ApiProblem into the shared HTTP format.
 */
export const updatePhotoOrder = async (
  database: D1Database,
  ownerId: string,
  bookId: string,
  runId: string,
  orderedPhotoIds: string[],
  now: string,
  minPhotos = MIN_PHOTOS,
  maxPhotos = MAX_PHOTOS_PER_RUN
): Promise<{ runId: string; photoIds: string[] }> => {
  const run = await database
    .prepare(
      `SELECT r.status FROM book_runs r
       JOIN books b ON b.book_id = r.book_id
       WHERE r.run_id = ? AND r.book_id = ? AND b.owner_id = ?`
    )
    .bind(runId, bookId, ownerId)
    .first<{ status: string }>();
  if (!run) throw new ApiProblem(404, "run_not_found");
  if (run.status !== "created") {
    throw new ApiProblem(409, "photo_order_locked");
  }

  const result = await database
    .prepare("SELECT photo_id FROM photos WHERE run_id = ? ORDER BY ordinal")
    .bind(runId)
    .all<{ photo_id: string }>();
  const existing = result.results.map(row => row.photo_id);
  const requested = new Set(orderedPhotoIds);
  if (
    orderedPhotoIds.length < minPhotos ||
    orderedPhotoIds.length > maxPhotos ||
    orderedPhotoIds.length !== existing.length ||
    requested.size !== orderedPhotoIds.length ||
    existing.some(photoId => !requested.has(photoId))
  ) {
    throw new ApiProblem(400, "invalid_photo_order");
  }

  // Move ordinals above the current range first to avoid collisions on the
  // UNIQUE(run_id, ordinal) constraint while retaining positive ordinals.
  const offset = existing.length;
  const statements: D1PreparedStatement[] = existing.map(photoId =>
    database
      .prepare(
        "UPDATE photos SET ordinal = ordinal + ? WHERE run_id = ? AND photo_id = ?"
      )
      .bind(offset, runId, photoId)
  );
  orderedPhotoIds.forEach((photoId, index) => {
    statements.push(
      database
        .prepare(
          "UPDATE photos SET ordinal = ? WHERE run_id = ? AND photo_id = ?"
        )
        .bind(index + 1, runId, photoId)
    );
  });

  // If this run has more photos than the free preview cap, keep the preview
  // pages attached to whichever photos are now in slots 1..PREVIEW_PAGE_COUNT.
  if (orderedPhotoIds.length > PREVIEW_PAGE_COUNT) {
    const pagesResult = await database
      .prepare(
        "SELECT page_id, photo_id FROM pages WHERE run_id = ? ORDER BY page_id"
      )
      .bind(runId)
      .all<{ page_id: string; photo_id: string }>();
    const desiredPreviewIds = orderedPhotoIds.slice(0, PREVIEW_PAGE_COUNT);
    const desiredSet = new Set(desiredPreviewIds);
    const currentPagePhotoIds = new Set(
      pagesResult.results.map(p => p.photo_id)
    );
    const stalePages = pagesResult.results.filter(
      p => !desiredSet.has(p.photo_id)
    );
    const missingPhotoIds = desiredPreviewIds.filter(
      id => !currentPagePhotoIds.has(id)
    );
    const swapCount = Math.min(stalePages.length, missingPhotoIds.length);
    for (let index = 0; index < swapCount; index += 1) {
      statements.push(
        database
          .prepare(
            "UPDATE pages SET photo_id = ?, updated_at = ? WHERE page_id = ?"
          )
          .bind(missingPhotoIds[index]!, now, stalePages[index]!.page_id)
      );
    }
  }

  // Touch the parent book timestamp as part of the same batch for list sorting.
  statements.push(
    database
      .prepare(
        "UPDATE books SET updated_at = ? WHERE book_id = ? AND owner_id = ?"
      )
      .bind(now, bookId, ownerId)
  );
  await database.batch(statements);

  return { runId, photoIds: orderedPhotoIds };
};
