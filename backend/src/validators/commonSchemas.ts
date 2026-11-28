import { z } from "zod";

// ======================================
// MONGODB OBJECT ID
// ======================================

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, {
    message: "Invalid MongoDB ObjectId",
  });

// ======================================
// EMAIL ADDRESS
// ======================================

export const emailSchema = z
  .string()
  .trim()
  .max(254, {
    message: "Email address is too long",
  })
  .email({
    message: "Enter a valid email address",
  })
  .toLowerCase();

// ======================================
// REQUIRED TEXT
// ======================================

export function requiredTextSchema(
  fieldName: string,
  maxLength = 255,
) {
  return z
    .string()
    .trim()
    .min(1, {
      message: `${fieldName} is required`,
    })
    .max(maxLength, {
      message:
        `${fieldName} cannot exceed ${maxLength} characters`,
    });
}

// ======================================
// EXTERNAL IMAGE URL
// ======================================

export const imageUrlSchema = z
  .string()
  .trim()
  .min(1, {
    message: "Image URL is required",
  })
  .max(4096, {
    message: "Image URL is too long",
  })
  .refine(
    (value) => {
      try {
        const url = new URL(value);

        return (
          (
            url.protocol === "http:" ||
            url.protocol === "https:"
          ) &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    },
    {
      message: "Invalid image URL",
    },
  );

// ======================================
// NON-NEGATIVE PRICE
// ======================================

export const priceSchema = z
  .number()
  .finite()
  .min(0, {
    message: "Price cannot be negative",
  });

// ======================================
// BOOLEAN VALIDATION
// ======================================

export const booleanSchema = z.boolean();
