import { addEmailToQueue } from '../queues/email.queue';

/**
 * Send welcome email (using queue for non-blocking)
 */
const sendWelcomeEmail = async (to: string, name: string): Promise<void> => {
  const subject = 'Welcome to Golden Society!';
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h1 style="color: #333;">Welcome to Golden Society, ${name}!</h1>
      <p>Thank you for joining our community. We're excited to have you on board!</p>
      <p>Get started by:</p>
      <ul>
        <li>Completing your profile</li>
        <li>Connecting with friends</li>
        <li>Exploring posts and content</li>
      </ul>
      <p>If you have any questions, feel free to reach out to our support team.</p>
      <p>Best regards,<br/>The Golden Society Team</p>
    </div>
  `;

  await addEmailToQueue({ to, subject, html }, 5);
};

/**
 * Send verification email with OTP (using queue for non-blocking)
 */
const sendVerificationEmail = async (
  to: string,
  otp: string
): Promise<void> => {
  const subject = 'Email Verification - Your OTP Code';
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h1 style="color: #333;">Verify Your Email</h1>
      <p>Thank you for signing up! Please use the One-Time Password (OTP) below to verify your email address:</p>
      <div style="background-color: #f0f0f0; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
        <h2 style="letter-spacing: 8px; font-size: 36px; color: #4CAF50; margin: 0;">
          ${otp}
        </h2>
      </div>
      <p>This OTP will expire in 10 minutes.</p>
      <p>If you didn't request this, please ignore this email.</p>
      <p>Best regards,<br/>The Golden Society Team</p>
    </div>
  `;

  // High priority for OTP emails
  await addEmailToQueue({ to, subject, html }, 1);
};

/**
 * Send password reset email with OTP (using queue for non-blocking)
 */
const sendResetPasswordEmail = async (
  to: string,
  otp: string
): Promise<void> => {
  const subject = 'Password Reset Request - Your OTP Code';
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h1 style="color: #333;">Password Reset Request</h1>
      <p>You requested to reset your password. Please use the One-Time Password (OTP) below to proceed:</p>
      <div style="background-color: #f0f0f0; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
        <h2 style="letter-spacing: 8px; font-size: 36px; color: #FF5722; margin: 0;">
          ${otp}
        </h2>
      </div>
      <p>This OTP will expire in 10 minutes.</p>
      <p>If you didn't request this, please ignore this email and your password will remain unchanged.</p>
      <p>Best regards,<br/>The Golden Society Team</p>
    </div>
  `;

  // High priority for password reset emails
  await addEmailToQueue({ to, subject, html }, 1);
};

/**
 * Send OTP email (using queue for non-blocking)
 */
const sendOTPEmail = async (to: string, otp: string): Promise<void> => {
  const subject = 'Your OTP Code';
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h1 style="color: #333;">Your OTP Code</h1>
      <p>Your One-Time Password (OTP) is:</p>
      <div style="background-color: #f0f0f0; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
        <h2 style="letter-spacing: 8px; font-size: 36px; color: #2196F3; margin: 0;">
          ${otp}
        </h2>
      </div>
      <p>This OTP will expire in 10 minutes.</p>
      <p>If you didn't request this, please ignore this email.</p>
      <p>Best regards,<br/>The Golden Society Team</p>
    </div>
  `;

  // High priority for OTP emails
  await addEmailToQueue({ to, subject, html }, 1);
};

/**
 * Send notification email (using queue for non-blocking)
 */
const sendNotificationEmail = async (
  to: string,
  title: string,
  message: string
): Promise<void> => {
  const subject = title;
  const html = `
    <div style="font-family: Arial, sans-serif; padding: 20px;">
      <h1 style="color: #333;">${title}</h1>
      <p>${message}</p>
      <p>Best regards,<br/>The Golden Society Team</p>
    </div>
  `;

  // Normal priority for notification emails
  await addEmailToQueue({ to, subject, html }, 5);
};

export const emailTemplates = {
  sendWelcomeEmail,
  sendResetPasswordEmail,
  sendVerificationEmail,
  sendOTPEmail,
  sendNotificationEmail,
};
