/**
 * Custom application error with an HTTP status code.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

const sanitizeErrorMessage = (value) =>
  String(value || '').replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, '$1***:***@');

/**
 * Wrap async route handlers so rejected promises are forwarded to next().
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * 404 handler for unknown routes.
 */
const notFound = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

/**
 * Centralized error handler.
 * Produces consistent JSON error responses.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || (err.status && Number(err.status)) || 500;
  let message = err.message || 'Internal Server Error';
  let details = err.details || null;

  // Mongoose bad ObjectId
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = 400;
    message = 'Invalid task ID format';
    details = { field: err.path, value: err.value };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON in request body';
  }

  // Duplicate key (unlikely here, but safe to handle)
  if (err.code === 11000) {
    statusCode = 400;
    message = 'Duplicate value for a unique field';
    details = err.keyValue;
  }

  const errorText = `${err.message || ''} ${err.reason?.message || ''}`;
  const isAuthenticationError =
    (err.name === 'MongoServerError' && err.code === 8000) ||
    /bad auth|authentication failed|auth error/i.test(errorText);

  if (isAuthenticationError) {
    statusCode = 503;
    message = 'Database authentication failed. Verify the MongoDB username/password in MONGODB_URI.';
    details = {
      reason: sanitizeErrorMessage(err.reason?.message || err.message),
      hint: 'In MongoDB Atlas, verify the database user and reset the password if needed. URL-encode special characters in the password.',
    };
  }

  // MongoDB connection/config errors (common on Render/Atlas misconfiguration)
  if (
    !isAuthenticationError &&
    (err.name === 'MongooseServerSelectionError' ||
      err.name === 'MongoNetworkError' ||
      err.name === 'MongoNetworkTimeoutError' ||
      /Could not connect to any servers in your MongoDB Atlas cluster/i.test(errorText))
  ) {
    statusCode = 503;
    message =
      'Database connection failed. Check your MongoDB Atlas connection string and Network Access IP allowlist.';
    details = {
      reason: sanitizeErrorMessage(err.reason?.message || err.message),
      hint:
        'On Render, set MONGODB_URI in Environment settings. In MongoDB Atlas, verify DB user/password and allow access from Render IPs (Network Access -> add 0.0.0.0/0 for testing, then tighten if you use static outbound IPs).',
    };
  }

  if (err.name === 'MongoParseError') {
    statusCode = 500;
    message = 'MongoDB connection string is invalid. Verify the MONGODB_URI format in your environment variables.';
    details = { reason: sanitizeErrorMessage(err.message) };
  }

  // If DB is disconnected and a query comes through, return a clear 503 instead of a generic 500
  if (err.name === 'MongooseError' && /buffering timed out|before initial connection/i.test(err.message)) {
    statusCode = 503;
    message = 'Database is not connected yet. Please try again after the database connection is established.';
  }

  const response = {
    success: false,
    message,
  };

  if (details) response.details = details;

  // Include stack trace only in development for easier debugging
  if (process.env.NODE_ENV === 'development' && err.stack) {
    response.stack = sanitizeErrorMessage(err.stack);
  }

  // Log server-side errors (5xx) for visibility
  if (statusCode >= 500) {
    console.error('[ERROR]', {
      name: err.name,
      code: err.code,
      message: sanitizeErrorMessage(err.message),
    });
  }

  res.status(statusCode).json(response);
};

module.exports = { AppError, asyncHandler, notFound, errorHandler };
