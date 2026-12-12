import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

let isConnecting = false;
let lastDbError: string | null = null;

export const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

export const getDbStatus = (): {
  connected: boolean;
  state: 'connected' | 'connecting' | 'missing_uri' | 'error' | 'disconnected';
  error?: string;
} => {
  if (mongoose.connection.readyState === 1) {
    return { connected: true, state: 'connected' };
  }
  if (!process.env.MONGO_URI) {
    return {
      connected: false,
      state: 'missing_uri',
      error: 'MONGO_URI environment variable is not configured.',
    };
  }
  if (isConnecting) {
    return { connected: false, state: 'connecting' };
  }
  if (lastDbError) {
    return { connected: false, state: 'error', error: lastDbError };
  }
  return { connected: false, state: 'disconnected' };
};

let listenersAttached = false;

export const connectDB = async (): Promise<boolean> => {
  const mongoURI = process.env.MONGO_URI;

  if (!mongoURI) {
    lastDbError = 'MONGO_URI environment variable is not configured.';
    console.warn('⚠️  [DATABASE WARNING]: MONGO_URI is not set in environment variables.');
    console.warn('👉 Please configure MONGO_URI in your .env or Render Web Service Environment settings.');
    return false;
  }

  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.connection.on('connected', () => {
      lastDbError = null;
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  [MongoDB Disconnected]: Connection lost.');
    });
    mongoose.connection.on('error', (err) => {
      lastDbError = err.message;
    });
  }

  if (mongoose.connection.readyState === 1) {
    lastDbError = null;
    return true;
  }

  if (isConnecting) {
    return false;
  }

  isConnecting = true;

  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 10000,
    });
    console.log(`✅ [MongoDB Connected]: ${conn.connection.host} / ${conn.connection.name}`);
    lastDbError = null;
    isConnecting = false;
    return true;
  } catch (error: any) {
    lastDbError = error.message || 'Unable to connect to MongoDB.';
    console.error(`❌ [MongoDB Connection Warning]: ${error.message}`);
    console.log('🔄 Will retry MongoDB connection in 5 seconds...');
    isConnecting = false;
    setTimeout(() => {
      connectDB().catch(() => {});
    }, 5000);
    return false;
  }
};
