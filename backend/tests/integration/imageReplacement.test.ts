import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import mongoose from "mongoose";

import User from "../../src/models/User";
import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";
import UploadedImage from "../../src/models/UploadedImage";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  createTestUploadedImage,
} from "../setup/imageHelpers";

import {
  createWithImage,
  updateWithImage,
  deleteWithImage,
} from "../../src/services/imageCrudService";

let owner: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

const EXTERNAL_IMAGE =
  "https://example.com/restaurant.png";

beforeAll(async () => {
  await connectTestDB();

  await Promise.all([
    User.init(),
    Restaurant.init(),
    MenuItem.init(),
    UploadedImage.init(),
  ]);
});

beforeEach(async () => {
  owner = await createAuthenticatedUser(
    "restaurant_owner",
  );
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// TEST HELPERS
// ======================================

function restaurantData(
  overrides: Record<string, unknown> = {},
) {
  return {
    ownerId: owner.userId,

    name: "FoodNest Test Restaurant",

    cuisine: "Indian",

    description: "Fresh Indian food",

    deliveryTime: "25-35 mins",

    city: "Udaipur",

    area: "Hiran Magri",

    deliveryAreas: ["Hiran Magri"],

    ...overrides,
  };
}

function createRestaurant(
  body: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
) {
  return createWithImage(
    Restaurant,
    "restaurants",
    owner.userId,
    body,
    restaurantData(overrides),
  );
}

async function createManagedRestaurant() {
  const image = await createTestUploadedImage(
    owner.userId,
  );

  const restaurant = await createRestaurant({
    imageId: String(image._id),
  });

  return {
    image,
    restaurant,
  };
}

function updateRestaurant(
  id: mongoose.Types.ObjectId,
  body: Record<string, unknown>,
  updates: Record<string, unknown> = {},
) {
  return updateWithImage(
    Restaurant,
    "restaurants",
    owner.userId,
    { _id: id },
    body,
    updates,
  );
}

async function expectImageStatus(
  imageId: unknown,
  status: string,
) {
  const image = await UploadedImage.findById(
    imageId,
  );

  expect(image).not.toBeNull();
  expect(image?.status).toBe(status);

  return image;
}

// ======================================
// CREATE RECORDS WITH IMAGES
// ======================================

describe("Create records with images", () => {
  it("should create a restaurant with a managed image", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const saved = await Restaurant.findById(
      restaurant._id,
    );

    expect(saved?.image).toBe(image.url);

    expect(saved?.imagePublicId)
      .toBe(image.publicId);

    expect(String(saved?.imageId))
      .toBe(String(image._id));

    const attached = await expectImageStatus(
      image._id,
      "attached",
    );

    expect(String(attached?.attachedTo))
      .toBe(String(restaurant._id));
  });

  it("should create a restaurant with an external image", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    expect(restaurant.image)
      .toBe(EXTERNAL_IMAGE);

    expect(restaurant.imageId).toBeUndefined();

    expect(restaurant.imagePublicId)
      .toBeUndefined();

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(0);
  });

  it("should create a menu item with a managed image", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    const image = await createTestUploadedImage(
      owner.userId,
      "menu-items",
    );

    const menuItem = await createWithImage(
      MenuItem,
      "menu-items",
      owner.userId,
      {
        imageId: String(image._id),
      },
      {
        restaurantId: restaurant._id,
        name: "Paneer Tikka",
        description: "Grilled cottage cheese",
        price: 200,
        category: "Starters",
        isAvailable: true,
      },
    );

    expect(menuItem.image).toBe(image.url);

    expect(String(menuItem.imageId))
      .toBe(String(image._id));

    const attached = await expectImageStatus(
      image._id,
      "attached",
    );

    expect(String(attached?.attachedTo))
      .toBe(String(menuItem._id));
  });

  it("should reject creation without an image", async () => {
    await expect(
      createRestaurant({}),
    ).rejects.toMatchObject({
      statusCode: 400,
    });

    expect(
      await Restaurant.countDocuments(),
    ).toBe(0);
  });
});

// ======================================
// MANAGED IMAGE REPLACEMENT
// ======================================

