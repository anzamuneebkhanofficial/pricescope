import mongoose from "mongoose";

let cachedConnection = global.mongooseConnection;

if (!cachedConnection) {
  cachedConnection = global.mongooseConnection = { conn: null, promise: null };
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    if (process.env.NODE_ENV === "test") {
      return null;
    }
    console.warn("[Database] MONGODB_URI is not defined. Running in detached mode.");
    return null;
  }

  if (cachedConnection.conn) {
    return cachedConnection.conn;
  }

  if (!cachedConnection.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    };

    cachedConnection.promise = mongoose.connect(uri, opts).then((mongooseInstance) => {
      console.log("[Database] Connected successfully to MongoDB");
      return mongooseInstance;
    });
  }

  try {
    cachedConnection.conn = await cachedConnection.promise;
  } catch (e) {
    cachedConnection.promise = null;
    console.error("[Database] MongoDB connection failed:", e.message);
    throw e;
  }

  return cachedConnection.conn;
}
