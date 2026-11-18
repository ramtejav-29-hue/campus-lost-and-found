const dotenv = require('dotenv');
const path = require('node:path');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

function requiredSecret(name) {
  const value = process.env[name];
  if (!value || value.includes('replace_with_') || value.length < 32) {
    throw new Error(`${name} must be set to a unique random value of at least 32 characters.`);
  }
  return value;
}

function durationToMilliseconds(value) {
  const match = /^(\d+)(s|m|h|d)$/.exec(value || '15m');
  if (!match) throw new Error('JWT_EXPIRES_IN must use a duration such as 15m, 1h, or 1d.');
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return Number(match[1]) * multipliers[match[2]];
}

function getConfig() {
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
  const jwtSecret = requiredSecret('JWT_SECRET');
  const csrfSecret = requiredSecret('CSRF_SECRET');
  if (jwtSecret === csrfSecret) throw new Error('JWT_SECRET and CSRF_SECRET must be different values.');
  return {
    port: Number(process.env.PORT || 3000),
    mongoUri: process.env.MONGODB_URI,
    jwtSecret,
    csrfSecret,
    jwtExpiresIn,
    jwtMaxAge: durationToMilliseconds(jwtExpiresIn),
    nodeEnv: process.env.NODE_ENV || 'development',
    uploadDir: path.resolve(__dirname, '..', '..', process.env.UPLOAD_DIR || 'uploads'),
    maxUploadSizeBytes: Math.min(5, Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB) || 5)) * 1024 * 1024,
    clientOrigins: (process.env.CLIENT_ORIGINS || '')
      .split(',').map((origin) => origin.trim()).filter(Boolean)
  };
}

module.exports = { getConfig };
