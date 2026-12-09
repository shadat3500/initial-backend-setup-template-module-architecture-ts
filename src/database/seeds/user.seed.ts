import { User } from '../../modules/user/user.model';
import { logger } from '../../utils/logger';
import colors from 'colors';
import bcrypt from 'bcrypt';

/**
 * Seed users
 */
export const seedUsers = async (): Promise<void> => {
  try {
    const count = await User.countDocuments();

    if (count > 0) {
      logger.info(colors.yellow('⚠️ Users already exist, skipping seed'));
      return;
    }

    const hashedPassword = await bcrypt.hash('password123', 12);

    const users = [
      {
        name: 'Admin User',
        email: 'admin@golden-society.com',
        password: hashedPassword,
        role: 'admin',
        status: 'Active',
        isEmailVerified: true,
      },
      {
        name: 'Test User',
        email: 'user@golden-society.com',
        password: hashedPassword,
        role: 'user',
        status: 'Active',
        isEmailVerified: true,
      },
    ];

    await User.insertMany(users);
    logger.info(colors.green(`✅ Seeded ${users.length} users`));
  } catch (error) {
    logger.error(colors.red('❌ User seed failed:'), error);
    throw error;
  }
};

export default { seedUsers };
