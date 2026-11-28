
import {
  test,
  expect,
} from "@playwright/test";

import { randomUUID } from "node:crypto";

import {
  AUTH_COOKIE_NAME,
  BACKEND_URL,
  FRONTEND_URL,
  TEST_PASSWORD,
  TEST_USERS,
} from "./helpers/testData";

import {
  loginThroughUI,
  loginThroughAPI,
  logoutThroughUI,
  expectAuthenticated,
  expectUnauthenticated,
} from "./helpers/authHelpers";

// ======================================
// REGISTRATION
// ======================================

test.describe("Customer registration", () => {
  test("should register a new customer", async ({
    page,
  }) => {
    const email =
      `e2e-${randomUUID()}@foodnest.example`;

    await page.goto("/register");

    const form = page.locator("form");

    await form
      .getByLabel("Full Name")
      .fill("New E2E Customer");

    await form
      .getByLabel("Email Address")
      .fill(email);

    await form
      .getByLabel("Password")
      .fill(TEST_PASSWORD);

    const responsePromise =
      page.waitForResponse(
        (response) =>
          response.url() ===
            `${BACKEND_URL}/api/auth/register` &&
          response.request().method() ===
            "POST",
      );

    await form
      .getByRole("button", {
        name: "Register",
        exact: true,
      })
      .click();

    const response = await responsePromise;

    expect(response.status()).toBe(201);

    const body = await response.json();

    expect(body.success).toBe(true);

    expect(body.data.email).toBe(email);

    expect(body.data.role).toBe("customer");

    expect(body.data).not.toHaveProperty(
      "password",
    );

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );

    // Current backend sets a cookie
    // immediately after registration.

    await expectAuthenticated(page, {
      name: "New E2E Customer",
      email,
      password: TEST_PASSWORD,
      role: "customer",
    });
  });

  test("should reject duplicate registration", async ({
    page,
  }) => {
    await page.goto("/register");

    const form = page.locator("form");

    await form
      .getByLabel("Full Name")
      .fill("Duplicate Customer");

    await form
      .getByLabel("Email Address")
      .fill(TEST_USERS.customer.email);

    await form
      .getByLabel("Password")
      .fill(TEST_PASSWORD);

    await form
      .getByRole("button", {
        name: "Register",
        exact: true,
      })
      .click();

    await expect(
      form.getByRole("alert"),
    ).toHaveText(
      "Email already registered",
    );

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/register`,
    );

    await expectUnauthenticated(page);
  });

  test("should require registration fields", async ({
    page,
  }) => {
    await page.goto("/register");

    const form = page.locator("form");

    await form
      .getByRole("button", {
        name: "Register",
        exact: true,
      })
      .click();

    await expect(
      form.getByLabel("Full Name"),
    ).toBeFocused();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/register`,
    );
  });

  test("should reject an invalid email format", async ({
    page,
  }) => {
    await page.goto("/register");

    const form = page.locator("form");

    await form
      .getByLabel("Full Name")
      .fill("Invalid Email Customer");

    const emailInput =
      form.getByLabel("Email Address");

    await emailInput.fill("invalid-email");

    await form
      .getByLabel("Password")
      .fill(TEST_PASSWORD);

    await form
      .getByRole("button", {
        name: "Register",
        exact: true,
      })
      .click();

    expect(
      await emailInput.evaluate(
        (element: HTMLInputElement) =>
          element.validity.typeMismatch,
      ),
    ).toBe(true);

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/register`,
    );
  });

  test("should enforce minimum password length", async ({
    page,
  }) => {
    await page.goto("/register");

    const password =
      page.getByLabel("Password");

    await expect(password).toHaveAttribute(
      "minlength",
      "8",
    );

    await password.fill("123");

    expect(
      await password.evaluate(
        (element: HTMLInputElement) =>
          element.checkValidity(),
      ),
    ).toBe(false);
  });
});

// ======================================
// LOGIN
// ======================================

test.describe("Customer login", () => {
  test("should login with valid credentials", async ({
    page,
  }) => {
    await loginThroughUI(
      page,
      TEST_USERS.customer,
    );

    await expectAuthenticated(
      page,
      TEST_USERS.customer,
    );
  });

  test("should reject an incorrect password", async ({
    page,
  }) => {
    await page.goto("/login");

    const form = page.locator("form");

    await form
      .getByLabel("Email Address")
      .fill(TEST_USERS.customer.email);

    await form
      .getByLabel("Password")
      .fill("IncorrectPassword123");

    await form
      .getByRole("button", {
        name: "Login",
        exact: true,
      })
      .click();

    await expect(
      form.getByRole("alert"),
    ).toHaveText(
      "Invalid email or password",
    );

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );

    await expectUnauthenticated(page);
  });

  test("should reject an unknown email", async ({
    page,
  }) => {
    await page.goto("/login");

    const form = page.locator("form");

    await form
      .getByLabel("Email Address")
      .fill(
        `unknown-${randomUUID()}@foodnest.example`,
      );

    await form
      .getByLabel("Password")
      .fill(TEST_PASSWORD);

    await form
      .getByRole("button", {
        name: "Login",
        exact: true,
      })
      .click();

    await expect(
      form.getByRole("alert"),
    ).toHaveText(
      "Invalid email or password",
    );

    await expectUnauthenticated(page);
  });

  test("should require login fields", async ({
    page,
  }) => {
    await page.goto("/login");

    const form = page.locator("form");

    await form
      .getByRole("button", {
        name: "Login",
        exact: true,
      })
      .click();

    await expect(
      form.getByLabel("Email Address"),
    ).toBeFocused();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );
  });

  test("should navigate from login to registration", async ({
    page,
  }) => {
    await page.goto("/login");

    await page
      .locator("form")
      .getByRole("link", {
        name: "Register",
        exact: true,
      })
      .click();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/register`,
    );
  });

  test("should navigate from registration to login", async ({
    page,
  }) => {
    await page.goto("/register");

    await page
      .locator("form")
      .getByRole("link", {
        name: "Login",
        exact: true,
      })
      .click();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );
  });
});

