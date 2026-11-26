import { randomUUID } from "node:crypto";

import mongoose from "mongoose";

import Restaurant from "../models/Restaurant";

import MenuItem from "../models/MenuItem";

import UploadedImage from "../models/UploadedImage";

import {
  deleteImage,
} from "./imageUploadService";

// ======================================
// CLEANUP CONSTANTS
// ======================================

const HOUR = 60 * 60 * 1000;

const MINUTE = 60 * 1000;

// Reserve an image for 15 minutes
const CLEANUP_LEASE_DURATION =
  15 * MINUTE;

// Maximum retry delay
const MAX_RETRY_DELAY =
  24 * HOUR;

// Prevent overlapping executions
// inside the current Node.js process
let cleanupRunning = false;

// ======================================
// TYPES
// ======================================

interface CleanupOptions {
  limit?: number;
  dryRun?: boolean;
}

interface CleanupResult {
  dryRun: boolean;
  scanned: number;
  candidates: number;
  deleted: number;
  skipped: number;
  failed: number;
  alreadyRunning: boolean;
}

interface ImageReference {
  _id: mongoose.Types.ObjectId;
  publicId: string;
  url: string;
}

// ======================================
// CONFIGURATION HELPERS
// ======================================

function readNumber(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (!value?.trim()) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(
    minimum,
    Math.min(
      maximum,
      Math.floor(parsed),
    ),
  );
}

export function getImageCleanupConfig() {
  return {
    enabled:
      process.env.IMAGE_CLEANUP_ENABLED ===
      "true",

    // Physical deletion requires an
    // explicit false configuration.
    dryRun:
      process.env.IMAGE_CLEANUP_DRY_RUN !==
      "false",

    delayHours: readNumber(
      process.env.IMAGE_CLEANUP_DELAY_HOURS,
      24,
      24,
      720,
    ),

    intervalMinutes: readNumber(
      process.env.IMAGE_CLEANUP_INTERVAL_MINUTES,
      60,
      1,
      1440,
    ),

    batchSize: readNumber(
      process.env.IMAGE_CLEANUP_BATCH_SIZE,
      50,
      1,
      100,
    ),
  };
}

// ======================================
// BUILD ELIGIBILITY FILTER
// ======================================

function buildEligibilityFilter() {
  const config =
    getImageCleanupConfig();

  const now = new Date();

  const cutoff = new Date(
    now.getTime() -
      config.delayHours * HOUR,
  );

  return {
    // Never delete an image that
    // still has an attachment pointer.
    attachedTo: null,

    $or: [
      // Abandoned pending uploads
      {
        status: "pending" as const,

        createdAt: {
          $lte: cutoff,
        },
      },

      // Previously attached images
      {
        status: "detached" as const,

        detachedAt: {
          $lte: cutoff,
        },
      },

      // Recover interrupted or
      // previously failed deletions
      {
        status: "deleting" as const,

        cleanupLeaseUntil: {
          $lte: now,
        },
      },

      // Recover older deleting records
      // without cleanup lease metadata
      {
        status: "deleting" as const,

        cleanupLeaseUntil: {
          $exists: false,
        },
      },
    ],
  };
}

// ======================================
// ESCAPE REGULAR EXPRESSION
// ======================================

function escapeRegex(
  value: string,
): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}

// ======================================
// VERIFY IMAGE REFERENCES
// ======================================

async function hasImageReferences(
  image: ImageReference,
): Promise<boolean> {
  // Extract the unique identifier from
  // the managed Cloudinary public ID.
  const uniqueIdentifier =
    image.publicId.split("/").pop();

  const referenceFilter = {
    $or: [
      {
        imageId: image._id,
      },

      {
        imagePublicId: image.publicId,
      },

      {
        image: image.url,
      },

      // Protect common transformed
      // or alternate Cloudinary URLs.
      ...(uniqueIdentifier
        ? [
            {
              image: {
                $regex: escapeRegex(
                  uniqueIdentifier,
                ),

                $options: "i",
              },
            },
          ]
        : []),
    ],
  };

  const [
    restaurantReference,
    menuReference,
  ] = await Promise.all([
    Restaurant.exists(
      referenceFilter,
    ),

    MenuItem.exists(
      referenceFilter,
    ),
  ]);

  return Boolean(
    restaurantReference ||
      menuReference,
  );
}

// ======================================
// FIND POTENTIAL CLEANUP RECORDS
// ======================================

async function findEligibleImages(
  limit: number,
) {
  const safeLimit =
    Number.isFinite(limit)
      ? Math.max(
          1,
          Math.min(
            100,
            Math.floor(limit),
          ),
        )
      : 50;

  return UploadedImage.find(
    buildEligibilityFilter(),
  )
    .sort({
      updatedAt: 1,
      _id: 1,
    })
    .limit(safeLimit)
    .lean();
}

// ======================================
// FIND VERIFIED CLEANUP CANDIDATES
// ======================================

export async function findCleanupCandidates(
  limit = 50,
) {
  const images =
    await findEligibleImages(limit);

  const candidates = [];

  for (const image of images) {
    const referenced =
      await hasImageReferences(image);

    if (!referenced) {
      candidates.push(image);
    }
  }

  return candidates;
}

// ======================================
// CALCULATE RETRY DELAY
// ======================================

