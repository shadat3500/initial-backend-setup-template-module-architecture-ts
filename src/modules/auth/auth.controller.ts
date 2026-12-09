import { StatusCodes } from 'http-status-codes';
import catchAsync from '../../utils/catchAsync';
import { config } from '../../config';
import moment from 'moment';
import bcrypt from 'bcrypt';
import { User } from '../user/user.model';
import { AuthMethod, IUser, UserStatus } from '../user/user.interface';
import { TokenService } from '../token/token.services';
import { AuthService } from './auth.services';
import { OtpService } from '../otp/otp.services';
import { SocialAuthService } from './socialAuth.services';
import ApiError from '../../errors/ApiError';
import sendResponse from '../../utils/response';

// Moved validateUserStatus to AuthService to avoid circular dependency
const validateUserStatus = (user: IUser) => {
  if (user?.status === UserStatus.Blocked) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'User account is blocked.');
  } else if (user?.status === UserStatus.Inactive) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'User account is inactive.');
  } else if (user?.status === UserStatus.Banned) {
    if (user?.banExpiresAt && user?.banExpiresAt > new Date()) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'User account is banned.');
    }
  } else if (user?.status === UserStatus.Delete) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'User account is deleted.');
  }
};

const register = catchAsync(async (req, res) => {
  if (req.body?.role === 'Admin' || req.body?.role === 'SuperAdmin') {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Unauthorized to create admin or super admin.'
    );
  }
  const result = await AuthService.createUser(req.body);

  // Track IP address and user agent for new user
  const user = await User.findById(result?.user?._id);
  if (user) {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const userAgent = req.get('User-Agent') || 'unknown';

    user.metadata.ipAddresses = [ip];
    user.metadata.userAgent = [userAgent];

    await user.save();
  }

  sendResponse(res, {
    code: StatusCodes.CREATED,
    message:
      'User created successfully. Please check your email for verification code.',
    data: result,
  });
});

const login = catchAsync(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Invalid credentials.');
  }
  // check if this user has email auth method (can login with email and password)
  if (!user.authMethods.includes(AuthMethod.Email)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Login is not available for social login accounts. Please use your social login provider.'
    );
  }

  // Validate user status
  validateUserStatus(user);
  if (user?.security?.lockUntil && user?.security?.lockUntil > new Date()) {
    const tokens = await TokenService.accessAndRefreshToken(user);
    const responseData = {
      lockTime: config.auth.lockTime,
      lockUntil: user.security.lockUntil,
      tokens,
    };
    sendResponse(res, {
      code: StatusCodes.OK,
      message: `Account locked for ${config.auth.lockTime} minutes due to too many failed attempts.`,
      data: responseData,
    });
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    user.security.loginAttempts = (user?.security?.loginAttempts || 0) + 1;
    if (user.security.loginAttempts >= config.auth.maxLoginAttempts) {
      user.security.lockUntil = moment()
        .add(config.auth.lockTime, 'minutes')
        .toDate();
      await user.save();
      const responseData = {
        lockTime: config.auth.lockTime,
        lockUntil: user.security.lockUntil,
      };
      sendResponse(res, {
        code: StatusCodes.OK,
        message: `Account locked for ${config.auth.lockTime} minutes due to too many failed attempts.`,
        data: responseData,
      });
    }
    await user.save();
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Invalid credentials.');
  }
  if (user?.security?.loginAttempts > 0) {
    user.security.loginAttempts = 0;
    user.security.lockUntil = undefined;
    await user.save();
  }
  if (user?.status === UserStatus.Unverified) {
    await OtpService.createVerificationEmailOtp(user?.email);
    sendResponse(res, {
      code: StatusCodes.OK,
      message: 'Email is not verified. Please verify your email.',
      data: null,
    });
    return;
  }

  // Update last login metadata
  user.metadata.lastLoginAt = new Date();

  // Track IP address and user agent
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';

  if (!user.metadata.ipAddresses.includes(ip)) {
    user.metadata.ipAddresses.push(ip);
  }

  if (!user.metadata.userAgent.includes(userAgent)) {
    user.metadata.userAgent.push(userAgent);
  }

  await user.save();

  const tokens = await TokenService.accessAndRefreshToken(user);
  // Set cookies for access and refresh tokens
  res.cookie('accessToken', tokens.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 15 * 60 * 1000, // 15 minutes
  });
  res.cookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: config.environment === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
  const formatedUserData = {
    _id: user?.id,
    email: user?.email,
    role: user?.role,
    status: user?.status,
    profile: user?.profile,
    metadata: {
      createdAt: user?.metadata?.createdAt,
      updatedAt: user?.metadata?.updatedAt,
    },
  };
  // Send response with tokens
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'User logging in successfully.',
    data: { user: formatedUserData, tokens },
  });
});

