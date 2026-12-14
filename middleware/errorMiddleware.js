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
  let statusCode = err.statusCode || 500;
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

  const response = {
    success: false,
    message,
  };

  if (details) response.details = details;

  // Include stack trace only in development for easier debugging
  if (process.env.NODE_ENV === 'development' && err.stack) {
    response.stack = err.stack;
  }

  // Log server-side errors (5xx) for visibility
  if (statusCode >= 500) {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json(response);
};

module.exports = { AppError, asyncHandler, notFound, errorHandler };
