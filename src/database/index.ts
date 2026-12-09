import {
  connectDatabase,
  closeDatabase,
  isDatabaseConnected,
  getDatabaseState,
} from '../config/database';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

/**
 * Initialize database connection
 */
export const initDatabase = async (): Promise<void> => {
  try {
    await connectDatabase();
    logger.info(colors.green(' Database initialized'));
  } catch (error) {
    logger.error(colors.red('L Database initialization failed:'), error);
    throw error;
  }
};

/**
 * Close database connection
 */
export const shutdownDatabase = async (): Promise<void> => {
  try {
    await closeDatabase();
    logger.info(colors.yellow('� Database connection closed'));
  } catch (error) {
    logger.error(colors.red('L Error closing database:'), error);
    throw error;
  }
};

export {
  connectDatabase,
  closeDatabase,
  isDatabaseConnected,
  getDatabaseState,
};

export default {
  initDatabase,
  shutdownDatabase,
  connectDatabase,
  closeDatabase,
  isDatabaseConnected,
  getDatabaseState,
};