const verifyOtp = catchAsync(async (req, res) => {
  const { email, otp } = req.body;
  const result = await AuthService.verifyOtp({ email, otp });
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'OTP verified successfully.',
    data: result,
  });
});

const resendOtp = catchAsync(async (req, res) => {
  const { email } = req.body;
  const result = await AuthService.resendOtp(email);
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'A new OTP has been sent to your email. Please check your inbox',
    data: result,
  });
});

const forgotPassword = catchAsync(async (req, res) => {
  const result = await AuthService.forgotPassword(req.body.email);
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'A OTP has been sent to your email. Please check your inbox',
    data: result,
  });
});

const changePassword = catchAsync(async (req, res) => {
  const userId = req.user?.userId;
  if (!userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'User not authenticated');
  }
  const { currentPassword, newPassword, mfaToken } = req.body;

  await User.findById(userId).select('+mfaSecret');

  const result = await AuthService.changePassword(
    userId,
    currentPassword,
    newPassword
  );
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'Password changed successfully.',
    data: result,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  const { email, newPassword } = req.body;
  const result = await AuthService.resetPassword(email, newPassword);
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'Password reset successfully.',
    data: result,
  });
});

const logout = catchAsync(async (req, res) => {
  //get refresh token from cookies
  const { refreshToken } = req.body;
  if (!refreshToken) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Refresh token is required.');
  }
  await AuthService.logout(refreshToken);
  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'User logged out successfully.',
    data: null,
  });
});

const refreshToken = catchAsync(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Refresh token is required.');
  }
  const tokens = await AuthService.refreshAuth(refreshToken);
  res.cookie('accessToken', tokens.tokens.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('refreshToken', tokens.tokens.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'Refresh token retrieved successfully.',
    data: tokens,
  });
});

// Mobile OAuth authentication - Frontend sends user data after OAuth
const authenticateWithSocial = catchAsync(async (req, res) => {
  const { provider, userData } = req.body;

  if (!provider || !userData) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Provider and user data are required'
    );
  }

  // Validate provider
  const authMethod = provider.toLowerCase() as AuthMethod;
  if (!Object.values(AuthMethod).includes(authMethod)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Unsupported provider: ${provider}`
    );
  }

  // Validate required user data
  if (!userData.id || !userData.email) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'User ID and email are required from the OAuth provider'
    );
  }

  let result;

  try {
    switch (authMethod) {
      case AuthMethod.Google:
        result = await SocialAuthService.handleGoogleAuth({
          id: userData.id,
          email: userData.email,
          name: userData.name || userData.displayName,
        });
        break;

      case AuthMethod.Twitter:
        result = await SocialAuthService.handleTwitterAuth({
          id: userData.id,
          email: userData.email,
          name: userData.name || userData.displayName,
          username: userData.username,
        });
        break;

      default:
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Provider ${provider} is not yet supported`
        );
    }

    // Update last login metadata
    const dbUser = await User.findById(result.user._id);
    if (dbUser) {
      dbUser.metadata.lastLoginAt = new Date();

      // Track IP address and user agent
      const ip = req.ip || req.connection.remoteAddress || 'unknown';
      const userAgent = req.get('User-Agent') || 'unknown';

      if (!dbUser.metadata.ipAddresses.includes(ip)) {
        dbUser.metadata.ipAddresses.push(ip);
      }

      if (!dbUser.metadata.userAgent.includes(userAgent)) {
        dbUser.metadata.userAgent.push(userAgent);
      }

      await dbUser.save();
    }

    const message = result.isNewUser
      ? `Welcome! Your account has been created successfully with ${provider}.`
      : `Welcome back! You've successfully signed in with ${provider}.`;

    sendResponse(res, {
      code: StatusCodes.OK,
      message,
      data: {
        user: result.user,
        tokens: result.tokens,
        isNewUser: result.isNewUser,
        provider: authMethod,
      },
    });
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    console.error(`Mobile ${provider} authentication error:`, error);
    throw new ApiError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      `Failed to authenticate with ${provider}. Please try again.`
    );
  }
});

