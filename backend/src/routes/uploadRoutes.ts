import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";

import {
  protect,
  restaurantManagementAccess,
} from "../middleware/authMiddleware";

import {
  uploadSingleImage,
} from "../middleware/uploadMiddleware";

import {
  uploadRateLimit,
} from "../middleware/uploadRateLimit";

import {
  uploadRestaurantImage,
  uploadMenuItemImage,
} from "../controllers/uploadController";

const router = Router();

// Protect cookie-authenticated upload requests
// against requests from untrusted browser origins.
function requireUploadOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const trustedOrigin =
    process.env.FRONTEND_URL ||
    "http://localhost:3000";

  const origin = req.get("origin");

  if (origin !== trustedOrigin) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin",
    });

    return;
  }

  next();
}

// Shared security middleware
router.use(
  protect,
  restaurantManagementAccess,
  requireUploadOrigin,
  uploadRateLimit,
);

// Upload restaurant image
router.post(
  "/restaurant",
  uploadSingleImage,
  uploadRestaurantImage,
);

// Upload menu item image
router.post(
  "/menu-item",
  uploadSingleImage,
  uploadMenuItemImage,
);

export default router;
