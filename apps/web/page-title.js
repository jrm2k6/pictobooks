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
 * deepest matched route that declares `staticData.titleKey` (translated via
 * `translate` when provided) or `staticData.title`.
 *
 * @param {Array<{ staticData?: { title?: string, titleKey?: string } }> | null | undefined} matches
 * @param {(key: string) => string} [translate]
 * @returns {string}
 */
export function resolveTitleFromMatches(matches, translate) {
  if (!Array.isArray(matches)) {
    return APP_TITLE;
  }
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const staticData = matches[i]?.staticData;
    const titleKey = staticData?.titleKey;
    if (
      typeof translate === "function" &&
      typeof titleKey === "string" &&
      titleKey.trim()
    ) {
      const translated = translate(titleKey);
      if (typeof translated === "string" && translated.trim()) {
        return formatPageTitle(translated);
      }
    }
    const title = staticData?.title;
    if (typeof title === "string" && title.trim()) {
      return formatPageTitle(title);
    }
  }
  return APP_TITLE;
}