describe("Managed image replacement", () => {
  it("should replace an existing managed image", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const replacement =
      await createTestUploadedImage(
        owner.userId,
      );

    const updated = await updateRestaurant(
      restaurant._id,
      {
        imageId: String(replacement._id),
      },
    );

    expect(updated?.image)
      .toBe(replacement.url);

    expect(String(updated?.imageId))
      .toBe(String(replacement._id));

    const previous = await expectImageStatus(
      image._id,
      "detached",
    );

    expect(previous?.attachedTo).toBeUndefined();

    expect(previous?.detachedAt)
      .toBeInstanceOf(Date);

    const attached = await expectImageStatus(
      replacement._id,
      "attached",
    );

    expect(String(attached?.attachedTo))
      .toBe(String(restaurant._id));
  });

  it("should replace a managed image with an external URL", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    await updateRestaurant(
      restaurant._id,
      {
        imageId: null,
        image: EXTERNAL_IMAGE,
      },
    );

    const saved = await Restaurant.findById(
      restaurant._id,
    );

    expect(saved?.image).toBe(EXTERNAL_IMAGE);
    expect(saved?.imageId).toBeUndefined();

    expect(saved?.imagePublicId)
      .toBeUndefined();

    await expectImageStatus(
      image._id,
      "detached",
    );
  });

  it("should replace an external URL with a managed image", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    const image = await createTestUploadedImage(
      owner.userId,
    );

    const updated = await updateRestaurant(
      restaurant._id,
      {
        imageId: String(image._id),
      },
    );

    expect(updated?.image).toBe(image.url);

    expect(String(updated?.imageId))
      .toBe(String(image._id));

    await expectImageStatus(
      image._id,
      "attached",
    );
  });

  it("should reject clearing an image without replacement", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    await expect(
      updateRestaurant(
        restaurant._id,
        { imageId: null },
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
    });

    await expectImageStatus(
      image._id,
      "attached",
    );
  });
});

// ======================================
// PRESERVE EXISTING IMAGE
// ======================================

describe("Preserving existing images", () => {
  it("should preserve images during normal updates", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const updated = await updateRestaurant(
      restaurant._id,
      {},
      {
        name: "Updated Restaurant",
      },
    );

    expect(updated?.name)
      .toBe("Updated Restaurant");

    expect(String(updated?.imageId))
      .toBe(String(image._id));

    await expectImageStatus(
      image._id,
      "attached",
    );
  });

  it("should preserve the same attached image ID", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const updated = await updateRestaurant(
      restaurant._id,
      {
        imageId: String(image._id),
      },
    );

    expect(updated?.image).toBe(image.url);

    const attached = await expectImageStatus(
      image._id,
      "attached",
    );

    expect(attached?.detachedAt)
      .toBeUndefined();
  });

  it("should preserve the existing image URL", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const updated = await updateRestaurant(
      restaurant._id,
      {
        image: image.url,
      },
    );

    expect(String(updated?.imageId))
      .toBe(String(image._id));

    await expectImageStatus(
      image._id,
      "attached",
    );
  });

  it("should reject an invalid existing association", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    await UploadedImage.updateOne(
      { _id: image._id },
      {
        $set: {
          attachedTo:
            new mongoose.Types.ObjectId(),
        },
      },
    );

    await expect(
      updateRestaurant(
        restaurant._id,
        {
          imageId: String(image._id),
        },
      ),
    ).rejects.toMatchObject({
      statusCode: 409,

      message:
        "Existing image association is invalid",
    });
  });
});

// ======================================
// MENU ITEM IMAGE REPLACEMENT
// ======================================

describe("Menu item image replacement", () => {
  it("should replace and detach menu item images", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    const original = await createTestUploadedImage(
      owner.userId,
      "menu-items",
    );

    const replacement =
      await createTestUploadedImage(
        owner.userId,
        "menu-items",
      );

    const menuItem = await createWithImage(
      MenuItem,
      "menu-items",
      owner.userId,
      {
        imageId: String(original._id),
      },
      {
        restaurantId: restaurant._id,
        name: "Veg Burger",
        description: "Fresh vegetable burger",
        price: 150,
        category: "Burger",
        isAvailable: true,
      },
    );

    const updated = await updateWithImage(
      MenuItem,
      "menu-items",
      owner.userId,
      { _id: menuItem._id },
      {
        imageId: String(replacement._id),
      },
      {},
    );

    expect(updated?.image)
      .toBe(replacement.url);

    await expectImageStatus(
      original._id,
      "detached",
    );

    await expectImageStatus(
      replacement._id,
      "attached",
    );
  });
});

// ======================================
// TRANSACTION ROLLBACK
// ======================================

