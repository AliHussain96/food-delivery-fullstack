import {
  describe,
  expect,
  it,
} from "vitest";

import { z } from "zod";

import {
  imageFields,
  hasCreateImage,
  hasValidImageUpdate,
} from "../../src/validators/imageSchemas";

const IMAGE_ID = "507f1f77bcf86cd799439011";

const IMAGE_URL =
  "https://example.com/restaurant.webp";

const schema = z.object(imageFields).strict();

describe("Image field schemas", () => {
  it("should accept a valid image URL", () => {
    expect(
      schema.safeParse({
        image: IMAGE_URL,
      }).success,
    ).toBe(true);
  });

  it("should accept a valid image ID", () => {
    expect(
      schema.safeParse({
        imageId: IMAGE_ID,
      }).success,
    ).toBe(true);
  });

  it("should accept a null image ID", () => {
    expect(
      schema.safeParse({
        imageId: null,
      }).success,
    ).toBe(true);
  });

  it("should reject an invalid image ID", () => {
    expect(
      schema.safeParse({
        imageId: "invalid",
      }).success,
    ).toBe(false);
  });

  it("should reject an invalid image URL", () => {
    expect(
      schema.safeParse({
        image: "invalid-url",
      }).success,
    ).toBe(false);
  });

  it("should accept optional image fields", () => {
    expect(
      schema.safeParse({}).success,
    ).toBe(true);
  });
});

describe("Image creation validation", () => {
  it("should accept creation with an image URL", () => {
    expect(
      hasCreateImage({
        image: IMAGE_URL,
      }),
    ).toBe(true);
  });

  it("should accept creation with an image ID", () => {
    expect(
      hasCreateImage({
        imageId: IMAGE_ID,
      }),
    ).toBe(true);
  });

  it("should reject creation without an image", () => {
    expect(hasCreateImage({})).toBe(false);
  });

  it("should reject creation with a null image ID", () => {
    expect(
      hasCreateImage({
        imageId: null,
      }),
    ).toBe(false);
  });

  it("should reject creation with an empty image URL", () => {
    expect(
      hasCreateImage({
        image: "",
      }),
    ).toBe(false);
  });
});

describe("Image update validation", () => {
  it("should accept an update without image changes", () => {
    expect(
      hasValidImageUpdate({}),
    ).toBe(true);
  });

  it("should accept replacement with a new image ID", () => {
    expect(
      hasValidImageUpdate({
        imageId: IMAGE_ID,
      }),
    ).toBe(true);
  });

  it("should reject clearing an image ID without replacement", () => {
    expect(
      hasValidImageUpdate({
        imageId: null,
      }),
    ).toBe(false);
  });

  it("should accept clearing an image ID with a replacement URL", () => {
    expect(
      hasValidImageUpdate({
        imageId: null,
        image: IMAGE_URL,
      }),
    ).toBe(true);
  });

  it("should accept replacement with an external URL", () => {
    expect(
      hasValidImageUpdate({
        image: IMAGE_URL,
      }),
    ).toBe(true);
  });
});
