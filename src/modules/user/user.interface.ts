import mongoose, { Model } from 'mongoose';
import { IPaginationOptions, IPaginationResult } from '../../types/pagination';

// Profile interface
export interface IProfile {
  fullName?: string;
  phoneNumber?: string;
  dateOfBirth?: Date;
  profileImage?: string;
  isOnline?: boolean;
}

// Security interface
export interface ISecurity {
  lastPasswordChange: Date;
  loginAttempts: number;
  lockUntil: Date | undefined;
  mfaEnabled: boolean;
  mfaSecret?: string;
  backupCodes: string[];
}

// Social account interface
export interface ISocialAccount {
  google?: {
    id: string;
    email: string;
    name?: string;
    verified?: boolean;
    linkedAt?: Date;
  };
  facebook?: {
    id: string;
    email: string;
    name?: string;
    verified?: boolean;
    linkedAt?: Date;
  };
  twitter?: {
    id: string;
    username: string;
    name?: string;
    verified?: boolean;
    linkedAt?: Date;
  };
}

// preferences interface
export interface IPreferences {
  notifications: boolean;
  twoFactorAuth: boolean;
  loginNotifications: boolean;
}

// metadata interface
export interface IMetadata {
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
  ipAddresses: string[];
  userAgent: string[];
}

// Authentication methods
export enum AuthMethod {
  Email = 'email',
  Google = 'google',
  Twitter = 'twitter',
  Facebook = 'facebook',
}

// User interface
export interface IUser {
  _id: mongoose.Types.ObjectId;
  email: string;
  password: string;
  role: UserRoles;
  status: UserStatus;
  isResetPassword: boolean;
  authMethods: AuthMethod[];
  primaryAuthMethod: AuthMethod;
  banReason?: string;
  banExpiresAt?: Date;
  profile: IProfile;
  security: ISecurity;
  socialAccounts: ISocialAccount;
  preferences: IPreferences;
  metadata: IMetadata;
}

export enum UserStatus {
  Active = 'Active',
  Inactive = 'Inactive',
  Unverified = 'Unverified',
  Delete = 'Delete',
  Blocked = 'Blocked',
  Banned = 'Banned',
}

export enum UserRoles {
  User = 'User',
  Admin = 'Admin',
  Super_Admin = 'Super_Admin',
}
export interface UserModel extends Model<IUser> {
  paginate(
    filters?: Record<string, any>,
    options?: IPaginationOptions
  ): Promise<IPaginationResult<IUser>>;
}
