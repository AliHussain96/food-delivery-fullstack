import { Router } from "express";

import {
  protect,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  idParamsSchema,
} from "../validators/paramSchemas";

import {
  createAddressSchema,
  updateAddressSchema,
} from "../validators/addressSchemas";

import {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} from "../controllers/addressController";

const router = Router();

// ======================================
// AUTHENTICATION
// ======================================

router.use(protect);

// ======================================
// GET SAVED ADDRESSES
// ======================================

router.get(
  "/",

  getAddresses,
);

// ======================================
// CREATE ADDRESS
// ======================================

router.post(
  "/",

  requireTrustedOrigin,

  validateRequest({
    body: createAddressSchema,
  }),

  createAddress,
);

// ======================================
// UPDATE ADDRESS
// ======================================

router.patch(
  "/:id",

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,

    body: updateAddressSchema,
  }),

  updateAddress,
);

// ======================================
// SET DEFAULT ADDRESS
// ======================================

router.patch(
  "/:id/default",

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,
  }),

  setDefaultAddress,
);

// ======================================
// DELETE ADDRESS
// ======================================

router.delete(
  "/:id",

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,
  }),

  deleteAddress,
);

export default router;
