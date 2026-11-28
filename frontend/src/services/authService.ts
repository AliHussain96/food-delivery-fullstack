// ======================================
// AUTHENTICATED USER TYPE
// ======================================

export interface AuthUser {
  _id: string;

  name: string;

  email: string;

  role:
    | "customer"
    | "restaurant_owner"
    | "delivery_partner"
    | "admin";
}

// ======================================
// AUTHENTICATION RESPONSE TYPE
// ======================================

interface AuthResponse {
  success: boolean;

  message?: string;

  data?: AuthUser;
}

// ======================================
// API CONFIGURATION
// ======================================

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

// ======================================
// REQUEST TIMEOUT
// ======================================

const REQUEST_TIMEOUT = 15000;

// ======================================
// COMMON AUTHENTICATION REQUEST
// ======================================

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const controller =
    new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {
    const response = await fetch(url, {
      ...options,

      credentials: "include",

      cache: "no-store",

      signal: controller.signal,
    });

    // Read the response within the
    // configured timeout.

    const body =
      await response.arrayBuffer();

    return new Response(
      [204, 205, 304].includes(
        response.status,
      )
        ? null
        : body,

      {
        status: response.status,

        statusText:
          response.statusText,

        headers: response.headers,
      },
    );
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(
        "Authentication request timed out. Please check your backend server.",
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// ======================================
// PARSE AUTHENTICATION RESPONSE
// ======================================

async function parseAuthResponse(
  response: Response,
): Promise<AuthResponse> {
  let result: unknown;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      `Invalid authentication response (${response.status})`,
    );
  }

  if (
    typeof result !== "object" ||
    result === null ||
    !("success" in result) ||
    typeof result.success !== "boolean"
  ) {
    throw new Error(
      "Invalid authentication response",
    );
  }

  return result as AuthResponse;
}

// ======================================
// COMMON LOGIN AND REGISTRATION
// ======================================

async function authRequest(
  endpoint: string,
  body: Record<string, string>,
): Promise<AuthUser> {
  const response =
    await fetchWithTimeout(
      `${API_URL}/api/auth/${endpoint}`,

      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(body),
      },
    );

  const result =
    await parseAuthResponse(response);

  if (
    !response.ok ||
    !result.success ||
    !result.data
  ) {
    throw new Error(
      result.message ||
        `Authentication failed (${response.status})`,
    );
  }

  return result.data;
}

// ======================================
// REGISTER USER
// ======================================

export function registerUser(
  name: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  return authRequest("register", {
    name,

    email,

    password,
  });
}

// ======================================
// LOGIN USER
// ======================================

export function loginUser(
  email: string,
  password: string,
): Promise<AuthUser> {
  return authRequest("login", {
    email,

    password,
  });
}

// ======================================
// GET CURRENT AUTHENTICATED USER
// ======================================

export async function getCurrentUser():
  Promise<AuthUser | null> {
  const response =
    await fetchWithTimeout(
      `${API_URL}/api/auth/me`,

      {
        method: "GET",
      },
    );

  // No valid authentication session.

  if (response.status === 401) {
    return null;
  }

  const result =
    await parseAuthResponse(response);

  if (
    !response.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
        `Unable to check login status (${response.status})`,
    );
  }

  return result.data ?? null;
}

// ======================================
// LOGOUT USER
// ======================================

export async function logoutUser():
  Promise<void> {
  const response =
    await fetchWithTimeout(
      `${API_URL}/api/auth/logout`,

      {
        method: "POST",
      },
    );

  const result =
    await parseAuthResponse(response);

  if (
    !response.ok ||
    !result.success
  ) {
    throw new Error(
      result.message ||
        `Logout failed (${response.status})`,
    );
  }
}
