import Queue from 'bull';
import { config } from '../config';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

// Create processing queue for heavy tasks
export const processingQueue = new Queue('processing', {
  redis: {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    db: config.redis.db,
  },
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 3000,
    },
    removeOnComplete: true,
    removeOnFail: false,
    timeout: 300000, // 5 minutes
  },
});

// Processing job types
export enum ProcessingJobType {
  IMAGE_PROCESSING = 'IMAGE_PROCESSING',
  VIDEO_PROCESSING = 'VIDEO_PROCESSING',
  PDF_GENERATION = 'PDF_GENERATION',
  DATA_EXPORT = 'DATA_EXPORT',
  ANALYTICS = 'ANALYTICS',
}

// Processing job data interface
export interface IProcessingJob {
  type: ProcessingJobType;
  userId: string;
  data: any;
  metadata?: any;
}

/**
 * Add processing job to queue
 */
export const addProcessingJobToQueue = async (jobData: IProcessingJob, priority: number = 5): Promise<void> => {
  try {
    await processingQueue.add(jobData, {
      priority,
      attempts: 2,
      timeout: 300000,
    });
    logger.info(colors.blue(`� Processing job added to queue: ${jobData.type}`));
  } catch (error) {
    logger.error(colors.red('Failed to add processing job to queue:'), error);
    throw error;
  }
};

/**
 * Add image processing job
 */
export const addImageProcessingJob = async (userId: string, imageData: any): Promise<void> => {
  await addProcessingJobToQueue({
    type: ProcessingJobType.IMAGE_PROCESSING,
    userId,
    data: imageData,
  });
};

/**
 * Add video processing job
 */
export const addVideoProcessingJob = async (userId: string, videoData: any): Promise<void> => {
  await addProcessingJobToQueue({
    type: ProcessingJobType.VIDEO_PROCESSING,
    userId,
    data: videoData,
  }, 3); // Higher priority
};

/**
 * Add PDF generation job
 */
export const addPDFGenerationJob = async (userId: string, pdfData: any): Promise<void> => {
  await addProcessingJobToQueue({
    type: ProcessingJobType.PDF_GENERATION,
    userId,
    data: pdfData,
  });
};

// Event listeners
processingQueue.on('completed', (job) => {
  logger.info(colors.green(` Processing job ${job.id} completed`));
});

processingQueue.on('failed', (job, err) => {
  logger.error(colors.red(`L Processing job ${job?.id} failed:`), err);
});

processingQueue.on('stalled', (job) => {
  logger.warn(colors.yellow(`� Processing job ${job.id} stalled`));
});

processingQueue.on('progress', (job, progress) => {
  logger.info(colors.blue(`� Processing job ${job.id} progress: ${progress}%`));
});

export default processingQueue;
