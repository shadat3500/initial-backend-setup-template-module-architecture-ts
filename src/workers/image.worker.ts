import { Job } from 'bull';
import { processingQueue, IProcessingJob, ProcessingJobType } from '../queues/processing.queue';
import colors from 'colors';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { logger } from '../middlewares/logger.middleware';

/**
 * Process image processing jobs
 */
processingQueue.process(async (job: Job<IProcessingJob>) => {
  try {
    const { type, userId, data } = job.data;

    if (type !== ProcessingJobType.IMAGE_PROCESSING) {
      return;
    }

    logger.info(colors.blue(`=� Processing image job ${job.id} for user ${userId}`));

    const { imagePath, width, height, quality } = data;

    // Generate different sizes
    const sizes = [
      { name: 'thumbnail', width: 150, height: 150 },
      { name: 'medium', width: 500, height: 500 },
      { name: 'large', width: 1200, height: 1200 },
    ];

    const results = [];

    for (const size of sizes) {
      const outputPath = path.join(
        path.dirname(imagePath),
        `${path.basename(imagePath, path.extname(imagePath))}_${size.name}${path.extname(imagePath)}`
      );

      await sharp(imagePath)
        .resize(size.width, size.height, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: quality || 80 })
        .toFile(outputPath);

      results.push({
        size: size.name,
        path: outputPath,
      });

      // Update progress
      job.progress(((sizes.indexOf(size) + 1) / sizes.length) * 100);
    }

    logger.info(colors.green(` Image processing completed for job ${job.id}`));
    return { success: true, results };
  } catch (error) {
    logger.error(colors.red(`L Image processing job ${job.id} failed:`), error);
    throw error;
  }
});

logger.info(colors.green(' Image worker started'));

export default processingQueue;
