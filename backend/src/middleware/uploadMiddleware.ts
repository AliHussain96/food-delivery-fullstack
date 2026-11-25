import multer from "multer";

import type {
  Request,
  Response,
  NextFunction,
} from "express";

const MAX_FILE_SIZE =
  5 * 1024 * 1024;

// Supported image MIME types
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

// Temporarily store the file in memory
const storage = multer.memoryStorage();

const upload = multer({
  storage,

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 5,
    parts: 6,
  },

  fileFilter: (
    _req,
    file,
    callback,
  ) => {
    if (
      !allowedMimeTypes.has(file.mimetype)
    ) {
      callback(
        new Error(
          "Only JPG, PNG and WebP images are allowed",
        ),
      );

      return;
    }

    callback(null, true);
  },
});

// Accept a single image
export function uploadSingleImage(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  upload.single("image")(
    req,
    res,
    (error: unknown) => {
      if (!error) {
        next();
        return;
      }

      if (error instanceof multer.MulterError) {
        if (
          error.code === "LIMIT_FILE_SIZE"
        ) {
          res.status(413).json({
            success: false,
            message:
              "Image size cannot exceed 5 MB",
          });

          return;
        }

        res.status(400).json({
          success: false,
          message: error.message,
        });

        return;
      }

      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Image upload failed",
      });
    },
  );
}