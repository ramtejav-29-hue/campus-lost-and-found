const { getConfig } = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/database');

async function startServer() {
  const config = getConfig();
  if (!config.mongoUri) throw new Error('MONGODB_URI is missing. Set it in your local .env file.');
  await connectDatabase(config.mongoUri);
  const app = require('./app');
  const server = await new Promise((resolve, reject) => {
    const httpServer = app.listen(config.port, () => resolve(httpServer));
    httpServer.once('error', reject);
  });
  console.log(`CampusConnect API listening on port ${server.address().port}.`);

  const shutdown = async (signal) => {
    console.log(`${signal} received; closing the server.`);
    server.close(async (error) => {
      if (error) console.error('HTTP server close failed:', error.message);
      await disconnectDatabase();
      process.exitCode = error ? 1 : 0;
    });
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    const missingCloudinary = error.name === 'Error'
      && error.message?.startsWith('Cloudinary image storage configuration is required outside local development. Missing: ');
    const safeMessage = missingCloudinary
      ? error.message
      : ['MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoNetworkError', 'MongoParseError'].includes(error.name)
      ? 'MongoDB connection failed. Check network access and database configuration.'
      : `Startup failed (${error.name || 'Error'}). Check the local configuration.`;
    console.error(`CampusConnect could not start: ${safeMessage}`);
    process.exit(1);
  });
}

module.exports = { startServer };
