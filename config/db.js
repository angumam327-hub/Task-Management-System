const mongoose = require('mongoose');

/**
 * MongoDB connection helper for both the local Node server and Netlify serverless functions.
 *
 * Serverless functions are stateless across invocations, so we cache the connection
 * promise on globalThis to avoid opening a new connection on every request.
 */
const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is not defined. Set it in .env locally and as a Netlify environment variable.');
  }

  // Reuse an existing live connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Reuse an in-flight connection attempt
  if (!globalThis.mongoConnectPromise) {
    console.log('Opening MongoDB connection...');
    globalThis.mongoConnectPromise = mongoose.connect(uri, {
      // Keep serverless-friendly timeouts
      serverSelectionTimeoutMS: 10000,
      // Avoid unnecessary buffering delays when disconnected
      bufferCommands: false,
    }).catch((error) => {
      // Clear cache on failure so a later invocation can retry
      globalThis.mongoConnectPromise = null;
      throw error;
    });
  }

  try {
    const conn = await globalThis.mongoConnectPromise;
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn.connection;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
