import { describe, expect, it } from "vitest";

import {
  isDeliveryAvailable,
} from "../../src/utils/deliveryAvailability";

const restaurant = {
  city: "Udaipur",
  deliveryAreas: [
    "Hiran Magri",
    "Surajpole",
    "Fatehpura",
  ],
};

describe("Delivery availability", () => {
  it.each([
    "Hiran Magri",
    "Surajpole",
    "Fatehpura",
  ])("should deliver to supported area %s", (area) => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area,
      }),
    ).toBe(true);
  });

  it("should reject unsupported areas", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area: "Unknown Area",
      }),
    ).toBe(false);
  });

  it("should reject a different city", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Jaipur",
        area: "Hiran Magri",
      }),
    ).toBe(false);
  });

  it("should support case-insensitive city matching", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "UDAIPUR",
        area: "Hiran Magri",
      }),
    ).toBe(true);
  });

  it("should support case-insensitive area matching", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area: "HIRAN MAGRI",
      }),
    ).toBe(true);
  });

  it("should trim customer location", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: " Udaipur ",
        area: " Hiran Magri ",
      }),
    ).toBe(true);
  });

  it("should normalize multiple spaces", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area: "Hiran    Magri",
      }),
    ).toBe(true);
  });

  it("should normalize restaurant location", () => {
    expect(
      isDeliveryAvailable(
        {
          city: " UDAIPUR ",
          deliveryAreas: [" HIRAN   MAGRI "],
        },
        {
          city: "Udaipur",
          area: "Hiran Magri",
        },
      ),
    ).toBe(true);
  });

  it("should reject partial area matches", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area: "Hiran",
      }),
    ).toBe(false);
  });

  it("should reject partial city matches", () => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udai",
        area: "Hiran Magri",
      }),
    ).toBe(false);
  });

  it.each([
    undefined,
    null,
    "",
    "   ",
  ])("should reject missing customer city %s", (city) => {
    expect(
      isDeliveryAvailable(restaurant, {
        city,
        area: "Hiran Magri",
      }),
    ).toBe(false);
  });

  it.each([
    undefined,
    null,
    "",
    "   ",
  ])("should reject missing customer area %s", (area) => {
    expect(
      isDeliveryAvailable(restaurant, {
        city: "Udaipur",
        area,
      }),
    ).toBe(false);
  });

  it.each([
    undefined,
    null,
    "",
    "   ",
  ])("should reject missing restaurant city %s", (city) => {
    expect(
      isDeliveryAvailable(
        {
          ...restaurant,
          city,
        },
        {
          city: "Udaipur",
          area: "Hiran Magri",
        },
      ),
    ).toBe(false);
  });

  it.each([
    undefined,
    null,
    [],
  ])(
    "should reject missing delivery areas %j",
    (deliveryAreas) => {
      expect(
        isDeliveryAvailable(
          {
            city: "Udaipur",
            deliveryAreas,
          },
          {
            city: "Udaipur",
            area: "Hiran Magri",
          },
        ),
      ).toBe(false);
    },
  );
});