// Link social account to existing logged-in user
const linkSocialAccount = catchAsync(async (req, res) => {
  const { provider, userData } = req.body;
  const userId = req.user?.userId;

  if (!userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'User not authenticated');
  }

  if (!provider || !userData) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Provider and user data are required'
    );
  }

  const authMethod = provider.toLowerCase() as AuthMethod;
  if (
    !Object.values(AuthMethod).includes(authMethod) ||
    authMethod === AuthMethod.Email
  ) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Invalid provider: ${provider}`
    );
  }

  if (!userData.id || !userData.email) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'User ID and email are required from the OAuth provider'
    );
  }

  const result = await SocialAuthService.linkSocialAccount(userId, authMethod, {
    id: userData.id,
    email: userData.email,
    name: userData.name || userData.displayName,
    username: userData.username,
    verified: true,
  });

  sendResponse(res, {
    code: StatusCodes.OK,
    message: result.message,
    data: {
      success: result.success,
      provider: authMethod,
    },
  });
});

// Unlink social account from user
const unlinkSocialAccount = catchAsync(async (req, res) => {
  const { provider } = req.params;
  const userId = req.user?.userId;

  if (!userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'User not authenticated');
  }

  const authMethod = provider.toLowerCase() as AuthMethod;
  if (
    !Object.values(AuthMethod).includes(authMethod) ||
    authMethod === AuthMethod.Email
  ) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Invalid provider: ${provider}`
    );
  }

  const result = await SocialAuthService.unlinkSocialAccount(
    userId,
    authMethod
  );

  sendResponse(res, {
    code: StatusCodes.OK,
    message: result.message,
    data: {
      success: result.success,
      provider: authMethod,
    },
  });
});

// Get user's linked social accounts
const getLinkedAccounts = catchAsync(async (req, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'User not authenticated');
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found');
  }

  const linkedAccounts = {
    google: user.socialAccounts?.google
      ? {
          linked: true,
          email: user.socialAccounts.google.email,
          name: user.socialAccounts.google.name,
          linkedAt: user.socialAccounts.google.linkedAt,
        }
      : { linked: false },

    twitter: user.socialAccounts?.twitter
      ? {
          linked: true,
          username: user.socialAccounts.twitter.username,
          name: user.socialAccounts.twitter.name,
          linkedAt: user.socialAccounts.twitter.linkedAt,
        }
      : { linked: false },

    facebook: user.socialAccounts?.facebook
      ? {
          linked: true,
          email: user.socialAccounts.facebook.email,
          name: user.socialAccounts.facebook.name,
          linkedAt: user.socialAccounts.facebook.linkedAt,
        }
      : { linked: false },
  };

  sendResponse(res, {
    code: StatusCodes.OK,
    message: 'Linked accounts retrieved successfully',
    data: {
      authMethods: user.authMethods,
      primaryAuthMethod: user.primaryAuthMethod,
      linkedAccounts,
    },
  });
});

export const AuthController = {
  register,
  login,
  verifyOtp,
  resendOtp,
  logout,
  changePassword,
  refreshToken,
  forgotPassword,
  resetPassword,
  authenticateWithSocial,
  linkSocialAccount,
  unlinkSocialAccount,
  getLinkedAccounts,
};
