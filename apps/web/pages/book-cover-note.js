export const DEFAULT_COVER_TITLE = "My Coloring Book";

export const BOOK_TEXT_LIMITS = {
  title: 80,
  childName: 40,
  dedicationNote: 300,
  dedicationFrom: 60,
};

/**
 * Builds editable form state from the API's book metadata.
 * @param {object | null | undefined} book
 */
export function initialBookForm(book) {
  return {
    title: book?.title ?? "",
    childName: book?.childName ?? "",
    coverPageId: book?.coverPageId ?? null,
    dedicationNote: book?.dedicationNote ?? "",
    dedicationFrom: book?.dedicationFrom ?? "",
  };
}

/**
 * Resolves which included slot should appear on the cover, matching the
 * backend PDF fallback rule: coverPageId if included, otherwise first slot.
 * @param {Array<object>} slots
 * @param {string | null | undefined} coverPageId
 */
export function resolveCoverSlot(slots, coverPageId) {
  if (!slots?.length) return null;
  if (coverPageId) {
    const matched = slots.find(
      slot =>
        slot.originalPageId === coverPageId ||
        slot.currentPage?.pageId === coverPageId
    );
    if (matched) return matched;
  }
  return slots[0];
}

function normalizeField(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Converts form state into the PATCH /v1/books/:bookId payload.
 * Empty strings become null so cleared fields are persisted as NULL.
 */
export function buildBookUpdatePayload(form) {
  return {
    title: normalizeField(form.title),
    childName: normalizeField(form.childName),
    coverPageId: form.coverPageId ? String(form.coverPageId) : null,
    dedicationNote: normalizeField(form.dedicationNote),
    dedicationFrom: normalizeField(form.dedicationFrom),
  };
}

/**
 * Returns true if the editable form differs from the last saved book metadata.
 */
export function hasBookFormChanges(form, book) {
  const next = buildBookUpdatePayload(form);
  const saved = {
    title: normalizeField(book?.title ?? null),
    childName: normalizeField(book?.childName ?? null),
    coverPageId: book?.coverPageId ?? null,
    dedicationNote: normalizeField(book?.dedicationNote ?? null),
    dedicationFrom: normalizeField(book?.dedicationFrom ?? null),
  };
  return (
    next.title !== saved.title ||
    next.childName !== saved.childName ||
    next.coverPageId !== saved.coverPageId ||
    next.dedicationNote !== saved.dedicationNote ||
    next.dedicationFrom !== saved.dedicationFrom
  );
}
