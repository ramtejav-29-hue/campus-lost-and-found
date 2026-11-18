const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const User = require('../models/User');
const { getConfig } = require('../config/env');
const { AppError } = require('../middleware/errors');
const { ACCESS_COOKIE } = require('../middleware/authenticate');
const { CSRF_COOKIE, issueCsrfToken } = require('../middleware/csrf');

const COOKIE_SAME_SITE = 'strict';

function accessCookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: COOKIE_SAME_SITE,
    path: '/api/v1',
    maxAge: config.jwtMaxAge
  };
}

function csrfCookieOptions(config) {
  return {
    httpOnly: false,
    secure: config.nodeEnv === 'production',
    sameSite: COOKIE_SAME_SITE,
    path: '/',
    maxAge: 15 * 60 * 1000
  };
}

function safeUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role
  };
}

function setAccessCookie(res, user, config) {
  const tokenId = randomUUID();
  const accessToken = jwt.sign({
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: user.tokenVersion,
    jti: tokenId
  }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
    issuer: 'campusconnect',
    audience: 'campusconnect-web'
  });
  res.cookie(ACCESS_COOKIE, accessToken, accessCookieOptions(config));
}

async function register(req, res) {
  const config = getConfig();
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    fullName: req.body.fullName,
    email: req.body.email,
    passwordHash,
    role: 'student'
  });
  res.status(201).json({ user: safeUser(user) });
}

async function login(req, res) {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  const passwordMatches = user ? await bcrypt.compare(req.body.password, user.passwordHash) : false;
  if (!user || !passwordMatches || user.accountStatus !== 'active') {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  setAccessCookie(res, user, getConfig());
  res.status(200).json({ user: safeUser(user) });
}

async function getCsrfToken(req, res) {
  const config = getConfig();
  const token = issueCsrfToken(req.auth.sub, req.auth.jti, config.csrfSecret);
  res.cookie(CSRF_COOKIE, token, csrfCookieOptions(config));
  res.set('Cache-Control', 'no-store');
  res.status(200).json({ csrfToken: token });
}

function getCurrentUser(req, res) {
  res.status(200).json({ user: safeUser(req.user) });
}

async function updateCurrentUser(req, res) {
  const fields = Object.keys(req.body || {});
  if (fields.some((field) => field !== 'fullName')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Only the fullName field can be updated.', fields.filter((field) => field !== 'fullName').map((field) => ({ field, message: 'This field is not allowed.' })));
  }
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  if (fullName.length < 2 || fullName.length > 100) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Name must be between 2 and 100 characters.', [{ field: 'fullName', message: 'Name must be between 2 and 100 characters.' }]);
  }
  req.user.fullName = fullName;
  await req.user.save();
  res.status(200).json({ user: safeUser(req.user) });
}

async function logout(req, res) {
  const result = await User.updateOne(
    { _id: req.user._id, tokenVersion: req.auth.tokenVersion, accountStatus: 'active' },
    { $inc: { tokenVersion: 1 } }
  );
  if (result.modifiedCount !== 1) {
    throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }
  const config = getConfig();
  const accessOptions = accessCookieOptions(config);
  delete accessOptions.maxAge;
  res.clearCookie(ACCESS_COOKIE, accessOptions);
  const csrfOptions = csrfCookieOptions(config);
  delete csrfOptions.maxAge;
  res.clearCookie(CSRF_COOKIE, csrfOptions);
  res.status(204).end();
}

module.exports = { register, login, getCsrfToken, getCurrentUser, updateCurrentUser, logout, safeUser };
