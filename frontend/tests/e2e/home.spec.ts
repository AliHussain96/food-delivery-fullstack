
import {
  test,
  expect,
} from "@playwright/test";

const BACKEND_URL =
  "http://localhost:5100";

// ======================================
// BACKEND SMOKE TESTS
// ======================================

test.describe("FoodNest backend health", () => {
  test("should start the backend successfully", async ({
    request,
  }) => {
    const response = await request.get(
      `${BACKEND_URL}/`,
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.success).toBe(true);

    expect(body.message).toBe(
      "FoodNest Backend API is running successfully",
    );
  });

  test("should return a healthy API status", async ({
    request,
  }) => {
    const response = await request.get(
      `${BACKEND_URL}/api/health`,
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.success).toBe(true);

    expect(body.status).toBe("healthy");
  });

  test("should return the restaurant list", async ({
    request,
  }) => {
    const response = await request.get(
      `${BACKEND_URL}/api/restaurants`,
    );

    expect(response.ok()).toBe(true);

    const body = await response.json();

    expect(body.success).toBe(true);

    expect(Array.isArray(body.data))
      .toBe(true);
  });

  test("should reject unauthenticated profile access", async ({
    request,
  }) => {
    const response = await request.get(
      `${BACKEND_URL}/api/auth/me`,
    );

    expect(response.status()).toBe(401);
  });
});

// ======================================
// FRONTEND SMOKE TESTS
// ======================================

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

  test("should display FoodNest branding", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("link", {
        name: /Food\s*Nest/i,
      }).first(),
    ).toBeVisible();
  });

  test("should load the restaurants page", async ({
    page,
  }) => {
    const response = await page.goto(
      "/restaurants",
    );

    expect(response?.ok()).toBe(true);

    await expect(
      page.locator("body"),
    ).toBeVisible();

    await expect(page).toHaveURL(
      /\/restaurants/,
    );
  });

  test("should load the login page", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(
      page.getByRole("heading", {
        name: "Welcome Back!",
      }),
    ).toBeVisible();

    await expect(
      page.getByLabel("Email Address"),
    ).toBeVisible();

    await expect(
      page.getByLabel("Password"),
    ).toBeVisible();
  });

  test("should load the registration page", async ({
    page,
  }) => {
    await page.goto("/register");

    await expect(
      page.getByRole("heading", {
        name: "Create Account",
      }),
    ).toBeVisible();

    await expect(
      page.getByLabel("Full Name"),
    ).toBeVisible();
  });

  test("should return 404 for an unknown page", async ({
    page,
  }) => {
    const response = await page.goto(
      "/invalid-e2e-test-route",
    );

    expect(response?.status()).toBe(404);
  });
});
