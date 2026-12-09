import Queue from 'bull';
import { config } from '../config';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

// Create email queue
export const emailQueue = new Queue('email', {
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
      delay: 2000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});

// Email job data interface
export interface IEmailJob {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  template?: string;
  context?: any;
}

/**
 * Add email to queue
 */
export const addEmailToQueue = async (emailData: IEmailJob, priority: number = 5): Promise<void> => {
  try {
    await emailQueue.add(emailData, {
      priority,
      attempts: 3,
    });
    logger.info(colors.blue(`=� Email job added to queue: ${emailData.subject}`));
  } catch (error) {
    logger.error(colors.red('Failed to add email to queue:'), error);
    throw error;
  }
};

/**
 * Add bulk emails to queue
 */
export const addBulkEmailsToQueue = async (emails: IEmailJob[]): Promise<void> => {
  try {
    const jobs = emails.map((email) => ({
      data: email,
      opts: { priority: 5 },
    }));
    await emailQueue.addBulk(jobs);
    logger.info(colors.blue(`=� ${emails.length} email jobs added to queue`));
  } catch (error) {
    logger.error(colors.red('Failed to add bulk emails to queue:'), error);
    throw error;
  }
};

// Event listeners
emailQueue.on('completed', (job) => {
  logger.info(colors.green(` Email job ${job.id} completed`));
});

emailQueue.on('failed', (job, err) => {
  logger.error(colors.red(`L Email job ${job?.id} failed:`), err);
});

emailQueue.on('stalled', (job) => {
  logger.warn(colors.yellow(`� Email job ${job.id} stalled`));
});

export default emailQueue;
