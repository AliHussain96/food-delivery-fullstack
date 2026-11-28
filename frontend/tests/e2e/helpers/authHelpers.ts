
import {
  expect,
  type Page,
} from "@playwright/test";

import {
  AUTH_COOKIE_NAME,
  BACKEND_URL,
  FRONTEND_URL,
  type TestUser,
} from "./testData";

// ======================================
// LOGIN THROUGH USER INTERFACE
// ======================================

export async function loginThroughUI(
  page: Page,
  user: TestUser,
): Promise<void> {
  await page.goto("/login");

  const form = page.locator("form");

  await form
    .getByLabel("Email Address")
    .fill(user.email);

  await form
    .getByLabel("Password")
    .fill(user.password);

  await form
    .getByRole("button", {
      name: "Login",
      exact: true,
    })
    .click();

  await expect(page).toHaveURL(
    `${FRONTEND_URL}/`,
  );

  await expect(
    page.getByText(`Hi, ${user.name}`, {
      exact: true,
    }).first(),
  ).toBeVisible();
}

// ======================================
// LOGIN THROUGH REAL BACKEND API
// ======================================

export async function loginThroughAPI(
  page: Page,
  user: TestUser,
): Promise<void> {
  const response = await page.request.post(
    `${BACKEND_URL}/api/auth/login`,
    {
      headers: {
        Origin: FRONTEND_URL,
      },

      data: {
        email: user.email,

        password: user.password,
      },
    },
  );

  expect(response.status()).toBe(200);

  const body = await response.json();

  expect(body.success).toBe(true);

  expect(body.data.role).toBe(user.role);

  expect(body.data.email).toBe(user.email);

  const cookies =
    await page.context().cookies();

  expect(
    cookies.some(
      (cookie) =>
        cookie.name === AUTH_COOKIE_NAME,
    ),
  ).toBe(true);
}

// ======================================
// VERIFY AUTHENTICATED SESSION
// ======================================

export async function expectAuthenticated(
  page: Page,
  user: TestUser,
): Promise<void> {
  const response = await page.request.get(
    `${BACKEND_URL}/api/auth/me`,
  );

  expect(response.status()).toBe(200);

  const body = await response.json();

  expect(body.success).toBe(true);

  expect(body.data.email).toBe(user.email);

  expect(body.data.role).toBe(user.role);

  expect(body.data).not.toHaveProperty(
    "password",
  );
}

// ======================================
// VERIFY GUEST SESSION
// ======================================

export async function expectUnauthenticated(
  page: Page,
): Promise<void> {
  const response = await page.request.get(
    `${BACKEND_URL}/api/auth/me`,
  );

  expect(response.status()).toBe(401);
}

// ======================================
// LOGOUT THROUGH USER INTERFACE
// ======================================

export async function logoutThroughUI(
  page: Page,
): Promise<void> {
  await page
    .getByRole("button", {
      name: "Logout",
      exact: true,
    })
    .first()
    .click();

  await expect(page).toHaveURL(
    `${FRONTEND_URL}/login`,
  );

  await expectUnauthenticated(page);

  const cookies =
    await page.context().cookies();

  expect(
    cookies.some(
      (cookie) =>
        cookie.name === AUTH_COOKIE_NAME,
    ),
  ).toBe(false);
}
