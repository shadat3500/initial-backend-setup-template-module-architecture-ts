import { Router } from 'express';
import { AuthController } from './auth.controller';
import { authValidations } from './auth.validations';
import validateRequest from '../../middlewares/validation.middleware';
const router = Router();

/**
 * @swagger
 * components:
 *   securitySchemes:
 *     bearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 */

/**
 * @swagger
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: User registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       400:
 *         description: Bad request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/register',
  validateRequest(authValidations.register),
  AuthController.register
);

/**
 * @swagger
 * /auth/verify-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Verify OTP for user account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               otp:
 *                 type: string
 *                 minLength: 6
 *                 maxLength: 6
 *     responses:
 *       200:
 *         description: OTP verified successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: Invalid OTP or expired
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/verify-otp',
  validateRequest(authValidations.verifyOTP),
  AuthController.verifyOtp
);

/**
 * @swagger
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Login user
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserLogin'
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Invalid credentials
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/login',
  validateRequest(authValidations.login),
  AuthController.login
);

/**
 * @swagger
 * /auth/resend-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Resend verification OTP
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: OTP sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: Bad request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post('/resend-otp', AuthController.resendOtp);

/**
 * @swagger
 * /auth/forgot-password:
 *   post:
 *     tags: [Auth]
 *     summary: Request password reset
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Reset password email sent
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/forgot-password',
  validateRequest(authValidations.forgotPassword),
  AuthController.forgotPassword
);

/**
 * @swagger
 * /auth/reset-password:
 *   post:
 *     tags: [Auth]
 *     summary: Reset password with token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - token
 *               - newPassword
 *             properties:
 *               token:
 *                 type: string
 *               newPassword:
 *                 type: string
 *                 minLength: 6
 *     responses:
 *       200:
 *         description: Password reset successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/reset-password',
  validateRequest(authValidations.resetPassword),
  AuthController.resetPassword
);

/**
 * @swagger
 * /auth/refresh-token:
 *   post:
 *     tags: [Auth]
 *     summary: Refresh access token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - refreshToken
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       200:
 *         description: Token refreshed successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Invalid refresh token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.post(
  '/refresh-token',
  validateRequest(authValidations.refreshToken),
  AuthController.refreshToken
);

router.post(
  '/logout',
  validateRequest(authValidations.logout),
  AuthController.logout
);

/**
 * @swagger
 * /auth/social:
 *   post:
 *     tags: [Auth]
 *     summary: Authenticate user with social provider data (Mobile OAuth)
 *     description: |
 *       Mobile app handles OAuth flow and sends user data to backend for authentication.
 *       This handles account creation, login, and prevents duplicate accounts.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - provider
 *               - userData
 *             properties:
 *               provider:
 *                 type: string
 *                 enum: [google, twitter, facebook]
 *                 description: OAuth provider name
 *               userData:
 *                 type: object
 *                 required:
 *                   - id
 *                   - email
 *                 properties:
 *                   id:
 *                     type: string
 *                     description: User ID from OAuth provider
 *                   email:
 *                     type: string
 *                     format: email
 *                     description: User email from OAuth provider
 *                   name:
 *                     type: string
 *                     description: User's full name
 *                   displayName:
 *                     type: string
 *                     description: User's display name
 *                   username:
 *                     type: string
 *                     description: Username (mainly for Twitter)
 *             example:
 *               provider: "google"
 *               userData:
 *                 id: "1234567890"
 *                 email: "user@example.com"
 *                 name: "John Doe"
 *     responses:
 *       200:
 *         description: Successfully authenticated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *                     tokens:
 *                       $ref: '#/components/schemas/Tokens'
 *                     isNewUser:
 *                       type: boolean
 *                     provider:
 *                       type: string
 *       409:
 *         description: Account conflict (email already exists with different auth method)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: "This email (user@example.com) is already registered with email/password. Please sign in with your password first, then link your google account from settings."
 */
router.post(
  '/social',
  validateRequest(authValidations.socialAuth),
  AuthController.authenticateWithSocial
);

/**
 * @swagger
 * /auth/link-social:
 *   post:
 *     tags: [Auth]
 *     summary: Link social account to existing user
 *     description: Link a social account (Google/Twitter) to the currently authenticated user
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - provider
 *               - userData
 *             properties:
 *               provider:
 *                 type: string
 *                 enum: [google, twitter, facebook]
 *               userData:
 *                 type: object
 *                 required:
 *                   - id
 *                   - email
 *                 properties:
 *                   id:
 *                     type: string
 *                   email:
 *                     type: string
 *                     format: email
 *                   name:
 *                     type: string
 *                   username:
 *                     type: string
 *     responses:
 *       200:
 *         description: Account linked successfully
 *       409:
 *         description: Account already linked or conflict
 *       401:
 *         description: User not authenticated
 */
router.post(
  '/link-social',
  validateRequest(authValidations.linkSocialAccount),
  AuthController.linkSocialAccount
);

/**
 * @swagger
 * /auth/unlink-social/{provider}:
 *   delete:
 *     tags: [Auth]
 *     summary: Unlink social account from user
 *     description: Remove a linked social account from the authenticated user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: provider
 *         required: true
 *         schema:
 *           type: string
 *           enum: [google, twitter, facebook]
 *         description: Social provider to unlink
 *     responses:
 *       200:
 *         description: Account unlinked successfully
 *       400:
 *         description: Cannot unlink the only authentication method
 *       401:
 *         description: User not authenticated
 */
router.delete(
  '/unlink-social/:provider',
  validateRequest(authValidations.unlinkSocialAccount),
  AuthController.unlinkSocialAccount
);

/**
 * @swagger
 * /auth/linked-accounts:
 *   get:
 *     tags: [Auth]
 *     summary: Get user's linked social accounts
 *     description: Retrieve information about the user's linked social accounts
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Linked accounts retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     authMethods:
 *                       type: array
 *                       items:
 *                         type: string
 *                       example: ["email", "google"]
 *                     primaryAuthMethod:
 *                       type: string
 *                       example: "email"
 *                     linkedAccounts:
 *                       type: object
 *                       properties:
 *                         google:
 *                           type: object
 *                           properties:
 *                             linked:
 *                               type: boolean
 *                             email:
 *                               type: string
 *                             name:
 *                               type: string
 *                             linkedAt:
 *                               type: string
 *                               format: date-time
 *                         twitter:
 *                           type: object
 *                           properties:
 *                             linked:
 *                               type: boolean
 *                             username:
 *                               type: string
 *                             name:
 *                               type: string
 *                             linkedAt:
 *                               type: string
 *                               format: date-time
 *       401:
 *         description: User not authenticated
 */
router.get('/linked-accounts', AuthController.getLinkedAccounts);

export const AuthRoutes = router;
