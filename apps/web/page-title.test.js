import { describe, expect, it } from "vitest";
import {
  APP_TITLE,
  formatPageTitle,
  resolveTitleFromMatches,
} from "./page-title.js";

describe("formatPageTitle", () => {
  it("formats a screen title with the app name", () => {
    expect(formatPageTitle("Your bookshelf")).toBe(
      "Your bookshelf · Pictobook"
    );
  });

  it("trims whitespace around the screen title", () => {
    expect(formatPageTitle("  Review pages  ")).toBe(
      "Review pages · Pictobook"
    );
  });

  it("falls back to the app title when empty or missing", () => {
    expect(formatPageTitle("")).toBe(APP_TITLE);
    expect(formatPageTitle("   ")).toBe(APP_TITLE);
    expect(formatPageTitle(null)).toBe(APP_TITLE);
    expect(formatPageTitle(undefined)).toBe(APP_TITLE);
  });

  it("does not duplicate the app title", () => {
    expect(formatPageTitle(APP_TITLE)).toBe(APP_TITLE);
  });
});

describe("resolveTitleFromMatches", () => {
  it("picks the deepest matched route title", () => {
    const matches = [
      { staticData: {} },
      { staticData: { title: "Sign in" } },
      { staticData: { title: "Verify email" } },
    ];
    expect(resolveTitleFromMatches(matches)).toBe("Verify email · Pictobook");
  });

  it("inherits a parent route title when child routes omit staticData.title", () => {
    const matches = [
      { staticData: {} },
      { staticData: { title: "Sign in" } },
      { staticData: {} },
    ];
    expect(resolveTitleFromMatches(matches)).toBe("Sign in · Pictobook");
  });

  it("falls back to the app title when no route sets a title", () => {
    expect(resolveTitleFromMatches([{ staticData: {} }])).toBe(APP_TITLE);
    expect(resolveTitleFromMatches([])).toBe(APP_TITLE);
    expect(resolveTitleFromMatches(null)).toBe(APP_TITLE);
  });

  it("translates staticData.titleKey when a translate function is provided", () => {
    const matches = [
      { staticData: {} },
      { staticData: { titleKey: "pageTitles.books", title: "Your bookshelf" } },
    ];
    const translate = key =>
      key === "pageTitles.books" ? "Votre bibliothèque" : key;
    expect(resolveTitleFromMatches(matches, translate)).toBe(
      "Votre bibliothèque · Pictobook"
    );
    expect(resolveTitleFromMatches(matches)).toBe("Your bookshelf · Pictobook");
  });
});
