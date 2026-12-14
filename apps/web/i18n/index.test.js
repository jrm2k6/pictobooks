import { afterEach, describe, expect, it } from "vitest";
import i18n, { getActiveLocale, marketingUrl, setAppLocale } from "./index.js";
import { en } from "./en.js";
import { fr } from "./fr.js";
import { COVER_TEMPLATE_IDS } from "@pictobook/shared/covers";
import { formatApiError, formatBookLimitNote } from "../alpha-limits.js";
import { resolveBookDestination } from "../book-resume.js";
import { getStylePackOptions } from "../style-packs.js";
import { computeRunProgress } from "../pages/processing-progress.js";
import {
  formatTerminalReason,
  getPageCardStatus,
} from "../pages/page-review-status.js";
import { getDefaultCoverTitle } from "../pages/book-cover-note.js";

function collectKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

describe("apps/web i18n", () => {
  afterEach(() => {
    setAppLocale("en");
  });

  it("keeps EN and FR translation dictionaries in 1-to-1 key parity", () => {
    expect(collectKeys(fr)).toEqual(collectKeys(en));
  });

  it("translates every shared cover template id in both EN and FR", () => {
    for (const id of COVER_TEMPLATE_IDS) {
      expect(en.coverTemplates[id]?.name).toBeTruthy();
      expect(en.coverTemplates[id]?.tagline).toBeTruthy();
      expect(fr.coverTemplates[id]?.name).toBeTruthy();
      expect(fr.coverTemplates[id]?.tagline).toBeTruthy();
    }
  });

  it("switches active locale via setAppLocale and builds localized marketing URLs", () => {
    setAppLocale("fr");
    expect(getActiveLocale()).toBe("fr");
    expect(marketingUrl("/")).toBe("https://pictobook.app/fr");
    expect(marketingUrl("/legal/privacy-policy")).toBe(
      "https://pictobook.app/fr/legal/privacy-policy"
    );

    setAppLocale("en");
    expect(getActiveLocale()).toBe("en");
    expect(marketingUrl("/")).toBe("https://pictobook.app/");
    expect(marketingUrl("/legal/terms-of-service")).toBe(
      "https://pictobook.app/legal/terms-of-service"
    );
  });

  it("translates customer helper modules when passed French t()", () => {
    const tFr = i18n.getFixedT("fr");

    expect(
      formatApiError({ code: "invalid_photo_count" }, { t: tFr })
    ).toContain("photos");
    expect(formatBookLimitNote(1, tFr)).toContain("1 livre gratuit");
    expect(getStylePackOptions(tFr).map(o => o.label)).toEqual([
      "Maternelle",
      "Primaire",
    ]);
    expect(getDefaultCoverTitle(tFr)).toBe("Mon livre de coloriage");

    const dest = resolveBookDestination(
      {
        bookId: "b1",
        latestRun: {
          runId: "r1",
          status: "completed",
          reviewComplete: true,
        },
      },
      { t: tFr }
    );
    expect(dest.statusLabel).toBe("Aperçu prêt");
    expect(dest.actionLabel).toBe("Voir l’aperçu →");

    const progress = computeRunProgress(
      {
        status: "running",
        totalPageCount: 2,
        pages: [
          { pageId: "p1", state: "generating" },
          { pageId: "p2", state: "created" },
        ],
      },
      tFr
    );
    expect(progress.pages[0].label).toBe("Dessin en cours…");
    expect(progress.pages[1].label).toBe("En attente");
    expect(progress.summaryText).toContain("Création de 1 page en cours");

    expect(
      getPageCardStatus(
        {
          included: true,
          currentPage: { state: "approved", approvalSource: "human" },
        },
        tFr
      )
    ).toEqual({ label: "Validée", tone: "ready", dimThumbnail: false });
    expect(formatTerminalReason("too_dark", tFr)).toContain("sombre");
  });
});
