import { describe, expect, it, vi } from "vitest";
import {
  createClerkRouterNavigators,
  toSameOriginHref,
} from "./clerk-navigation.js";

const ORIGIN = "https://studio.pictobook.app";

describe("toSameOriginHref", () => {
  it("preserves relative paths, query strings, and hashes", () => {
    expect(toSameOriginHref("/sign-in/factor-one", ORIGIN)).toBe(
      "/sign-in/factor-one"
    );
    expect(
      toSameOriginHref("/sign-in/factor-one?redirect_url=%2Fbooks#code", ORIGIN)
    ).toBe("/sign-in/factor-one?redirect_url=%2Fbooks#code");
  });

  it("strips the origin from same-origin absolute URLs", () => {
    expect(
      toSameOriginHref(
        "https://studio.pictobook.app/sign-in/factor-one",
        ORIGIN
      )
    ).toBe("/sign-in/factor-one");
  });

  it("returns null for cross-origin URLs", () => {
    expect(
      toSameOriginHref("https://accounts.google.com/o/oauth2/auth", ORIGIN)
    ).toBeNull();
    expect(toSameOriginHref("https://pictobook.app/", ORIGIN)).toBeNull();
  });

  it("returns null for empty or non-string targets", () => {
    expect(toSameOriginHref("", ORIGIN)).toBeNull();
    expect(toSameOriginHref("   ", ORIGIN)).toBeNull();
    expect(toSameOriginHref(null, ORIGIN)).toBeNull();
  });
});

describe("createClerkRouterNavigators", () => {
  it("uses TanStack Router navigate for same-origin push and replace", () => {
    const router = { navigate: vi.fn() };
    const loc = { origin: ORIGIN, assign: vi.fn(), replace: vi.fn() };
    const { routerPush, routerReplace } = createClerkRouterNavigators(
      router,
      loc
    );

    routerPush("https://studio.pictobook.app/sign-in/factor-one");
    expect(router.navigate).toHaveBeenCalledWith({
      href: "/sign-in/factor-one",
    });
    expect(loc.assign).not.toHaveBeenCalled();

    routerReplace("/books");
    expect(router.navigate).toHaveBeenCalledWith({
      href: "/books",
      replace: true,
    });
    expect(loc.replace).not.toHaveBeenCalled();
  });

  it("falls back to window.location for cross-origin URLs", () => {
    const router = { navigate: vi.fn() };
    const loc = { origin: ORIGIN, assign: vi.fn(), replace: vi.fn() };
    const { routerPush, routerReplace } = createClerkRouterNavigators(
      router,
      loc
    );

    routerPush("https://accounts.google.com/o/oauth2/auth");
    expect(loc.assign).toHaveBeenCalledWith(
      "https://accounts.google.com/o/oauth2/auth"
    );
    expect(router.navigate).not.toHaveBeenCalled();

    routerReplace("https://accounts.clerk.dev/sign-in");
    expect(loc.replace).toHaveBeenCalledWith(
      "https://accounts.clerk.dev/sign-in"
    );
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
