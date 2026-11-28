import mongoose from "mongoose";
import logger from "./logger";

const connectDB = async (): Promise<void> => {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    throw new Error("MONGODB_URI is not defined");
  }

  await mongoose.connect(mongoURI, {
    maxPoolSize: 20,
    minPoolSize: 2,

    serverSelectionTimeoutMS: 10000,

    connectTimeoutMS: 10000,

    socketTimeoutMS: 45000,

    maxIdleTimeMS: 60000,

    waitQueueTimeoutMS: 10000,
  });

  logger.info(
    {
      database: mongoose.connection.name,
      readyState: mongoose.connection.readyState,
    },
    "MongoDB connected successfully",
  );
};

export default connectDB;
