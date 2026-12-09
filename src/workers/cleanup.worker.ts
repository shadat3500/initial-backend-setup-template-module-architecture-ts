
import colors from 'colors';
import fs from 'fs';
import path from 'path';
import { logger } from '../middlewares/logger.middleware';

/**
 * Cleanup old files and temporary data
 */
export const cleanupOldFiles = async (directory: string, maxAgeDays: number = 7): Promise<void> => {
  try {
    const files = fs.readdirSync(directory);
    const now = Date.now();
    const maxAge = maxAgeDays * 24 * 60 * 60 * 1000;

    let deletedCount = 0;

    for (const file of files) {
      const filePath = path.join(directory, file);
      const stats = fs.statSync(filePath);

      if (now - stats.mtimeMs > maxAge) {
        fs.unlinkSync(filePath);
        deletedCount++;
      }
    }

    logger.info(colors.green(`✅ Cleaned up ${deletedCount} old files from ${directory}`));
  } catch (error) {
    logger.error(colors.red(`❌ Cleanup failed for ${directory}:`), error);
    throw error;
  }
};

/**
 * Cleanup temporary uploads
 */
export const cleanupTempUploads = async (): Promise<void> => {
  const tempDir = path.join(__dirname, '../../uploads/temp');
  if (fs.existsSync(tempDir)) {
    await cleanupOldFiles(tempDir, 1); // Delete files older than 1 day
  }
};

/**
 * Cleanup old logs
 */
export const cleanupOldLogs = async (): Promise<void> => {
  const logsDir = path.join(__dirname, '../../logs');
  if (fs.existsSync(logsDir)) {
    await cleanupOldFiles(logsDir, 30); // Delete logs older than 30 days
  }
};

logger.info(colors.green('✅ Cleanup worker started'));

export default {
  cleanupOldFiles,
  cleanupTempUploads,
  cleanupOldLogs,
};
