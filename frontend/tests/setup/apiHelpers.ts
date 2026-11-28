import { vi } from "vitest";

// ======================================
// MOCK FETCH
// ======================================

export function createFetchMock() {
  const fetchMock = vi.fn<typeof fetch>();

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

// ======================================
// MOCK JSON RESPONSE
// ======================================

export function createJsonResponse(
  data: unknown,
  status = 200,
): Response {
  return new Response(
    JSON.stringify(data),
    {
      status,

      headers: {
        "Content-Type": "application/json",
      },
    },
  );
}

// ======================================
// MOCK INVALID RESPONSE
// ======================================

export function createInvalidResponse(
  status = 200,
): Response {
  return new Response(
    "Invalid JSON response",
    {
      status,

      headers: {
        "Content-Type": "text/plain",
      },
    },
  );
}

// ======================================
// MOCK NETWORK ERROR
// ======================================

export function createNetworkError() {
  return new TypeError("Failed to fetch");
}

// ======================================
// MOCK ABORT ERROR
// ======================================

export function createAbortError() {
  const error = new Error(
    "The operation was aborted",
  );

  error.name = "AbortError";

  return error;
}
