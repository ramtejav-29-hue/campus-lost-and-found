const path = require('node:path');

async function startMemoryDev() {
  if ((process.env.NODE_ENV || 'development') === 'production') throw new Error('The in-memory development server cannot run in production.');
  process.env.NODE_ENV = 'development';
  process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(__dirname, '..', '..', 'tests', '.mongodb-binaries');
  if (process.platform === 'win32') process.env.MONGOMS_ARCH = 'x64';

  const { MongoMemoryServer } = require('mongodb-memory-server');
  const binary = { version: '7.0.14' };
  if (process.platform === 'win32') binary.arch = 'x64';
  const mongo = await MongoMemoryServer.create({ binary });
  process.env.MONGODB_URI = mongo.getUri('campusconnect_dev');
  const { connectDatabase, disconnectDatabase } = require('../config/database');
  const { getConfig } = require('../config/env');
  const { seedListings } = require('../seed/seedListings');
  let server;
  try {
    await seedListings();
    await connectDatabase(process.env.MONGODB_URI);
    const app = require('../app');
    const config = getConfig();
    server = await new Promise((resolve, reject) => {
      const httpServer = app.listen(config.port, () => resolve(httpServer));
      httpServer.once('error', reject);
    });
  } catch (error) {
    await disconnectDatabase().catch(() => {});
    await mongo.stop().catch(() => {});
    throw error;
  }

  process.stdout.write(`CampusConnect dev server listening on port ${server.address().port} with temporary MongoDB sample data.\n`);
  process.stdout.write('All database records are discarded when this process stops.\n');
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
    await mongo.stop();
  };
  process.once('SIGINT', () => { shutdown().catch(() => { process.exitCode = 1; }); });
  process.once('SIGTERM', () => { shutdown().catch(() => { process.exitCode = 1; }); });
  return { server, mongo, shutdown };
}

if (require.main === module) {
  startMemoryDev().catch((error) => {
    const message = ['MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoNetworkError', 'MongoParseError'].includes(error.name)
      ? 'The temporary MongoDB server could not start or connect.'
      : `Development startup failed (${error.name || 'Error'}). Check local configuration.`;
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { startMemoryDev };
