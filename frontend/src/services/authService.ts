export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: "customer" | "restaurant_owner" | "delivery_partner" | "admin";
}

interface AuthResponse {
  success: boolean;
  message?: string;
  data?: AuthUser;
}

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

// Request timeout
const REQUEST_TIMEOUT = 15000;

// Common fetch function
async function fetchWithTimeout(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    console.log(
      `Auth API: ${response.status} ${response.statusText} - ${url}`
    );

    // Read the response body within the timeout as well
    const body = await response.arrayBuffer();

    return new Response(
      [204, 205, 304].includes(response.status) ? null : body,
      {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      }
    );
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(
        "Authentication request timed out. Please check your backend server."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// Common login and registration request
async function authRequest(
  endpoint: string,
  body: Record<string, string>
): Promise<AuthUser> {
  const response = await fetchWithTimeout(
    `${API_URL}/api/auth/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(body),
    }
  );

  const result: AuthResponse = await response.json();

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      result.message ||
        `Authentication failed (${response.status})`
    );
  }

  return result.data;
}

// Register user
export function registerUser(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  return authRequest("register", {
    name,
    email,
    password,
  });
}

// Login user
export function loginUser(
  email: string,
  password: string
): Promise<AuthUser> {
  return authRequest("login", {
    email,
    password,
  });
}

// Get authenticated user
export async function getCurrentUser(): Promise<AuthUser | null> {
  const response = await fetchWithTimeout(
    `${API_URL}/api/auth/me`,
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }
  );

  // No active authentication session
  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    const message =
      `Authentication API Error: ${response.status} ${response.statusText}`;

    console.warn(message);

    throw new Error(message);
  }

  const result: AuthResponse = await response.json();

  if (!result.success) {
    throw new Error(
      result.message || "Unable to check login status"
    );
  }

  return result.data ?? null;
}

// Logout user
export async function logoutUser(): Promise<void> {
  const response = await fetchWithTimeout(
    `${API_URL}/api/auth/logout`,
    {
      method: "POST",
      credentials: "include",
    }
  );

  if (!response.ok) {
    throw new Error(
      `Logout failed (${response.status})`
    );
  }
}
