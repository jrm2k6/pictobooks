export const ACTIVE_PAGE_STATES = new Set([
  "created",
  "analyzing",
  "generating",
  "print_qa",
  "style_qa",
  "repairing",
]);

const TERMINAL_REASON_MESSAGES = {
  too_blurry:
    "This photo is a bit too blurry to trace cleanly. Try a sharper photo.",
  too_dark:
    "This photo is too dark to see the details clearly. Try a brighter photo.",
  too_cluttered:
    "The background is too busy to turn into clean coloring lines. Try a photo with a simpler background.",
  face_occluded:
    "Part of the face is covered or cut off. Try a photo where faces are clearly visible.",
  too_many_subjects:
    "There are too many people or objects in this photo for one coloring page. Try a photo with fewer subjects.",
  unsafe_content:
    "We couldn’t use this photo for a kids’ coloring book. Please choose a different photo.",
  low_resolution:
    "This photo’s resolution is too low for a crisp printed page. Try a higher-resolution photo.",
  no_clear_subject:
    "We couldn’t find a clear main subject in this photo. Try a closer photo of the people or scene you want to color.",
  generation_unsuitable:
    "This photo didn’t convert cleanly into a coloring page. Try a different photo.",
};

/**
 * Returns the badge/treatment metadata for a page card in the review grid,
 * or `null` when the page has a coloring candidate ready for review without
 * a special status overlay.
 *
 * @param {object} slot
 * @param {(key: string) => string} [t]
 */
export function getPageCardStatus(slot, t) {
  const tr = (key, fallback) => (typeof t === "function" ? t(key) : fallback);
  const page = slot.currentPage;
  if (slot.included === false) {
    return {
      label: tr("pageReview.card.statusRemoved", "Removed"),
      tone: "muted",
      dimThumbnail: true,
    };
  }
  if (ACTIVE_PAGE_STATES.has(page.state)) {
    return {
      label: tr("pageReview.card.statusMaking", "Making page…"),
      tone: "pending",
      dimThumbnail: true,
    };
  }
  if (
    page.state === "intake_needs_review" ||
    page.state === "intake_rejected"
  ) {
    return {
      label: tr("pageReview.card.statusReplacePhoto", "Replace photo"),
      tone: "attention",
      dimThumbnail: true,
    };
  }
  if (
    page.state === "provider_failed" ||
    page.state === "budget_exhausted" ||
    page.state === "rejected"
  ) {
    return {
      label: tr("pageReview.card.statusNeedsRetry", "Needs retry"),
      tone: "attention",
      dimThumbnail: true,
    };
  }
  if (page.state === "approved" && page.approvalSource === "human") {
    return {
      label: tr("pageReview.card.statusApproved", "Approved"),
      tone: "ready",
      dimThumbnail: false,
    };
  }
  return null;
}

/**
 * Translates a pipeline `terminalReason` code into customer-facing copy.
 *
 * @param {string | null | undefined} reason
 * @param {(key: string) => string} [t]
 */
export function formatTerminalReason(reason, t) {
  if (!reason) return null;
  if (Object.hasOwn(TERMINAL_REASON_MESSAGES, reason)) {
    return typeof t === "function"
      ? t(`pageReview.terminalReasons.${reason}`)
      : TERMINAL_REASON_MESSAGES[reason];
  }
  return reason;
}