function getRetryDelay(
  attempts: number,
): number {
  const exponent = Math.min(
    Math.max(attempts - 1, 0),
    8,
  );

  return Math.min(
    5 * MINUTE * 2 ** exponent,
    MAX_RETRY_DELAY,
  );
}

// ======================================
// EXECUTE IMAGE CLEANUP
// ======================================

export async function runImageCleanup(
  options: CleanupOptions = {},
): Promise<CleanupResult> {
  const config =
    getImageCleanupConfig();

  // Configuration acts as a safety lock.
  // An explicit option cannot override
  // dry-run mode when it is enabled.
  const dryRun =
    config.dryRun ||
    options.dryRun !== false;

  const result: CleanupResult = {
    dryRun,
    scanned: 0,
    candidates: 0,
    deleted: 0,
    skipped: 0,
    failed: 0,
    alreadyRunning: false,
  };

  if (cleanupRunning) {
    result.alreadyRunning = true;

    return result;
  }

  cleanupRunning = true;

  try {
    const images =
      await findEligibleImages(
        options.limit ??
          config.batchSize,
      );

    result.scanned =
      images.length;

    for (const image of images) {
      const cleanupToken =
        randomUUID();

      try {
        // ==================================
        // FIRST REFERENCE CHECK
        // ==================================

        const referenced =
          await hasImageReferences(
            image,
          );

        if (referenced) {
          result.skipped++;

          // Move protected records
          // toward the end of the queue.
          if (!dryRun) {
            await UploadedImage.updateOne(
              {
                _id: image._id,

                status: image.status,
              },
              {
                $set: {
                  cleanupError:
                    "Image still referenced",
                },
              },
            );
          }

          continue;
        }

        result.candidates++;

        // ==================================
        // DRY-RUN MODE
        // ==================================

        if (dryRun) {
          console.log(
            "[Image Cleanup] Candidate:",
            image.publicId,
          );

          continue;
        }

        // ==================================
        // ATOMIC CLEANUP RESERVATION
        // ==================================

        const claimedImage =
          await UploadedImage.findOneAndUpdate(
            {
              _id: image._id,

              ...buildEligibilityFilter(),
            },
            {
              $set: {
                status: "deleting",

                cleanupToken,

                cleanupLeaseUntil:
                  new Date(
                    Date.now() +
                      CLEANUP_LEASE_DURATION,
                  ),
              },

              $inc: {
                cleanupAttempts: 1,
              },

              $unset: {
                cleanupError: 1,
              },
            },
            {
              new: true,
              runValidators: true,
            },
          );

        // Another operation may have
        // attached or reserved the image.
        if (!claimedImage) {
          result.skipped++;

          continue;
        }

        // ==================================
        // SECOND REFERENCE CHECK
        // ==================================

        const stillReferenced =
          await hasImageReferences(
            claimedImage,
          );

        if (stillReferenced) {
          await UploadedImage.updateOne(
            {
              _id: claimedImage._id,

              status: "deleting",

              cleanupToken,
            },
            {
              $set: {
                cleanupError:
                  "Image reference detected after reservation",

                cleanupLeaseUntil:
                  new Date(
                    Date.now() +
                      MAX_RETRY_DELAY,
                  ),
              },

              $unset: {
                cleanupToken: 1,
              },
            },
          );

          result.skipped++;

          continue;
        }

        // ==================================
        // VERIFY CLEANUP RESERVATION
        // ==================================

        const reservationValid =
          await UploadedImage.exists({
            _id: claimedImage._id,

            status: "deleting",

            cleanupToken,

            cleanupLeaseUntil: {
              $gt: new Date(),
            },
          });

        if (!reservationValid) {
          result.skipped++;

          continue;
        }

        // ==================================
        // DELETE CLOUDINARY IMAGE
        // ==================================

        await deleteImage(
          claimedImage.publicId,
        );

        // ==================================
        // REMOVE MONGODB METADATA
        // ==================================

        const deletion =
          await UploadedImage.deleteOne({
            _id: claimedImage._id,

            status: "deleting",

            cleanupToken,
          });

        if (
          deletion.deletedCount === 1
        ) {
          result.deleted++;

          console.log(
            "[Image Cleanup] Deleted:",
            claimedImage.publicId,
          );
        } else {
          result.skipped++;
        }
      } catch (error) {
        result.failed++;

        const message =
          error instanceof Error
            ? error.message
            : "Unknown cleanup error";

        console.error(
          "[Image Cleanup] Failed:",
          image.publicId,
          message,
        );

        // ==================================
        // SCHEDULE FAILED DELETION RETRY
        // ==================================

        if (!dryRun) {
          try {
            const attempts =
              (image.cleanupAttempts ?? 0) +
              1;

            await UploadedImage.updateOne(
              {
                _id: image._id,

                status: "deleting",

                cleanupToken,
              },
              {
                $set: {
                  cleanupError:
                    message.slice(0, 500),

                  cleanupLeaseUntil:
                    new Date(
                      Date.now() +
                        getRetryDelay(
                          attempts,
                        ),
                    ),
                },

                $unset: {
                  cleanupToken: 1,
                },
              },
            );
          } catch (metadataError) {
            console.error(
              "[Image Cleanup] Unable to save retry metadata:",
              metadataError,
            );
          }
        }
      }
    }

    return result;
  } finally {
    cleanupRunning = false;
  }
}
