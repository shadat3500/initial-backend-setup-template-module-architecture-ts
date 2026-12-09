import bcrypt from 'bcrypt';
import mongoose, { Schema } from 'mongoose';
import { config } from '../../config';
import {
  AuthMethod,
  IMetadata,
  IPreferences,
  IProfile,
  ISecurity,
  ISocialAccount,
  IUser,
  UserModel,
  UserRoles,
  UserStatus,
} from './user.interface';
import paginate from '../../utils/paginate';

const profileSchame = new Schema<IProfile>(
  {
    fullName: String,
    phoneNumber: String,
    dateOfBirth: Date,
    profileImage: String,
    isOnline: { type: Boolean, default: false },
  },
  {
    _id: false,
  }
);

const securitySchema = new Schema<ISecurity>(
  {
    lastPasswordChange: Date,
    loginAttempts: { type: Number, default: 0 },
    lockUntil: Date,
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: String,
    backupCodes: [String],
  },
  {
    _id: false,
  }
);

const socialAccountSchema = new Schema<ISocialAccount>(
  {
    facebook: {
      id: String,
      email: String,
      name: String,
      verified: { type: Boolean, default: false },
      linkedAt: { type: Date, default: Date.now },
    },
    google: {
      id: String,
      email: String,
      name: String,
      verified: { type: Boolean, default: false },
      linkedAt: { type: Date, default: Date.now },
    },
    twitter: {
      id: String,
      username: String,
      name: String,
      verified: { type: Boolean, default: false },
      linkedAt: { type: Date, default: Date.now },
    },
  },
  {
    _id: false,
  }
);

const preferencesSchema = new Schema<IPreferences>(
  {
    loginNotifications: { type: Boolean, default: true },
    notifications: { type: Boolean, default: true },
    twoFactorAuth: { type: Boolean, default: false },
  },
  {
    _id: false,
  }
);

const metadataSchema = new Schema<IMetadata>(
  {
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    lastLoginAt: Date,
    ipAddresses: [String],
    userAgent: [String],
  },
  {
    _id: false,
  }
);

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: function () {
        // Password is required only if email is the primary auth method
        const user = this as IUser;
        return user.primaryAuthMethod === AuthMethod.Email;
      },
      select: false,
    },
    authMethods: {
      type: [String],
      enum: Object.values(AuthMethod),
      default: [AuthMethod.Email],
      required: true,
    },
    primaryAuthMethod: {
      type: String,
      enum: Object.values(AuthMethod),
      default: AuthMethod.Email,
      required: true,
    },
    role: {
      type: String,
      enum: UserRoles,
      default: UserRoles.User,
      index: true,
    },
    status: {
      type: String,
      enum: UserStatus,
      default: UserStatus.Active,
    },
    isResetPassword: {
      type: Boolean,
      default: false,
      index: true,
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    banReason: String,
    banExpiresAt: Date,
    profile: profileSchame,
    security: {
      type: securitySchema,
      default: () => ({}),
    },
    socialAccounts: {
      type: socialAccountSchema,
      default: () => ({}),
    },
    metadata: {
      type: metadataSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: {
      createdAt: 'metadata.createdAt',
      updatedAt: 'metadata.updatedAt',
    },
    toJSON: {
      virtuals: true,
    },
  }
);

// Indexes for performance
userSchema.index({ email: 1, isEmailVerified: 1 });
userSchema.index({ role: 1, isBlocked: 1, isBanned: 1 });
userSchema.index({ 'metadata.createdAt': -1 });

// add pagination plugin
userSchema.plugin(paginate);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(config.bcrypt.saltRounds);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (
  password: string
): Promise<boolean> {
  return bcrypt.compare(password, this.password);
};

export const User = mongoose.model<IUser, UserModel>('User', userSchema);
