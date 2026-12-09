import { Job } from 'bull';
import { processingQueue, IProcessingJob, ProcessingJobType } from '../queues/processing.queue';
import colors from 'colors';
import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { logger } from '../middlewares/logger.middleware';

/**
 * Process PDF generation jobs
 */
processingQueue.process(async (job: Job<IProcessingJob>) => {
  try {
    const { type, userId, data } = job.data;

    if (type !== ProcessingJobType.PDF_GENERATION) {
      return;
    }

    logger.info(colors.blue(`📄 Processing PDF generation job ${job.id} for user ${userId}`));

    const { title, content, outputPath } = data;

    // Create PDF
    const doc = new PDFDocument();
    const writeStream = fs.createWriteStream(outputPath);

    doc.pipe(writeStream);

    // Add content
    doc.fontSize(20).text(title, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(content);

    doc.end();

    // Wait for PDF to be written
    await new Promise((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });

    logger.info(colors.green(`✅ PDF generation completed for job ${job.id}`));
    return { success: true, path: outputPath };
  } catch (error) {
    logger.error(colors.red(`❌ PDF generation job ${job.id} failed:`), error);
    throw error;
  }
});

logger.info(colors.green('✅ Report worker started'));

export default processingQueue;
