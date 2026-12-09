import Queue from 'bull';
import { config } from '../config';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

// Create notification queue
export const notificationQueue = new Queue('notification', {
  redis: {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    db: config.redis.db,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});

// Notification job data interface
export interface INotificationJob {
  userId: string | string[];
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR' | 'FRIEND_REQUEST' | 'POST_LIKE' | 'POST_COMMENT' | 'MESSAGE';
  data?: any;
  link?: string;
}

/**
 * Add notification to queue
 */
export const addNotificationToQueue = async (notificationData: INotificationJob, priority: number = 5): Promise<void> => {
  try {
    await notificationQueue.add(notificationData, {
      priority,
      attempts: 3,
    });
    logger.info(colors.blue(`= Notification job added to queue: ${notificationData.title}`));
  } catch (error) {
    logger.error(colors.red('Failed to add notification to queue:'), error);
    throw error;
  }
};

/**
 * Add bulk notifications to queue
 */
export const addBulkNotificationsToQueue = async (notifications: INotificationJob[]): Promise<void> => {
  try {
    const jobs = notifications.map((notification) => ({
      data: notification,
      opts: { priority: 5 },
    }));
    await notificationQueue.addBulk(jobs);
    logger.info(colors.blue(`= ${notifications.length} notification jobs added to queue`));
  } catch (error) {
    logger.error(colors.red('Failed to add bulk notifications to queue:'), error);
    throw error;
  }
};

// Event listeners
notificationQueue.on('completed', (job) => {
  logger.info(colors.green(` Notification job ${job.id} completed`));
});

notificationQueue.on('failed', (job, err) => {
  logger.error(colors.red(`L Notification job ${job?.id} failed:`), err);
});

notificationQueue.on('stalled', (job) => {
  logger.warn(colors.yellow(`� Notification job ${job.id} stalled`));
});

export default notificationQueue;
