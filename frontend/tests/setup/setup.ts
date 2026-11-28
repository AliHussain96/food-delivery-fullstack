import "@testing-library/jest-dom/vitest";

import {
  cleanup,
} from "@testing-library/react";

import {
  afterEach,
  vi,
} from "vitest";

// ======================================
// CLEANUP AFTER EACH TEST
// ======================================

afterEach(() => {
  cleanup();

  localStorage.clear();

  sessionStorage.clear();

  vi.unstubAllGlobals();

  vi.unstubAllEnvs();
});
