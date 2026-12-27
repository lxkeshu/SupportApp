import mongoose from 'mongoose';

let connectionPromise = null;

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB.');
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose
      .connect(uri)
      .then((m) => m.connection)
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }
  return connectionPromise;
}

export async function disconnectDB() {
  connectionPromise = null;
  await mongoose.disconnect();
}
