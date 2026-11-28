import {
  test,
  expect,
} from "@playwright/test";

test.describe("FoodNest homepage", () => {
  test("should load the homepage successfully", async ({
    page,
  }) => {
    const response = await page.goto("/");

    expect(response).not.toBeNull();

    expect(response?.ok()).toBe(true);

    await expect(
      page.locator("body"),
    ).toBeVisible();
  });
});