// ======================================
// SESSION MANAGEMENT
// ======================================

test.describe("Authentication session", () => {
  test("should preserve authentication after reload", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await page.goto("/");

    await expect(
      page.getByText(
        "Hi, E2E Customer",
        { exact: true },
      ).first(),
    ).toBeVisible();

    await page.reload();

    await expect(
      page.getByText(
        "Hi, E2E Customer",
        { exact: true },
      ).first(),
    ).toBeVisible();

    await expectAuthenticated(
      page,
      TEST_USERS.customer,
    );
  });

  test("should use an HTTP-only authentication cookie", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    const cookies =
      await page.context().cookies();

    const authCookie = cookies.find(
      (cookie) =>
        cookie.name === AUTH_COOKIE_NAME,
    );

    expect(authCookie).toBeDefined();

    expect(authCookie?.httpOnly).toBe(true);

    expect(authCookie?.sameSite).toBe("Lax");

    expect(authCookie?.path).toBe("/");

    expect(authCookie?.value).toBeTruthy();

    expect(authCookie?.expires).toBeGreaterThan(
      Date.now() / 1000,
    );
  });

  test("should prevent JavaScript from reading the JWT", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await page.goto("/");

    const cookies = await page.evaluate(
      () => document.cookie,
    );

    expect(cookies).not.toContain(
      `${AUTH_COOKIE_NAME}=`,
    );
  });

  test("should reject an invalid authentication cookie", async ({
    page,
  }) => {
    await page.context().addCookies([
      {
        name: AUTH_COOKIE_NAME,

        value: "invalid-e2e-jwt",

        url: BACKEND_URL,

        httpOnly: true,

        sameSite: "Lax",
      },
    ]);

    await expectUnauthenticated(page);
  });

  test("should not share sessions between browser contexts", async ({
    page,
    browser,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    const guestContext =
      await browser.newContext();

    try {
      const guestPage =
        await guestContext.newPage();

      await expectUnauthenticated(
        guestPage,
      );

      await expectAuthenticated(
        page,
        TEST_USERS.customer,
      );
    } finally {
      await guestContext.close();
    }
  });
});

// ======================================
// LOGOUT
// ======================================

test.describe("Customer logout", () => {
  test("should logout and clear the session", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await page.goto("/");

    await logoutThroughUI(page);
  });

  test("should remain logged out after reload", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await page.goto("/");

    await logoutThroughUI(page);

    await page.reload();

    await expectUnauthenticated(page);

    await expect(
      page.getByRole("button", {
        name: "Logout",
        exact: true,
      }),
    ).toHaveCount(0);
  });
});
