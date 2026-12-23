const mongoose = require('mongoose');

/**
 * Resolve the MongoDB connection string from supported environment variable names.
 * Supports common naming conventions used by local dev, Render, and other hosts.
 */
const getMongoUri = () => {
  const candidates = [
    'MONGODB_URI', // project default
    'MONGO_URI', // common alternative
    'MONGODB_URL', // common alternative
    'DATABASE_URL', // sometimes used for MongoDB
  ];

  for (const name of candidates) {
    const raw = process.env[name];
    if (typeof raw === 'string') {
      // Trim whitespace and accidental wrapping quotes from dashboard copy/paste.
      const value = raw.trim().replace(/^['"]|['"]$/g, '');
      if (value) {
        return { uri: value, source: name };
      }
    }
  }

  return { uri: '', source: null };
};

/**
 * MongoDB connection helper for both the local Node server and Netlify serverless functions.
 *
 * Serverless functions are stateless across invocations, so we cache the connection
 * promise on globalThis to avoid opening a new connection on every request.
 */
const connectDB = async () => {
  const { uri, source } = getMongoUri();

  if (!uri) {
    const err = new Error(
      'MongoDB connection string is not configured. Set MONGODB_URI (or MONGO_URI) in your environment variables.'
    );
    err.statusCode = 503;
    err.details = {
      envVarsChecked: ['MONGODB_URI', 'MONGO_URI', 'MONGODB_URL', 'DATABASE_URL'],
    };
    throw err;
  }

  // Reuse an existing live connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Reuse an in-flight connection attempt
  if (!globalThis.mongoConnectPromise) {
    console.log(`Opening MongoDB connection (using ${source})...`);
    globalThis.mongoConnectPromise = mongoose
      .connect(uri, {
        // Fail fast when Atlas/network is unreachable so requests don't hang too long
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        // Prefer IPv4 on hosts where IPv6 DNS causes Atlas connectivity issues
        family: 4,
        // Avoid unnecessary buffering delays when disconnected
        bufferCommands: false,
      })
      .catch((error) => {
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
    // If the cached promise somehow resolved to a bad state, allow retry next time.
    globalThis.mongoConnectPromise = null;
    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
