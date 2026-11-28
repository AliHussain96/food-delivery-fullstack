import { z } from "zod";

import {
  requiredTextSchema,
} from "./commonSchemas";

// ======================================
// PHONE NUMBER VALIDATION
// ======================================

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, {
    message: "Phone number must contain exactly 10 digits",
  });

// ======================================
// PIN CODE VALIDATION
// ======================================

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, {
    message: "PIN code must contain exactly 6 digits",
  });

// ======================================
// ADDRESS LABEL VALIDATION
// ======================================

export const addressLabelSchema = z.enum([
  "Home",
  "Work",
  "Other",
]);

// ======================================
// COMMON ADDRESS FIELDS
// ======================================

const addressFields = {
  label: addressLabelSchema.default("Home"),

  fullName: requiredTextSchema(
    "Full name",
    100,
  ),

  phone: phoneSchema,

  addressLine: requiredTextSchema(
    "Address",
    500,
  ),

  area: requiredTextSchema(
    "Area",
    100,
  ),

  city: requiredTextSchema(
    "City",
    100,
  ),

  state: requiredTextSchema(
    "State",
    100,
  ),

  pincode: pincodeSchema,
};

// ======================================
// CREATE ADDRESS VALIDATION
// ======================================

export const createAddressSchema = z
  .object(addressFields)
  .strict();

// ======================================
// UPDATE ADDRESS VALIDATION
// ======================================

export const updateAddressSchema = z
  .object(addressFields)
  .strict();

// ======================================
// TYPES
// ======================================

export type CreateAddressInput = z.infer<
  typeof createAddressSchema
>;

export type UpdateAddressInput = z.infer<
  typeof updateAddressSchema
>;
