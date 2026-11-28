import { z } from "zod";

// ======================================
// UPDATE PROFILE VALIDATION
// ======================================

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, {
        message: "Name must contain at least 2 characters",
      })
      .max(100, {
        message: "Name cannot exceed 100 characters",
      }),
  })
  .strict();

// ======================================
// TYPES
// ======================================

export type UpdateProfileInput = z.infer<
  typeof updateProfileSchema
>;
