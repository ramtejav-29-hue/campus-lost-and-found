const { AppError } = require('../middleware/errors');

function parsePagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Page must be a positive integer and limit must be between 1 and 50.');
  }
  return { page, limit, skip: (page - 1) * limit };
}

function pageMeta(page, limit, totalItems) {
  return { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertQueryKeys(query, allowed) {
  const unexpected = Object.keys(query || {}).filter((key) => !allowed.includes(key));
  if (unexpected.length) throw new AppError(422, 'VALIDATION_ERROR', 'Request contains unsupported query parameters.', unexpected.map((field) => ({ field, message: 'This query parameter is not supported.' })));
}

module.exports = { parsePagination, pageMeta, escapeRegex, assertQueryKeys };
