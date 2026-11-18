class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, AppError);
  }
}

function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'The requested API endpoint was not found.'));
}

function errorHandler(error, req, res, _next) {
  const requestId = req.requestId;
  let status = error.status || error.statusCode || 500;
  let code = error.code || 'INTERNAL_SERVER_ERROR';
  let message = error.message || 'An unexpected server error occurred.';
  let details = error.details;

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON.';
    details = undefined;
  } else if (error.name === 'ValidationError') {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'One or more fields are invalid.';
    details = Object.values(error.errors || {}).map((entry) => ({ field: entry.path, message: entry.message }));
  } else if (error.code === 11000) {
    status = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with those values already exists.';
    details = undefined;
  } else if (error.name === 'MulterError') {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 422;
    code = error.code === 'LIMIT_FILE_SIZE' ? 'UPLOAD_TOO_LARGE' : 'INVALID_UPLOAD';
    message = error.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller.' : 'The image upload could not be accepted.';
    details = undefined;
  } else if (error.name === 'CastError') {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'One or more fields are invalid.';
    details = [{ field: error.path, message: 'Invalid value.' }];
  } else if (['MongoNetworkError', 'MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoNotConnectedError'].includes(error.name)) {
    status = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'The portal database is temporarily unavailable. Please try again later.';
    details = undefined;
  }

  if (status >= 500) {
    console.error(`[${requestId || 'no-request-id'}] ${error.name || 'Error'}${error.code !== undefined ? ` (${error.code})` : ''} occurred.`);
    if (status !== 503) {
      code = 'INTERNAL_SERVER_ERROR';
      message = 'An unexpected server error occurred.';
    }
    details = undefined;
  }

  if (res.headersSent) return;
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}), ...(requestId ? { requestId } : {}) } });
}

module.exports = { AppError, notFoundHandler, errorHandler };
