import cron from 'node-cron';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

/**
 * Generate daily analytics
 */
export const dailyAnalyticsJob = cron.schedule(
  '0 3 * * *', // Every day at 3 AM
  async () => {
    try {
      logger.info(colors.blue('📊 Running daily analytics job'));
      // Add analytics generation logic here
      logger.info(colors.green('✅ Daily analytics job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Daily analytics job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

/**
 * Weekly analytics report
 */
export const weeklyAnalyticsReportJob = cron.schedule(
  '0 8 * * 1', // Every Monday at 8 AM
  async () => {
    try {
      logger.info(colors.blue('📊 Running weekly analytics report job'));
      // Add weekly analytics report logic here
      logger.info(colors.green('✅ Weekly analytics report job completed'));
    } catch (error) {
      logger.error(colors.red('❌ Weekly analytics report job failed:'), error);
    }
  },
  {
    scheduled: false,
    timezone: 'UTC',
  }
);

export default {
  dailyAnalyticsJob,
  weeklyAnalyticsReportJob,
};
