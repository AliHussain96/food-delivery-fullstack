import { z } from "zod";

import {
  emailSchema,
  requiredTextSchema,
} from "./commonSchemas";

// ======================================
// REGISTRATION PASSWORD VALIDATION
// ======================================

const registrationPasswordSchema = z
  .string()
  .min(8, {
    message:
      "Password must contain at least 8 characters",
  })
  .refine(
    (password) =>
      Buffer.byteLength(
        password,
        "utf8",
      ) <= 72,
    {
      message:
        "Password cannot exceed 72 UTF-8 bytes",
    },
  );

// ======================================
// REGISTER REQUEST SCHEMA
// ======================================

export const registerSchema = z
  .object({
    name: requiredTextSchema(
      "Name",
      100,
    ),

    email: emailSchema,

    password: registrationPasswordSchema,
  })
  .strict();

// ======================================
// LOGIN REQUEST SCHEMA
// ======================================

export const loginSchema = z
  .object({
    email: emailSchema,

    password: z
      .string()
      .min(1, {
        message: "Password is required",
      })
      .max(1024, {
        message: "Password is too long",
      }),
  })
  .strict();

// ======================================
// TYPESCRIPT TYPES
// ======================================

export type RegisterInput = z.infer<
  typeof registerSchema
>;

export type LoginInput = z.infer<
  typeof loginSchema
>;
  