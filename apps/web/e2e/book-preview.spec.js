import { expect, test } from "@playwright/test";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  createEphemeralClerkTestUser,
  deleteClerkTestUser,
} from "./helpers/e2e-helpers.js";

const canCreateEphemeralClerkUsers = (
  process.env.CLERK_SECRET_KEY ?? ""
).startsWith("sk_test_");

test.describe("book preview", () => {
  test.skip(
    !canCreateEphemeralClerkUsers,
    "Set CLERK_SECRET_KEY (sk_test_*) to run authenticated flow tests"
  );

  let testUser = null;

  test.beforeAll(async () => {
    testUser = await createEphemeralClerkTestUser();
  });

  test.afterAll(async () => {
    if (testUser) {
      await deleteClerkTestUser(testUser.userId);
    }
  });

  test.beforeEach(async ({ page }) => {
    await setupClerkTestingToken({ page });
    await page.goto("/");
    await clerk.signIn({
      page,
      emailAddress: testUser.emailAddress,
    });
    await page.goto("/books");
  });

  test.afterEach(async ({ page }) => {
    await clerk.signOut({ page });
  });

  test("renders the preview heading and a back-to-review link", async ({
    page,
  }) => {
    await page.route(
      /\/v1\/books\/test-book-id\/runs(?:\?.*)?$/,
      async route => {
        await route.fulfill({ json: { runs: [] } });
      }
    );
    await page.route(
      "**/v1/books/test-book-id/runs/test-run-id",
      async route => {
        await route.fulfill({
          json: {
            bookId: "test-book-id",
            runId: "test-run-id",
            status: "completed",
            pages: [],
          },
        });
      }
    );

    await page.goto("/books/new/preview?bookId=test-book-id&runId=test-run-id");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /back to page review/i })
    ).toBeVisible();
  });
});
