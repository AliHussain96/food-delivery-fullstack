import mongoose from "mongoose";

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

describe("MongoDB testing environment", () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("should connect to the test database", () => {
    expect(
      mongoose.connection.readyState,
    ).toBe(1);

    expect(
      mongoose.connection.name,
    ).toBe("foodnest_test");
  });

  it("should support MongoDB transactions", async () => {
    const session =
      await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const result =
          await mongoose.connection.db
            ?.collection("transaction_test")
            .insertOne(
              {
                name: "FoodNest Test",
              },
              {
                session,
              },
            );

        expect(result?.acknowledged).toBe(true);
      });

      const document =
        await mongoose.connection.db
          ?.collection("transaction_test")
          .findOne({
            name: "FoodNest Test",
          });

      expect(document).not.toBeNull();

      expect(document?.name).toBe(
        "FoodNest Test",
      );
    } finally {
      await session.endSession();
    }
  });
});
