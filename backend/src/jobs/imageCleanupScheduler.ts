import {
  getImageCleanupConfig,
  runImageCleanup,
} from "../services/imageCleanupService";

let cleanupTimer:
  | ReturnType<typeof setInterval>
  | null = null;

let initialTimer:
  | ReturnType<typeof setTimeout>
  | null = null;

// ======================================
// EXECUTE CLEANUP JOB
// ======================================

async function executeCleanupJob(): Promise<void> {
  const config =
    getImageCleanupConfig();

  if (!config.enabled) {
    return;
  }

  try {
    const result =
      await runImageCleanup({
        limit: config.batchSize,

        dryRun: config.dryRun,
      });

    if (result.alreadyRunning) {
      console.log(
        "[Image Cleanup] Previous execution still running",
      );

      return;
    }

    console.log(
      "[Image Cleanup] Execution completed:",
      result,
    );
  } catch (error) {
    console.error(
      "[Image Cleanup] Job failed:",
      error,
    );
  }
}

// ======================================
// START CLEANUP SCHEDULER
// ======================================

export function startImageCleanupScheduler(): void {
  const config =
    getImageCleanupConfig();

  if (!config.enabled) {
    console.log(
      "[Image Cleanup] Scheduler disabled",
    );

    return;
  }

  if (cleanupTimer) {
    return;
  }

  const interval =
    config.intervalMinutes *
    60 *
    1000;

  // Run first cleanup 10 seconds
  // after starting the scheduler.
  initialTimer = setTimeout(() => {
    initialTimer = null;

    void executeCleanupJob();
  }, 10000);

  initialTimer.unref();

  // Execute recurring cleanup
  cleanupTimer = setInterval(() => {
    void executeCleanupJob();
  }, interval);

  cleanupTimer.unref();

  console.log(
    "[Image Cleanup] Scheduler started",
  );

  console.log(
    "[Image Cleanup] Interval:",
    config.intervalMinutes,
    "minutes",
  );

  console.log(
    "[Image Cleanup] Retention:",
    config.delayHours,
    "hours",
  );

  console.log(
    "[Image Cleanup] Dry run:",
    config.dryRun,
  );
}

// ======================================
// STOP CLEANUP SCHEDULER
// ======================================

export function stopImageCleanupScheduler(): void {
  if (initialTimer) {
    clearTimeout(initialTimer);

    initialTimer = null;
  }

  if (cleanupTimer) {
    clearInterval(cleanupTimer);

    cleanupTimer = null;
  }

  console.log(
    "[Image Cleanup] Scheduler stopped",
  );
}
