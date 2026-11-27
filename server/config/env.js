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
  const nodeEnv = process.env.NODE_ENV || 'development';
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
  const jwtSecret = requiredSecret('JWT_SECRET');
  const csrfSecret = requiredSecret('CSRF_SECRET');
  if (jwtSecret === csrfSecret) throw new Error('JWT_SECRET and CSRF_SECRET must be different values.');
  const cloudinary = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || ''
  };
  if (!['development', 'test'].includes(nodeEnv)) {
    const missingCloudinary = [
      ['CLOUDINARY_CLOUD_NAME', cloudinary.cloudName],
      ['CLOUDINARY_API_KEY', cloudinary.apiKey],
      ['CLOUDINARY_API_SECRET', cloudinary.apiSecret]
    ].filter(([, value]) => !value.trim()).map(([name]) => name);
    if (missingCloudinary.length) {
      throw new Error(`Cloudinary image storage configuration is required outside local development. Missing: ${missingCloudinary.join(', ')}.`);
    }
  }
  const configuredOrigins = (process.env.CLIENT_ORIGINS || '')
    .split(',').map((origin) => origin.trim()).filter(Boolean);
  const developmentOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5500',
    'http://127.0.0.1:5500'
  ];
  const isLocalEnvironment = nodeEnv === 'development' || nodeEnv === 'test';
  const clientOrigins = isLocalEnvironment
    ? [...new Set([...configuredOrigins, ...developmentOrigins])]
    : configuredOrigins.filter((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol === 'https:' && parsed.origin === origin;
      } catch {
        return false;
      }
    });
  return {
    port: Number(process.env.PORT || 3000),
    mongoUri: process.env.MONGODB_URI,
    jwtSecret,
    csrfSecret,
    cloudinary,
    jwtExpiresIn,
    jwtMaxAge: durationToMilliseconds(jwtExpiresIn),
    nodeEnv,
    uploadDir: path.resolve(__dirname, '..', '..', process.env.UPLOAD_DIR || 'uploads'),
    maxUploadSizeBytes: Math.min(5, Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB) || 5)) * 1024 * 1024,
    clientOrigins
  };
}

module.exports = { getConfig };
