const { validationResult } = require('express-validator');
const { AppError } = require('./errors');

function onlyAllowedFields(fields) {
  const allowed = new Set(fields);
  return (req, _res, next) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return next(new AppError(422, 'VALIDATION_ERROR', 'Request body must be a JSON object.'));
    }
    const unknown = Object.keys(body).filter((field) => !allowed.has(field));
    if (unknown.length) {
      return next(new AppError(422, 'VALIDATION_ERROR', 'Request contains unsupported fields.', unknown.map((field) => ({ field, message: 'This field is not allowed.' }))));
    }
    next();
  };
}

function validateRequest(req, _res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return next(new AppError(422, 'VALIDATION_ERROR', 'One or more fields are invalid.', result.array().map(({ path, msg }) => ({ field: path, message: msg }))));
  }
  next();
}

module.exports = { onlyAllowedFields, validateRequest };
