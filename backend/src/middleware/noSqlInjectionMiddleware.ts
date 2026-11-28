import type {
  Request,
  Response,
  NextFunction,
} from "express";

// ======================================
// SECURITY CONSTANTS
// ======================================

const MAX_DEPTH = 20;

const MAX_NODES = 10000;

const forbiddenKeys = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

// ======================================
// INSPECT REQUEST INPUT
// ======================================

function containsUnsafeInput(
  input: unknown,
): boolean {
  const stack: {
    value: unknown;
    depth: number;
  }[] = [
    {
      value: input,
      depth: 0,
    },
  ];

  let inspectedNodes = 0;

  while (stack.length > 0) {
    const current = stack.pop()!;

    inspectedNodes++;

    if (
      inspectedNodes > MAX_NODES ||
      current.depth > MAX_DEPTH
    ) {
      return true;
    }

    const value = current.value;

    if (
      value === null ||
      typeof value !== "object"
    ) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        stack.push({
          value: item,
          depth: current.depth + 1,
        });
      }

      continue;
    }

    const record = value as Record<
      string,
      unknown
    >;

    for (const key of Object.keys(record)) {
      // Reject MongoDB operators,
      // dotted paths and bracket syntax

      if (
        key.includes("$") ||
        key.includes(".") ||
        key.includes("[") ||
        key.includes("]") ||
        forbiddenKeys.has(key)
      ) {
        return true;
      }

      stack.push({
        value: record[key],
        depth: current.depth + 1,
      });
    }
  }

  return false;
}

// ======================================
// NOSQL INJECTION PROTECTION
// ======================================

export function preventNoSqlInjection(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (
    containsUnsafeInput(req.body) ||
    containsUnsafeInput(req.query)
  ) {
    res.status(400).json({
      success: false,

      message:
        "Request contains invalid or unsafe input",
    });

    return;
  }

  next();
}