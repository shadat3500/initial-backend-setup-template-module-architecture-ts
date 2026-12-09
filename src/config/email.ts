import nodemailer, { Transporter } from 'nodemailer';
import { config } from './index';
import colors from 'colors';
import { errorLogger, logger } from '../middlewares/logger.middleware';

/**
 * Email transporter instance
 */
let transporter: Transporter | null = null;

/**
 * Initialize email transporter
 */
export const initializeEmailTransporter = (): Transporter => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465, // true for 465, false for other ports
      auth: {
        user: config.smtp.username,
        pass: config.smtp.password,
      },
      tls: {
        rejectUnauthorized: false, // For development only
      },
    });

    // Verify connection
    transporter.verify((error, success) => {
      if (error) {
        errorLogger.error(
          colors.red('L Email transporter verification failed:'),
          error
        );
      } else {
        logger.info(colors.green(' Email transporter is ready'));
      }
    });
  }

  return transporter;
};

/**
 * Get email transporter
 */
export const getEmailTransporter = (): Transporter => {
  if (!transporter) {
    return initializeEmailTransporter();
  }
  return transporter;
};

/**
 * Email sending options interface
 */
export interface IEmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content?: string | Buffer;
    path?: string;
  }>;
}

/**
 * Send email
 */
export const sendEmail = async (options: IEmailOptions): Promise<void> => {
  try {
    const emailTransporter = getEmailTransporter();

    const mailOptions = {
      from: options.from || config.smtp.emailFrom || config.smtp.username,
      to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      cc: options.cc
        ? Array.isArray(options.cc)
          ? options.cc.join(', ')
          : options.cc
        : undefined,
      bcc: options.bcc
        ? Array.isArray(options.bcc)
          ? options.bcc.join(', ')
          : options.bcc
        : undefined,
      attachments: options.attachments,
    };

    await emailTransporter.sendMail(mailOptions);
    logger.info(colors.green(` Email sent successfully to: ${mailOptions.to}`));
  } catch (error) {
    errorLogger.error(colors.red('L Failed to send email:'), error);
    throw error;
  }
};

export default {
  initializeEmailTransporter,
  getEmailTransporter,
  sendEmail,
};
