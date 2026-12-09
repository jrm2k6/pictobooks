export function reconcilePageSlots({ primaryRun, otherRuns }) {
  const liveRuns = otherRuns.filter(run => !run.uploadExpired);

  const byTarget = new Map();
  for (const run of liveRuns) {
    const page = run.pages[0];
    if (!page?.replacesPageId) continue;
    const list = byTarget.get(page.replacesPageId) ?? [];
    list.push({ run, page });
    byTarget.set(page.replacesPageId, list);
  }

  const resolve = pageId => {
    const candidates = byTarget.get(pageId);
    if (!candidates?.length) return null;
    return candidates.reduce((latest, candidate) =>
      new Date(candidate.run.createdAt) > new Date(latest.run.createdAt)
        ? candidate
        : latest
    );
  };

  const additionRuns = liveRuns
    .filter(
      run =>
        run.runKind === "page_addition" &&
        (!run.parentRunId || run.parentRunId === primaryRun.runId)
    )
    .sort((left, right) => {
      const timeDiff =
        new Date(left.createdAt).getTime() -
        new Date(right.createdAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return String(left.runId).localeCompare(String(right.runId));
    });

  const rootSlots = [
    ...primaryRun.pages.map(page => ({ run: primaryRun, page })),
    ...additionRuns.flatMap(run => run.pages.map(page => ({ run, page }))),
  ];

  const slots = rootSlots.map(({ run: rootRun, page: originalPage }) => {
    let current = { run: rootRun, page: originalPage };
    for (
      let next = resolve(current.page.pageId);
      next;
      next = resolve(current.page.pageId)
    ) {
      current = next;
    }
    // Looked up from whichever run/page the slot *currently* resolves to,
    // not the original primary page — a photo replacement's new photo has
    // a genuinely different sourceArtifactId than what it replaced.
    const sourceArtifactId =
      current.run.photos?.find(p => p.photoId === current.page.photoId)
        ?.sourceArtifactId ?? null;
    return {
      originalPageId: originalPage.pageId,
      included: originalPage.included !== false,
      currentRunId: current.run.runId,
      currentPageId: current.page.pageId,
      currentPage: current.page,
      sourceArtifactId,
    };
  });

  return {
    slots,
    regenerationsUsed: liveRuns.filter(
      r => r.regenerationKind === "candidate_regeneration"
    ).length,
    replacementsUsed: liveRuns.filter(
      r => r.regenerationKind === "photo_replacement"
    ).length,
  };
}

export function includedPageSlots(slots) {
  return slots.filter(slot => slot.included !== false);
}

export function canContinueReview(slots) {
  const includedSlots = includedPageSlots(slots);
  return (
    includedSlots.length > 0 &&
    includedSlots.every(
      slot =>
        slot.currentPage.state === "approved" &&
        slot.currentPage.approvalSource === "human"
    )
  );
}
