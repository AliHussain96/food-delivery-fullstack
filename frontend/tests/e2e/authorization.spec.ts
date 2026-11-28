
import {
  test,
  expect,
} from "@playwright/test";

import {
  FRONTEND_URL,
  TEST_USERS,
} from "./helpers/testData";

import {
  loginThroughAPI,
  expectAuthenticated,
  expectUnauthenticated,
  logoutThroughUI,
} from "./helpers/authHelpers";

// ======================================
// GUEST AUTHORIZATION
// ======================================

test.describe("Guest authorization", () => {
  test("should reject unauthenticated session access", async ({
    page,
  }) => {
    await expectUnauthenticated(page);
  });

  test("should redirect guests away from admin dashboard", async ({
    page,
  }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );

    await expect(
      page.getByRole("heading", {
        name: "Welcome Back!",
      }),
    ).toBeVisible();
  });

  test("should hide admin navigation from guests", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("link", {
        name: "Login",
        exact: true,
      }).first(),
    ).toBeVisible();

    await expect(
      page.getByRole("link", {
        name: "Admin Dashboard",
        exact: true,
      }),
    ).toHaveCount(0);
  });
});

// ======================================
// CUSTOMER AUTHORIZATION
// ======================================

test.describe("Customer authorization", () => {
  test("should authenticate with customer role", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await expectAuthenticated(
      page,
      TEST_USERS.customer,
    );
  });

  test("should redirect customers away from admin dashboard", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.customer,
    );

    await page.goto("/admin");

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/`,
    );

    await expect(
      page.getByRole("heading", {
        name: "Admin Dashboard",
        exact: true,
      }),
    ).toHaveCount(0);
  });

  test("should hide admin navigation from customers", async ({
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

    await expect(
      page.getByRole("link", {
        name: "Admin Dashboard",
        exact: true,
      }),
    ).toHaveCount(0);
  });
});

// ======================================
// ADMIN AUTHORIZATION
// ======================================

test.describe("Admin authorization", () => {
  test("should authenticate with admin role", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.admin,
    );

    await expectAuthenticated(
      page,
      TEST_USERS.admin,
    );
  });

  test("should display admin dashboard navigation", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.admin,
    );

    await page.goto("/");

    await expect(
      page.getByRole("link", {
        name: "Admin Dashboard",
        exact: true,
      }).first(),
    ).toBeVisible();
  });

  test("should allow admins to access dashboard", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.admin,
    );

    await page.goto("/admin");

    await expect(
      page.getByRole("heading", {
        name: "Admin Dashboard",
        exact: true,
      }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", {
        name: "Manage Restaurants",
      }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", {
        name: "Manage Menu",
      }),
    ).toBeVisible();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/admin`,
    );
  });

  test("should open dashboard using navigation link", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.admin,
    );

    await page.goto("/");

    await page
      .getByRole("link", {
        name: "Admin Dashboard",
        exact: true,
      })
      .first()
      .click();

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/admin`,
    );

    await expect(
      page.getByRole("heading", {
        name: "Admin Dashboard",
        exact: true,
      }),
    ).toBeVisible();
  });

  test("should deny admin access after logout", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.admin,
    );

    await page.goto("/");

    await logoutThroughUI(page);

    await page.goto("/admin");

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/login`,
    );
  });
});

// ======================================
// RESTAURANT OWNER AUTHORIZATION
// ======================================

test.describe("Restaurant owner authorization", () => {
  test("should authenticate with restaurant owner role", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.owner,
    );

    await expectAuthenticated(
      page,
      TEST_USERS.owner,
    );
  });

  test("should reject owner access to admin dashboard", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.owner,
    );

    await page.goto("/admin");

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/`,
    );
  });

  test("should display restaurant owner navigation", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.owner,
    );

    await page.goto("/");

    await expect(
      page.locator(
        'a[href="/owner/dashboard"]',
      ).first(),
    ).toBeVisible();
  });
});

// ======================================
// DELIVERY PARTNER AUTHORIZATION
// ======================================

test.describe("Delivery partner authorization", () => {
  test("should authenticate with delivery partner role", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.delivery,
    );

    await expectAuthenticated(
      page,
      TEST_USERS.delivery,
    );
  });

  test("should reject delivery partner access to admin dashboard", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.delivery,
    );

    await page.goto("/admin");

    await expect(page).toHaveURL(
      `${FRONTEND_URL}/`,
    );
  });

  test("should display delivery partner navigation", async ({
    page,
  }) => {
    await loginThroughAPI(
      page,
      TEST_USERS.delivery,
    );

    await page.goto("/");

    await expect(
      page.locator(
        'a[href="/delivery/dashboard"]',
      ).first(),
    ).toBeVisible();
  });
});
