import multer from "multer";

import type {
  Request,
  Response,
  NextFunction,
} from "express";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const storage = multer.memoryStorage();

const upload = multer({
  storage,

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 5,
    parts: 6,
    fieldNameSize: 100,
    fieldSize: 1024,
    headerPairs: 100,
  },

  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(
        new Error("Unsupported image format"),
      );

      return;
    }

    callback(null, true);
  },
});

// ======================================
// SINGLE IMAGE UPLOAD
// ======================================

export function uploadSingleImage(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Accept only multipart form requests.

  if (!req.is("multipart/form-data")) {
    res.status(415).json({
      success: false,
      message:
        "Content-Type must be multipart/form-data",
    });

    return;
  }

  upload.single("image")(
    req,
    res,
    (error: unknown) => {
      if (!error) {
        if (!req.file?.buffer?.length) {
          res.status(400).json({
            success: false,
            message: "Please select a valid image",
          });

          return;
        }

        next();

        return;
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({
            success: false,
            message: "Image size cannot exceed 5 MB",
          });

          return;
        }

        res.status(400).json({
          success: false,
          message: "Invalid image upload request",
        });

        return;
      }

      res.status(400).json({
        success: false,
        message:
          "Invalid image. Only JPG, PNG and WebP are supported.",
      });
    },
  );
}
