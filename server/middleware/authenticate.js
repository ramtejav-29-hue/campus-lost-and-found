const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getConfig } = require('../config/env');
const { AppError } = require('./errors');

const ACCESS_COOKIE = 'campus_access';

async function authenticate(req, _res, next) {
  try {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) throw new AppError(401, 'AUTHENTICATION_REQUIRED', 'Sign in to continue.');
    const config = getConfig();
    const claims = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'], issuer: 'campusconnect', audience: 'campusconnect-web'
    });
    if (!claims.sub || !claims.jti || !Number.isInteger(claims.tokenVersion)) {
      throw new AppError(401, 'INVALID_SESSION', 'Your session is invalid. Please sign in again.');
    }
    const user = await User.findById(claims.sub);
    if (!user || user.accountStatus !== 'active' || user.tokenVersion !== claims.tokenVersion) {
      throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
    }
    req.user = user;
    req.auth = claims;
    req.accessToken = token;
    next();
  } catch (error) {
    if (error instanceof AppError) return next(error);
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      return next(new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.'));
    }
    next(error);
  }
}

function optionalAuthenticate(req, res, next) {
  if (!req.cookies?.[ACCESS_COOKIE]) return next();
  return authenticate(req, res, next);
}

module.exports = { authenticate, optionalAuthenticate, ACCESS_COOKIE };
