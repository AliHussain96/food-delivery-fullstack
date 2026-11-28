import { z } from "zod";

// ======================================
// EMPTY QUERY VALIDATION
// ======================================

// Used by endpoints that do not support
// query parameters.

export const emptyQuerySchema = z
  .object({})
  .strict();

// ======================================
// EMPTY REQUEST BODY VALIDATION
// ======================================

// Accept requests without a body or
// requests containing an empty JSON object.

export const emptyBodySchema = z
  .object({})
  .strict()
  .optional();

// ======================================
// MULTIPART TEXT FIELD VALIDATION
// ======================================

// Image upload endpoints accept an image
// file but do not require additional
// multipart text fields.

export const uploadFieldsSchema = z
  .object({})
  .strict()
  .optional();
  