import { Job } from 'bull';
import { emailQueue, IEmailJob } from '../queues/email.queue';
import { sendEmail } from '../config/email';
import colors from 'colors';
import { logger } from '../middlewares/logger.middleware';

/**
 * Process email jobs
 */
emailQueue.process(async (job: Job<IEmailJob>) => {
  try {
    const { to, subject, text, html, from } = job.data;

    logger.info(colors.blue(`=� Processing email job ${job.id}: ${subject}`));

    await sendEmail({
      to,
      subject,
      text,
      html,
      from,
    });

    logger.info(colors.green(` Email sent successfully for job ${job.id}`));
    return { success: true, jobId: job.id };
  } catch (error) {
    logger.error(colors.red(`L Email job ${job.id} failed:`), error);
    throw error;
  }
});

logger.info(colors.green(' Email worker started'));

export default emailQueue;
