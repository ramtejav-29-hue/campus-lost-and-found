const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { getConfig } = require('./config/env');
const { mongoose } = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const portalRoutes = require('./routes/portalRoutes');
const { AppError, notFoundHandler, errorHandler } = require('./middleware/errors');
const { requestContext, createCorsMiddleware } = require('./middleware/requestContext');

const config = getConfig();
const app = express();

app.disable('x-powered-by');
app.use(requestContext);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(createCorsMiddleware(config.clientOrigins));
app.use(express.json({ limit: '1mb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '1mb', parameterLimit: 30 }));

app.get('/api/v1/health', (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable',
    database: connected ? 'connected' : 'disconnected',
    requestId: res.get('X-Request-Id')
  });
});
app.use('/api/v1', authRoutes);
app.use('/api/v1', portalRoutes);
app.use('/api/v1', notFoundHandler);

const clientDirectory = path.resolve(__dirname, '..', 'client');
app.use('/uploads', express.static(config.uploadDir, { dotfiles: 'deny', index: false, fallthrough: false, maxAge: config.nodeEnv === 'production' ? '1h' : 0 }));
app.use(express.static(clientDirectory, { index: false, maxAge: config.nodeEnv === 'production' ? '1h' : 0 }));
app.get('/', (_req, res) => res.redirect(302, '/pages/index.html'));

app.use((req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'The requested page was not found.')));
app.use(errorHandler);

module.exports = app;
