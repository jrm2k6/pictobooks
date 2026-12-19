import { expect, test } from "@playwright/test";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  createEphemeralClerkTestUser,
  deleteClerkTestUser,
} from "./helpers/e2e-helpers.js";

const canCreateEphemeralClerkUsers = (
  process.env.CLERK_SECRET_KEY ?? ""
).startsWith("sk_test_");

test.describe("page review", () => {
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
    await page.goto("/books");
  });

  test.afterEach(async ({ page }) => {
    await clerk.signOut({ page });
  });

  test("renders the review grid heading", async ({ page }) => {
    await page.goto("/books/new/pages?bookId=test-book-id&runId=test-run-id");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("does not use the wizard step chrome", async ({ page }) => {
    await page.goto("/books/new/pages?bookId=test-book-id&runId=test-run-id");
    await expect(page.getByText(/Step \d of \d/)).toHaveCount(0);
  });
});
