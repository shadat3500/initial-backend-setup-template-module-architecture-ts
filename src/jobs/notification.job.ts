import cron from 'node-cron';
import { logger } from '../middlewares/logger.middleware';
import colors from 'colors';

/**
 * Clean up old notifications
 */
export const cleanupOldNotificationsJob = cron.schedule(
  '0 2 * * *', // Every day at 2 AM
  async () => {
    try {
      logger.info(colors.blue('🔔 Running cleanup old notifications job'));
      // Add logic to clean up old notifications
      logger.info(colors.green('✅ Cleanup old notifications job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Cleanup old notifications job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

/**
 * Send reminder notifications
 */
export const sendReminderNotificationsJob = cron.schedule(
  '*/30 * * * *', // Every 30 minutes
  async () => {
    try {
      logger.info(colors.blue('🔔 Running send reminder notifications job'));
      // Add logic to send reminder notifications
      logger.info(colors.green('✅ Send reminder notifications job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Send reminder notifications job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

export default {
  cleanupOldNotificationsJob,
  sendReminderNotificationsJob,
};
