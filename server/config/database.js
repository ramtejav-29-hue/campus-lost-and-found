const mongoose = require('mongoose');

async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI is required to connect to MongoDB.');
  mongoose.set('strictQuery', true);
  const connection = mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: true
  });
  let timedOut = false;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      const error = new Error('MongoDB connection attempt exceeded its overall time limit.');
      error.name = 'MongoServerSelectionError';
      reject(error);
    }, 15000);
  });
  try {
    await Promise.race([connection, deadline]);
    return mongoose.connection;
  } catch (error) {
    if (timedOut) connection.then(() => mongoose.disconnect()).catch(() => {});
    await Promise.race([
      mongoose.disconnect().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 750))
    ]);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase, mongoose };
