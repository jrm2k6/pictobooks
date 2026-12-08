import { describe, expect, it } from "vitest";
import {
  formatTerminalReason,
  getPageCardStatus,
} from "./page-review-status.js";

describe("getPageCardStatus", () => {
  it("marks removed pages regardless of underlying state", () => {
    expect(
      getPageCardStatus({
        included: false,
        currentPage: { state: "approved", approvalSource: "human" },
      })
    ).toEqual({ label: "Removed", tone: "muted", dimThumbnail: true });
  });

  it("marks active pipeline states as pending with dimmed thumbnail", () => {
    for (const state of [
      "created",
      "analyzing",
      "generating",
      "print_qa",
      "style_qa",
      "repairing",
    ]) {
      expect(
        getPageCardStatus({ included: true, currentPage: { state } })
      ).toEqual({ label: "Making page…", tone: "pending", dimThumbnail: true });
    }
  });

  it("marks intake issues as needing a new photo", () => {
    for (const state of ["intake_needs_review", "intake_rejected"]) {
      expect(
        getPageCardStatus({ included: true, currentPage: { state } })
      ).toEqual({
        label: "Needs new photo",
        tone: "attention",
        dimThumbnail: true,
      });
    }
  });

  it("marks generation failures as needing retry", () => {
    for (const state of ["provider_failed", "budget_exhausted", "rejected"]) {
      expect(
        getPageCardStatus({ included: true, currentPage: { state } })
      ).toEqual({
        label: "Needs retry",
        tone: "attention",
        dimThumbnail: true,
      });
    }
  });

  it("marks human-approved pages as ready without dimming", () => {
    expect(
      getPageCardStatus({
        included: true,
        currentPage: { state: "approved", approvalSource: "human" },
      })
    ).toEqual({ label: "Approved", tone: "ready", dimThumbnail: false });
  });

  it("returns null for unconfirmed generated pages ready for review", () => {
    expect(
      getPageCardStatus({
        included: true,
        currentPage: { state: "needs_human_review", approvalSource: null },
      })
    ).toBeNull();
    expect(
      getPageCardStatus({
        included: true,
        currentPage: { state: "approved", approvalSource: "automatic" },
      })
    ).toBeNull();
  });
});

describe("formatTerminalReason", () => {
  it("maps known intake reason codes to friendly customer copy", () => {
    expect(formatTerminalReason("face_occluded")).toContain("face");
    expect(formatTerminalReason("too_dark")).toContain("dark");
    expect(formatTerminalReason("too_cluttered")).toContain("background");
    expect(formatTerminalReason("no_clear_subject")).toContain("subject");
  });

  it("returns null for empty reasons and preserves unknown strings", () => {
    expect(formatTerminalReason(null)).toBeNull();
    expect(formatTerminalReason("")).toBeNull();
    expect(formatTerminalReason("Custom message")).toBe("Custom message");
  });
});
