import mongoose from 'mongoose';
import { config } from './index';
import colors from 'colors';
import { errorLogger, logger } from '../middlewares/logger.middleware';

// Database connection options
const dbOptions = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  family: 4,
};

/**
 * Connect to MongoDB database
 */
export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(config.database.mongoUrl as string, dbOptions);
    logger.info(colors.green(' Database connected successfully'));

    // Set up mongoose connection event listeners
    mongoose.connection.on('connected', () => {
      logger.info(colors.green('MongoDB connected'));
    });

    mongoose.connection.on('error', (error) => {
      errorLogger.error(colors.red('MongoDB connection error:'), error);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn(colors.yellow('MongoDB disconnected'));
    });

    mongoose.connection.on('reconnected', () => {
      logger.info(colors.green('MongoDB reconnected'));
    });
  } catch (error) {
    errorLogger.error(colors.red('L Failed to connect to Database'), error);
    throw error;
  }
};

/**
 * Close database connection
 */
export const closeDatabase = async (): Promise<void> => {
  try {
    await mongoose.connection.close();
    logger.info(colors.yellow('Database connection closed'));
  } catch (error) {
    errorLogger.error(colors.red('Error closing database connection:'), error);
    throw error;
  }
};

/**
 * Check if database is connected
 */
export const isDatabaseConnected = (): boolean => {
  return mongoose.connection.readyState === 1;
};

/**
 * Get database connection state
 */
export const getDatabaseState = (): string => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  return states[mongoose.connection.readyState] || 'unknown';
};

export default {
  connectDatabase,
  closeDatabase,
  isDatabaseConnected,
  getDatabaseState,
};
