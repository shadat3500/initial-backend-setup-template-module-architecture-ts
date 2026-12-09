
import colors from 'colors';
import { seedUsers } from './user.seed';
import { logger } from '../../middlewares/logger.middleware';

/**
 * Run all seeders
 */
export const runSeeders = async (): Promise<void> => {
  try {
    logger.info(colors.blue('🌱 Running database seeders...'));
    
    await seedUsers();
    
    logger.info(colors.green('✅ All seeders completed successfully'));
  } catch (error) {
    logger.error(colors.red('❌ Seeder failed:'), error);
    throw error;
  }
};

export default { runSeeders };
