import { describe, it, expect } from "vitest";
import { ApiError } from "../api-client.js";
import {
  isPhotoOrderLockedError,
  resolveOrderPageRedirect,
} from "./order-pages-redirect.js";

describe("isPhotoOrderLockedError", () => {
  it("matches 409 ApiError with code photo_order_locked", () => {
    const err = new ApiError(
      409,
      "photo_order_locked",
      undefined,
      "photo_order_locked"
    );
    expect(isPhotoOrderLockedError(err)).toBe(true);
  });

  it("matches 409 error whose message is photo_order_locked even without code", () => {
    const err = new ApiError(409, "photo_order_locked");
    expect(isPhotoOrderLockedError(err)).toBe(true);
  });

  it("ignores other 409 errors", () => {
    const err = new ApiError(
      409,
      "upload_missing",
      undefined,
      "upload_missing"
    );
    expect(isPhotoOrderLockedError(err)).toBe(false);
  });

  it("ignores non-409 errors and non-objects", () => {
    expect(
      isPhotoOrderLockedError(
        new ApiError(400, "photo_order_locked", undefined, "photo_order_locked")
      )
    ).toBe(false);
    expect(isPhotoOrderLockedError(new Error("network failed"))).toBe(false);
    expect(isPhotoOrderLockedError(null)).toBe(false);
    expect(isPhotoOrderLockedError(undefined)).toBe(false);
  });
});

describe("resolveOrderPageRedirect", () => {
  const bookId = "book-123";
  const runId = "run-456";

  it("stays on the order page when run is created or missing", () => {
    expect(resolveOrderPageRedirect(null, bookId, runId)).toBeNull();
    expect(resolveOrderPageRedirect(undefined, bookId, runId)).toBeNull();
    expect(
      resolveOrderPageRedirect({ status: "created" }, bookId, runId)
    ).toBeNull();
    expect(
      resolveOrderPageRedirect({ status: "running" }, null, runId)
    ).toBeNull();
    expect(
      resolveOrderPageRedirect({ status: "running" }, bookId, null)
    ).toBeNull();
  });

  it("redirects running, failed, and cancelled runs to /books/new/creating", () => {
    for (const status of ["running", "failed", "cancelled"]) {
      expect(resolveOrderPageRedirect({ status }, bookId, runId)).toEqual({
        to: "/books/new/creating",
        search: { bookId, runId },
      });
    }
  });

  it("redirects completed and partially_completed runs to /books/new/pages", () => {
    for (const status of ["completed", "partially_completed"]) {
      expect(resolveOrderPageRedirect({ status }, bookId, runId)).toEqual({
        to: "/books/new/pages",
        search: { bookId, runId },
      });
    }
  });

  it("uses parentRunId when redirecting a completed remainder run", () => {
    expect(
      resolveOrderPageRedirect(
        { status: "completed", parentRunId: "run-primary" },
        bookId,
        runId
      )
    ).toEqual({
      to: "/books/new/pages",
      search: { bookId, runId: "run-primary" },
    });
  });
});
