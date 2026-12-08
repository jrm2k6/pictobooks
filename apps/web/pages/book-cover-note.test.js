import { describe, expect, it } from "vitest";
import {
  buildBookUpdatePayload,
  hasBookFormChanges,
  initialBookForm,
  resolveCoverSlot,
} from "./book-cover-note.js";

const slots = [
  {
    originalPageId: "page-1",
    currentPage: { pageId: "page-1-regen" },
  },
  {
    originalPageId: "page-2",
    currentPage: { pageId: "page-2" },
  },
];

describe("book-cover-note helpers", () => {
  it("hydrates form state from book metadata with empty string defaults", () => {
    expect(initialBookForm(null)).toEqual({
      title: "",
      childName: "",
      coverPageId: null,
      dedicationNote: "",
      dedicationFrom: "",
    });
    expect(
      initialBookForm({
        title: "Beach Days",
        childName: "Lily",
        coverPageId: "page-2",
        dedicationNote: "Happy birthday!",
        dedicationFrom: "Mom",
      })
    ).toEqual({
      title: "Beach Days",
      childName: "Lily",
      coverPageId: "page-2",
      dedicationNote: "Happy birthday!",
      dedicationFrom: "Mom",
    });
  });

  it("resolves cover slot by originalPageId or currentPageId and falls back to first slot", () => {
    expect(resolveCoverSlot(slots, "page-2")).toBe(slots[1]);
    expect(resolveCoverSlot(slots, "page-1-regen")).toBe(slots[0]);
    expect(resolveCoverSlot(slots, "excluded-page")).toBe(slots[0]);
    expect(resolveCoverSlot(slots, null)).toBe(slots[0]);
    expect(resolveCoverSlot([], "page-1")).toBeNull();
  });

  it("builds PATCH payload with trimmed values and null for cleared fields", () => {
    expect(
      buildBookUpdatePayload({
        title: "  Summer Days  ",
        childName: "   ",
        coverPageId: "page-2",
        dedicationNote: "  Love you!  ",
        dedicationFrom: "",
      })
    ).toEqual({
      title: "Summer Days",
      childName: null,
      coverPageId: "page-2",
      dedicationNote: "Love you!",
      dedicationFrom: null,
    });
  });

  it("detects unsaved changes accurately", () => {
    const savedBook = {
      title: "Summer Days",
      childName: "Lily",
      coverPageId: "page-1",
      dedicationNote: "Happy birthday!",
      dedicationFrom: "Mom",
    };
    const unchanged = initialBookForm(savedBook);
    expect(hasBookFormChanges(unchanged, savedBook)).toBe(false);
    expect(
      hasBookFormChanges({ ...unchanged, title: "  Summer Days  " }, savedBook)
    ).toBe(false);
    expect(
      hasBookFormChanges({ ...unchanged, coverPageId: "page-2" }, savedBook)
    ).toBe(true);
    expect(
      hasBookFormChanges({ ...unchanged, dedicationNote: "" }, savedBook)
    ).toBe(true);
  });
});
