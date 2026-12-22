const mongoose = require('mongoose');

/**
 * Send a standardized success JSON response.
 */
function sendSuccess(res, statusCode, message, data = null, extra = {}) {
  const payload = {
    success: true,
    message,
    ...extra,
  };
  if (data !== null && data !== undefined) {
    payload.data = data;
  }
  return res.status(statusCode).json(payload);
}

/**
 * Send a standardized error JSON response.
 */
function sendError(res, statusCode, message, extra = {}) {
  return res.status(statusCode).json({
    success: false,
    message,
    ...extra,
  });
}

/**
 * Middleware to ensure MongoDB is connected before running database queries.
 * Returns 503 immediately instead of letting requests time out during buffering.
 */
function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return sendError(
      res,
      503,
      'Database is not connected. Configure MONGO_URI in backend/.env and restart the server.'
    );
  }
  return next();
}

/**
 * 404 Not Found middleware for unmatched API routes.
 */
function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

/**
 * Global error-handling middleware formatting Mongoose, MongoDB, and custom errors
 * into consistent { success: false, message } JSON responses.
 */
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors;

  // Invalid MongoDB ObjectId (CastError)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'ID'} format: "${err.value}"`;
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    errors = Object.values(err.errors).map((e) => e.message);
    message = errors[0] || 'Validation failed';
  }

  // MongoDB duplicate key error (e.g. duplicate groupCode)
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyValue || {})[0] || 'field';
    const duplicateValue = err.keyValue ? err.keyValue[duplicateField] : '';
    message = `Duplicate value for ${duplicateField}: "${duplicateValue}" already exists`;
  }

  // MongoDB network/server selection errors
  if (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError'
  ) {
    statusCode = 503;
    message = 'Database connection error. Please verify MongoDB availability.';
  }

  const isProd = process.env.NODE_ENV === 'production';
  const rawMessage = String(err.message || 'Internal Server Error').replace(
    /mongodb(\+srv)?:\/\/[^\s'"]+/gi,
    '[REDACTED_MONGO_URI]'
  );
  const safeMessage = isProd && statusCode >= 500 ? 'Internal Server Error' : rawMessage;

  if (statusCode >= 500) {
    console.error(`[API ${statusCode}]`, rawMessage);
  }

  const responseBody = {
    success: false,
    message: statusCode >= 500 ? safeMessage : message,
  };

  if (errors && errors.length > 0) {
    responseBody.errors = errors;
  }

  return res.status(statusCode).json(responseBody);
}

module.exports = {
  sendSuccess,
  sendError,
  requireDatabase,
  notFound,
  errorHandler,
};
