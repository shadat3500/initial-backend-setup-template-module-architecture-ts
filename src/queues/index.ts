import { logger } from '../middlewares/logger.middleware';
import emailQueue, { addEmailToQueue, addBulkEmailsToQueue, IEmailJob } from './email.queue';
import notificationQueue, {
  addNotificationToQueue,
  addBulkNotificationsToQueue,
  INotificationJob,
} from './notification.queue';
import processingQueue, {
  addProcessingJobToQueue,
  addImageProcessingJob,
  addVideoProcessingJob,
  addPDFGenerationJob,
  ProcessingJobType,
  IProcessingJob,
} from './processing.queue';
import colors from 'colors';

/**
 * Initialize all queues
 */
export const initializeQueues = (): void => {
  logger.info(colors.green(' Queues initialized successfully'));
};

/**
 * Close all queues gracefully
 */
export const closeQueues = async (): Promise<void> => {
  try {
    await Promise.all([
      emailQueue.close(),
      notificationQueue.close(),
      processingQueue.close(),
    ]);
    logger.info(colors.green(' All queues closed successfully'));
  } catch (error) {
    logger.error(colors.red('L Error closing queues:'), error);
    throw error;
  }
};

/**
 * Get queue status
 */
export const getQueuesStatus = async () => {
  try {
    const [emailCounts, notificationCounts, processingCounts] = await Promise.all([
      emailQueue.getJobCounts(),
      notificationQueue.getJobCounts(),
      processingQueue.getJobCounts(),
    ]);

    return {
      email: emailCounts,
      notification: notificationCounts,
      processing: processingCounts,
    };
  } catch (error) {
    logger.error(colors.red('L Error getting queue status:'), error);
    throw error;
  }
};

export {
  // Email queue
  emailQueue,
  addEmailToQueue,
  addBulkEmailsToQueue,
  IEmailJob,

  // Notification queue
  notificationQueue,
  addNotificationToQueue,
  addBulkNotificationsToQueue,
  INotificationJob,

  // Processing queue
  processingQueue,
  addProcessingJobToQueue,
  addImageProcessingJob,
  addVideoProcessingJob,
  addPDFGenerationJob,
  ProcessingJobType,
  IProcessingJob,
};

export default {
  initializeQueues,
  closeQueues,
  getQueuesStatus,
  emailQueue,
  notificationQueue,
  processingQueue,
};
