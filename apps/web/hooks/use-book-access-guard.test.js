import { describe, it, expect } from "vitest";
import { ApiError, UnauthorizedError } from "../api-client.js";
import {
  isInaccessibleBookError,
  shouldRetryBookQuery,
} from "./use-book-access-guard.js";

describe("isInaccessibleBookError", () => {
  it("returns true for 404 book_not_found and run_not_found errors", () => {
    expect(
      isInaccessibleBookError(
        new ApiError(404, "book_not_found", undefined, "book_not_found")
      )
    ).toBe(true);
    expect(
      isInaccessibleBookError(
        new ApiError(404, "run_not_found", undefined, "run_not_found")
      )
    ).toBe(true);
    expect(isInaccessibleBookError(new ApiError(404, "Not Found"))).toBe(true);
  });

  it("returns true for 400 invalid_identifier errors", () => {
    expect(
      isInaccessibleBookError(
        new ApiError(400, "invalid_identifier", undefined, "invalid_identifier")
      )
    ).toBe(true);
    expect(
      isInaccessibleBookError(new ApiError(400, "invalid_identifier"))
    ).toBe(true);
  });

  it("returns false for other 400 errors", () => {
    expect(
      isInaccessibleBookError(
        new ApiError(
          400,
          "invalid_photo_count",
          undefined,
          "invalid_photo_count"
        )
      )
    ).toBe(false);
  });

  it("returns true for generic 403 ownership errors but false for alpha/limit/admin 403s", () => {
    expect(
      isInaccessibleBookError(
        new ApiError(403, "forbidden", undefined, "forbidden")
      )
    ).toBe(true);
    expect(
      isInaccessibleBookError(
        new ApiError(
          403,
          "alpha_access_required",
          undefined,
          "alpha_access_required"
        )
      )
    ).toBe(false);
    expect(
      isInaccessibleBookError(
        new ApiError(403, "book_limit_reached", undefined, "book_limit_reached")
      )
    ).toBe(false);
    expect(
      isInaccessibleBookError(
        new ApiError(
          403,
          "admin_access_required",
          undefined,
          "admin_access_required"
        )
      )
    ).toBe(false);
  });

  it("returns false for 401, 5xx, network errors, and nullish values", () => {
    expect(isInaccessibleBookError(new UnauthorizedError())).toBe(false);
    expect(isInaccessibleBookError(new ApiError(500, "internal_error"))).toBe(
      false
    );
    expect(isInaccessibleBookError(new TypeError("Failed to fetch"))).toBe(
      false
    );
    expect(isInaccessibleBookError(null)).toBe(false);
    expect(isInaccessibleBookError(undefined)).toBe(false);
  });
});

describe("shouldRetryBookQuery", () => {
  it("does not retry 401 or inaccessible book errors", () => {
    expect(shouldRetryBookQuery(0, new UnauthorizedError())).toBe(false);
    expect(
      shouldRetryBookQuery(
        0,
        new ApiError(404, "book_not_found", undefined, "book_not_found")
      )
    ).toBe(false);
    expect(
      shouldRetryBookQuery(
        0,
        new ApiError(404, "run_not_found", undefined, "run_not_found")
      )
    ).toBe(false);
    expect(
      shouldRetryBookQuery(
        0,
        new ApiError(400, "invalid_identifier", undefined, "invalid_identifier")
      )
    ).toBe(false);
  });

  it("retries transient errors up to 3 times", () => {
    const serverErr = new ApiError(500, "internal_error");
    expect(shouldRetryBookQuery(0, serverErr)).toBe(true);
    expect(shouldRetryBookQuery(2, serverErr)).toBe(true);
    expect(shouldRetryBookQuery(3, serverErr)).toBe(false);

    const networkErr = new TypeError("Failed to fetch");
    expect(shouldRetryBookQuery(0, networkErr)).toBe(true);
    expect(shouldRetryBookQuery(3, networkErr)).toBe(false);
  });
});
