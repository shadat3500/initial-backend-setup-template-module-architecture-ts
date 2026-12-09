
import colors from 'colors';

// Import all workers
import './email.worker';
import './image.worker';
import './report.worker';
import cleanupWorker from './cleanup.worker';
import { logger } from '../middlewares/logger.middleware';

/**
 * Initialize all workers
 */
export const initializeWorkers = (): void => {
  logger.info(colors.green(' All workers initialized successfully'));
};

/**
 * Export cleanup worker functions
 */
export const { cleanupOldFiles, cleanupTempUploads, cleanupOldLogs } = cleanupWorker;

export default {
  initializeWorkers,
  cleanupOldFiles,
  cleanupTempUploads,
  cleanupOldLogs,
};
