import { User } from '../user/user.model';
import bcrypt from 'bcrypt';
import { config } from '../../config';
import { TokenType } from '../token/token.interface';
import { OtpType } from '../otp/otp.interface';
import moment from 'moment';
import { Token } from '../token/token.model';
import { AuthMethod, IUser, UserStatus } from '../user/user.interface';
import { StatusCodes } from 'http-status-codes';
import { OtpService } from '../otp/otp.services';
import { TokenService } from '../token/token.services';
import { IRegisterData, IVerifyOtpData } from './auth.interface';
import ApiError from '../../errors/ApiError';

// Move validateUserStatus here to avoid circular dependency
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

const createUser = async (userData: IRegisterData) => {
  const existingUser = await User.findOne({ email: userData.email });
  if (existingUser) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'User already exists.');
  }
  const newUserData: Partial<IUser> = {
    email: userData?.email,
    password: userData?.password,
    authMethods: [AuthMethod.Email],
    primaryAuthMethod: AuthMethod.Email,
    profile: {
      fullName: userData?.fullName,
      phoneNumber: userData?.phoneNumber,
      dateOfBirth: new Date(userData?.dateOfBirth),
    },
  };

  const user = await User.create(newUserData);

  // Send verification OTP after user creation
  // try {
  //   await OtpService.createVerificationEmailOtp(user.email);
  // } catch (error) {
  //   throw new ApiError(
  //     StatusCodes.INTERNAL_SERVER_ERROR,
  //     'Failed to send OTP.'
  //   );
  // }

  const formatedUserData = {
    _id: user?.id,
    email: user?.email,
    role: user?.role,
    status: user?.status,
    authMethods: user?.authMethods,
    primaryAuthMethod: user?.primaryAuthMethod,
    profile: user?.profile,
    metadata: {
      createdAt: user?.metadata?.createdAt,
      updatedAt: user?.metadata?.updatedAt,
    },
  };

  const tokens = await TokenService.accessAndRefreshToken(user);
  return {
    tokens,
    user: formatedUserData,
  };
};

const verifyOtp = async (payload: IVerifyOtpData) => {
  const user = await User.findOne({ email: payload.email });
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  await OtpService.verifyOTP(
    user.email,
    payload.otp,
    user.isResetPassword ? OtpType.RESET_PASSWORD : OtpType.VERIFY
  );

  // Update user status based on OTP type
  if (!user.isResetPassword) {
    // Email verification
    user.status = UserStatus.Active;
  }
  await user.save();

  return {
    message: user.isResetPassword
      ? 'OTP verified. You can now reset your password.'
      : 'Email verified successfully. Your account is now active.',
    email: user.email,
    verified: true,
  };
};
const forgotPassword = async (email: string) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  // Check if user has email auth method (can reset password)
  if (!user.authMethods.includes(AuthMethod.Email)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Password reset is not available for social login accounts. Please use your social login provider.'
    );
  }

  await OtpService.createResetPasswordOtp(user.email);
  user.isResetPassword = true;
  await user.save();

  return {
    message: 'Password reset OTP sent to your email.',
    email: user.email,
  };
};

const resendOtp = async (email: string) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  let message: string;

  if (user.isResetPassword) {
    await OtpService.createResetPasswordOtp(user.email);
    message = 'Password reset OTP has been resent to your email.';
  } else {
    // Check if user is already verified
    if (user.status === UserStatus.Active) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Your account is already verified.'
      );
    }
    await OtpService.createVerificationEmailOtp(user.email);
    message = 'Verification OTP has been resent to your email.';
  }

  return {
    message,
    email: user.email,
  };
};

const resetPassword = async (email: string, password: string) => {
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  console.log("User: ", user);

  // Check if user has email auth method
  if (!user.authMethods.includes(AuthMethod.Email)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Password reset is not available for social login accounts.'
    );
  }

  // Verify that password reset was requested
  if (!user.isResetPassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Password reset was not requested. Please request password reset first.'
    );
  }

  user.password = password;
  user.isResetPassword = false;
  user.security.lastPasswordChange = new Date();
  await user.save();

  return {
    message: 'Password reset successfully.',
    email: user.email,
  };
};

const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string
) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  // Check if user has email auth method
  if (!user.authMethods.includes(AuthMethod.Email)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Password change is not available for social login only accounts. Please set a password first by linking email authentication.'
    );
  }

  // Rate limiting: only allow password change once per hour
  if (
    user?.security?.lastPasswordChange &&
    moment().diff(user.security.lastPasswordChange, 'hours') < 1
  ) {
    throw new ApiError(
      StatusCodes.TOO_MANY_REQUESTS,
      'You can only change your password once per hour.'
    );
  }

  // Verify current password
  const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
  if (!isPasswordValid) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Current password is incorrect.'
    );
  }

  // Check if new password is same as current
  const isSamePassword = await bcrypt.compare(newPassword, user.password);
  if (isSamePassword) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'New password must be different from current password.'
    );
  }

  user.password = newPassword;
  user.security.lastPasswordChange = new Date();
  await user.save();

  return {
    message: 'Password changed successfully.',
    userId: user._id,
  };
};

const logout = async (refreshToken: string) => {
  const token = await Token.findOneAndDelete({
    token: refreshToken,
    type: TokenType.REFRESH,
  });

  if (!token) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Invalid refresh token.');
  }

  return {
    message: 'Logged out successfully.',
  };
};

const refreshAuth = async (refreshToken: string) => {
  const payload = await TokenService.verifyToken(
    refreshToken,
    config.jwt.refreshSecret,
    TokenType.REFRESH
  );

  const user = await User.findById(payload?.userId);
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found.');
  }

  validateUserStatus(user);

  // Update last login metadata
  user.metadata.lastLoginAt = new Date();
  await user.save();

  // Delete old refresh token
  await Token.deleteOne({ token: refreshToken, type: TokenType.REFRESH });

  // Generate new tokens
  const tokens = await TokenService.accessAndRefreshToken(user);

  return {
    tokens,
    user: {
      _id: user._id,
      email: user.email,
      role: user.role,
      authMethods: user.authMethods,
      primaryAuthMethod: user.primaryAuthMethod,
    },
  };
};

export const AuthService = {
  createUser,
  verifyOtp,
  resetPassword,
  forgotPassword,
  resendOtp,
  logout,
  changePassword,
  refreshAuth,
};
