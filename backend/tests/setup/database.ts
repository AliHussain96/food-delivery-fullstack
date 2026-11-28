import mongoose from "mongoose";

import {
  MongoMemoryReplSet,
} from "mongodb-memory-server";

let replicaSet:
  | MongoMemoryReplSet
  | undefined;

const DATABASE_NAME = "foodnest_test";

// ======================================
// CONNECT TEST DATABASE
// ======================================

export async function connectTestDB(): Promise<void> {
  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      "Test database requires NODE_ENV=test",
    );
  }

  if (mongoose.connection.readyState !== 0) {
    throw new Error(
      "An existing MongoDB connection was detected",
    );
  }

  replicaSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: "wiredTiger",
    },
  });

  const uri = replicaSet.getUri(DATABASE_NAME);

  process.env.MONGODB_URI = uri;

  try {
    await mongoose.connect(uri, {
      dbName: DATABASE_NAME,

      maxPoolSize: 5,

      serverSelectionTimeoutMS: 10000,
    });
  } catch (error) {
    await replicaSet.stop();

    replicaSet = undefined;

    throw error;
  }
}

// ======================================
// CLEAR TEST DATABASE
// ======================================

export async function clearTestDB(): Promise<void> {
  if (
    process.env.NODE_ENV !== "test" ||
    !replicaSet ||
    mongoose.connection.name !== DATABASE_NAME
  ) {
    throw new Error(
      "Refusing to clear a non-test database",
    );
  }

  const collections =
    mongoose.connection.collections;

  for (const collection of Object.values(
    collections,
  )) {
    await collection.deleteMany({});
  }
}

// ======================================
// DISCONNECT TEST DATABASE
// ======================================

export async function disconnectTestDB(): Promise<void> {
  if (!replicaSet) {
    return;
  }

  try {
    await mongoose.disconnect();
  } finally {
    await replicaSet.stop();

    replicaSet = undefined;

    process.env.MONGODB_URI =
      "mongodb://127.0.0.1:1/foodnest_test";
  }
}