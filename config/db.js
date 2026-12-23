const mongoose = require('mongoose');

/**
 * Resolve and validate the MongoDB connection string.
 * The application intentionally uses only MONGODB_URI so local and hosted
 * environments have one unambiguous configuration contract.
 */
const getMongoUri = () => {
  const raw = process.env.MONGODB_URI;
  if (typeof raw !== 'string' || raw.trim() === '') {
    const err = new Error('MONGODB_URI is not configured.');
    err.statusCode = 503;
    err.details = {
      requiredEnvironmentVariable: 'MONGODB_URI',
      hint: 'Set MONGODB_URI in Render Environment settings or your local .env file.',
    };
    throw err;
  }

  // Remove accidental wrapping quotes from dashboard copy/paste.
  const uri = raw.trim().replace(/^['"]|['"]$/g, '');
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
    const err = new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://.');
    err.statusCode = 500;
    err.details = { requiredEnvironmentVariable: 'MONGODB_URI' };
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch (error) {
    const err = new Error('MONGODB_URI is not a valid MongoDB connection string.');
    err.statusCode = 500;
    err.details = { requiredEnvironmentVariable: 'MONGODB_URI' };
    throw err;
  }

  if (!parsed.hostname || parsed.pathname === '/' || parsed.pathname === '') {
    const err = new Error('MONGODB_URI must include a valid Atlas hostname and database name.');
    err.statusCode = 500;
    err.details = { requiredEnvironmentVariable: 'MONGODB_URI' };
    throw err;
  }

  if (/^mongodb\+srv:/i.test(uri) && (!parsed.username || !parsed.password)) {
    const err = new Error('MONGODB_URI must include the Atlas database username and password.');
    err.statusCode = 500;
    err.details = { requiredEnvironmentVariable: 'MONGODB_URI' };
    throw err;
  }

  return uri;
};

/**
 * MongoDB connection helper for both the local Node server and Netlify serverless functions.
 *
 * Serverless functions are stateless across invocations, so we cache the connection
 * promise on globalThis to avoid opening a new connection on every request.
 */
const connectDB = async () => {
  const uri = getMongoUri();

  // Reuse an existing live connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Reuse an in-flight connection attempt
  if (!globalThis.mongoConnectPromise) {
    console.log('Opening MongoDB connection using MONGODB_URI...');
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
    const safeMessage = String(error.message || 'Unknown MongoDB error').replace(
      /(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi,
      '$1***:***@'
    );
    console.error(`MongoDB connection error: ${safeMessage}`);
    throw error;
  }
};

module.exports = connectDB;
