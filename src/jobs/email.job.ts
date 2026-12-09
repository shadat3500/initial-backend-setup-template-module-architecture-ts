import cron from 'node-cron';
import { emailQueue } from '../queues/email.queue';
import { logger } from '../middlewares/logger.middleware';
import colors from 'colors';

/**
 * Send daily digest emails
 */
export const dailyDigestEmailJob = cron.schedule(
  '0 9 * * *', // Every day at 9 AM
  async () => {
    try {
      logger.info(colors.blue('📧 Running daily digest email job'));
      // Add logic to send daily digest emails
      logger.info(colors.green('✅ Daily digest email job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Daily digest email job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

/**
 * Send weekly newsletter
 */
export const weeklyNewsletterJob = cron.schedule(
  '0 10 * * 1', // Every Monday at 10 AM
  async () => {
    try {
      logger.info(colors.blue('📧 Running weekly newsletter job'));
      // Add logic to send weekly newsletters
      logger.info(colors.green('✅ Weekly newsletter job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Weekly newsletter job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

export default {
  dailyDigestEmailJob,
  weeklyNewsletterJob,
};