describe("Image transaction rollback", () => {
  it("should roll back attachment when creation fails", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    await expect(
      createRestaurant(
        {
          imageId: String(image._id),
        },
        {
          name: "",
        },
      ),
    ).rejects.toThrow();

    expect(
      await Restaurant.countDocuments(),
    ).toBe(0);

    const pending = await expectImageStatus(
      image._id,
      "pending",
    );

    expect(pending?.attachedTo)
      .toBeUndefined();
  });

  it("should roll back replacement when update fails", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const replacement =
      await createTestUploadedImage(
        owner.userId,
      );

    await expect(
      updateRestaurant(
        restaurant._id,
        {
          imageId: String(replacement._id),
        },
        {
          name: "",
        },
      ),
    ).rejects.toThrow();

    const saved = await Restaurant.findById(
      restaurant._id,
    );

    expect(String(saved?.imageId))
      .toBe(String(image._id));

    await expectImageStatus(
      image._id,
      "attached",
    );

    await expectImageStatus(
      replacement._id,
      "pending",
    );
  });

  it("should preserve original image when replacement is unauthorized", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    const otherOwner =
      await createAuthenticatedUser(
        "restaurant_owner",
      );

    const replacement =
      await createTestUploadedImage(
        otherOwner.userId,
      );

    await expect(
      updateRestaurant(
        restaurant._id,
        {
          imageId: String(replacement._id),
        },
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    await expectImageStatus(
      image._id,
      "attached",
    );

    await expectImageStatus(
      replacement._id,
      "pending",
    );

    const saved = await Restaurant.findById(
      restaurant._id,
    );

    expect(String(saved?.imageId))
      .toBe(String(image._id));
  });

  it("should not claim images for nonexistent records", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    const updated = await updateRestaurant(
      new mongoose.Types.ObjectId(),
      {
        imageId: String(image._id),
      },
    );

    expect(updated).toBeNull();

    await expectImageStatus(
      image._id,
      "pending",
    );
  });
});

// ======================================
// DELETE RECORDS WITH IMAGES
// ======================================

describe("Deleting records with images", () => {
  it("should detach an image when a restaurant is deleted", async () => {
    const { image, restaurant } =
      await createManagedRestaurant();

    await deleteWithImage(
      Restaurant,
      "restaurants",
      { _id: restaurant._id },
    );

    expect(
      await Restaurant.findById(restaurant._id),
    ).toBeNull();

    const detached = await expectImageStatus(
      image._id,
      "detached",
    );

    expect(detached?.attachedTo)
      .toBeUndefined();

    expect(detached?.detachedAt)
      .toBeInstanceOf(Date);
  });

  it("should delete records with external images", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    await deleteWithImage(
      Restaurant,
      "restaurants",
      { _id: restaurant._id },
    );

    expect(
      await Restaurant.findById(restaurant._id),
    ).toBeNull();
  });

  it("should return null for nonexistent records", async () => {
    const result = await deleteWithImage(
      Restaurant,
      "restaurants",
      {
        _id: new mongoose.Types.ObjectId(),
      },
    );

    expect(result).toBeNull();
  });

  it("should detach an image when a menu item is deleted", async () => {
    const restaurant = await createRestaurant({
      image: EXTERNAL_IMAGE,
    });

    const image = await createTestUploadedImage(
      owner.userId,
      "menu-items",
    );

    const menuItem = await createWithImage(
      MenuItem,
      "menu-items",
      owner.userId,
      {
        imageId: String(image._id),
      },
      {
        restaurantId: restaurant._id,
        name: "Veg Pizza",
        description: "Fresh vegetable pizza",
        price: 250,
        category: "Pizza",
        isAvailable: true,
      },
    );

    await deleteWithImage(
      MenuItem,
      "menu-items",
      {
        _id: menuItem._id,
      },
    );

    expect(
      await MenuItem.findById(menuItem._id),
    ).toBeNull();

    await expectImageStatus(
      image._id,
      "detached",
    );
  });
});

// ======================================
// CONCURRENT IMAGE ATTACHMENT
// ======================================

describe("Concurrent image attachment", () => {
  it("should prevent one image from attaching to multiple restaurants", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    const results = await Promise.allSettled([
      createRestaurant(
        {
          imageId: String(image._id),
        },
        {
          name: "Restaurant One",
        },
      ),

      createRestaurant(
        {
          imageId: String(image._id),
        },
        {
          name: "Restaurant Two",
        },
      ),
    ]);

    const successful = results.filter(
      (result) => result.status === "fulfilled",
    );

    const rejected = results.filter(
      (result) => result.status === "rejected",
    );

    expect(successful).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    if (rejected[0].status === "rejected") {
      expect(rejected[0].reason)
        .toMatchObject({
          statusCode: 409,
        });
    }

    expect(
      await Restaurant.countDocuments(),
    ).toBe(1);

    const restaurant =
      await Restaurant.findOne();

    const attached = await expectImageStatus(
      image._id,
      "attached",
    );

    expect(String(attached?.attachedTo))
      .toBe(String(restaurant?._id));
  });
});
