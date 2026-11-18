const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const { register, login, getCsrfToken, getCurrentUser, updateCurrentUser, logout } = require('../controllers/authController');
const { authenticate } = require('../middleware/authenticate');
const { requireCsrf } = require('../middleware/csrf');
const { AppError } = require('../middleware/errors');
const { onlyAllowedFields, validateRequest } = require('../middleware/validateRequest');
const { requireAllowedOrigin } = require('../middleware/requestContext');
const { getConfig } = require('../config/env');

const router = express.Router();
const config = getConfig();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, _res, next) {
    next(new AppError(429, 'RATE_LIMITED', 'Too many authentication attempts. Please wait and try again.'));
  }
});

const validateName = body('fullName')
  .isString().withMessage('Name must be text.')
  .bail().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters.');
const validateEmail = body('email')
  .isString().withMessage('Email must be text.')
  .bail().trim().isEmail().withMessage('Enter a valid email address.')
  .bail().isLength({ max: 254 }).withMessage('Email must be at most 254 characters.')
  .normalizeEmail({ gmail_remove_dots: false, gmail_remove_subaddress: false, outlookdotcom_remove_subaddress: false, yahoo_remove_subaddress: false });
const validatePassword = body('password')
  .isString().withMessage('Password must be text.')
  .bail().isLength({ min: 12, max: 128 }).withMessage('Password must be between 12 and 128 characters.');

router.post('/auth/register', requireAllowedOrigin(config.clientOrigins), authRateLimit,
  onlyAllowedFields(['fullName', 'email', 'password']),
  [validateName, validateEmail, validatePassword], validateRequest, register);

router.post('/auth/login', requireAllowedOrigin(config.clientOrigins), authRateLimit,
  onlyAllowedFields(['email', 'password']),
  [validateEmail, validatePassword], validateRequest, login);

router.get('/auth/csrf', authenticate, getCsrfToken);
router.get('/auth/me', authenticate, getCurrentUser);
// Compatibility route for the existing user dashboard and earlier API contract.
router.get('/users/me', authenticate, getCurrentUser);
router.patch('/users/me', authenticate, requireAllowedOrigin(config.clientOrigins), requireCsrf, updateCurrentUser);
router.post('/auth/logout', authenticate, requireCsrf, logout);

module.exports = router;
