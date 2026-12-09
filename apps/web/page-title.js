export const APP_TITLE = "Pictobook";

/**
 * Format a screen title as "<Screen> · Pictobook", falling back to "Pictobook"
 * when no screen title is provided.
 *
 * @param {string | null | undefined} screenTitle
 * @returns {string}
 */
export function formatPageTitle(screenTitle) {
  const trimmed = typeof screenTitle === "string" ? screenTitle.trim() : "";
  if (!trimmed || trimmed === APP_TITLE) {
    return APP_TITLE;
  }
  return `${trimmed} · ${APP_TITLE}`;
}

/**
 * Resolve the document title from TanStack Router matches by picking the
 * deepest matched route that declares `staticData.title`.
 *
 * @param {Array<{ staticData?: { title?: string } }> | null | undefined} matches
 * @returns {string}
 */
export function resolveTitleFromMatches(matches) {
  if (!Array.isArray(matches)) {
    return APP_TITLE;
  }
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const title = matches[i]?.staticData?.title;
    if (typeof title === "string" && title.trim()) {
      return formatPageTitle(title);
    }
  }
  return APP_TITLE;
}
