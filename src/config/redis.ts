import Redis from 'ioredis';
import { config } from './index';
import colors from 'colors';
import { errorLogger, logger } from '../middlewares/logger.middleware';

// Create Redis client instance
export const redisClient = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  db: config.redis.db,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

// Create Redis Pub/Sub client for Socket.io adapter
export const redisPubClient = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  db: config.redis.db,
});

export const redisSubClient = redisPubClient.duplicate();

// Event listeners for Redis client
redisClient.on('connect', () => {
  logger.info(colors.green(' Redis client connected'));
});

redisClient.on('ready', () => {
  logger.info(colors.green(' Redis client ready'));
});

redisClient.on('error', (error) => {
  errorLogger.error(colors.red('L Redis client error:'), error);
});

redisClient.on('close', () => {
  logger.warn(colors.yellow('� Redis client connection closed'));
});

redisClient.on('reconnecting', () => {
  logger.info(colors.blue('= Redis client reconnecting...'));
});

// Event listeners for Pub/Sub clients
redisPubClient.on('error', (error) => {
  errorLogger.error(colors.red('L Redis Pub client error:'), error);
});

redisSubClient.on('error', (error) => {
  errorLogger.error(colors.red('L Redis Sub client error:'), error);
});

// Utility functions
export const redisUtils = {
  /**
   * Set a key-value pair with optional expiration
   */
  async set(key: string, value: any, expirationSeconds?: number): Promise<void> {
    try {
      const serializedValue = JSON.stringify(value);
      if (expirationSeconds) {
        await redisClient.setex(key, expirationSeconds, serializedValue);
      } else {
        await redisClient.set(key, serializedValue);
      }
    } catch (error) {
      errorLogger.error(colors.red(`Redis SET error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Get a value by key
   */
  async get<T = any>(key: string): Promise<T | null> {
    try {
      const value = await redisClient.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      errorLogger.error(colors.red(`Redis GET error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Delete a key
   */
  async delete(key: string): Promise<void> {
    try {
      await redisClient.del(key);
    } catch (error) {
      errorLogger.error(colors.red(`Redis DELETE error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Delete keys by pattern
   */
  async deleteByPattern(pattern: string): Promise<void> {
    try {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } catch (error) {
      errorLogger.error(colors.red(`Redis DELETE BY PATTERN error for pattern ${pattern}:`), error);
      throw error;
    }
  },

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await redisClient.exists(key);
      return result === 1;
    } catch (error) {
      errorLogger.error(colors.red(`Redis EXISTS error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Set expiration on a key
   */
  async expire(key: string, seconds: number): Promise<void> {
    try {
      await redisClient.expire(key, seconds);
    } catch (error) {
      errorLogger.error(colors.red(`Redis EXPIRE error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Get all keys matching a pattern
   */
  async keys(pattern: string): Promise<string[]> {
    try {
      return await redisClient.keys(pattern);
    } catch (error) {
      errorLogger.error(colors.red(`Redis KEYS error for pattern ${pattern}:`), error);
      throw error;
    }
  },

  /**
   * Increment a counter
   */
  async increment(key: string): Promise<number> {
    try {
      return await redisClient.incr(key);
    } catch (error) {
      errorLogger.error(colors.red(`Redis INCR error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Decrement a counter
   */
  async decrement(key: string): Promise<number> {
    try {
      return await redisClient.decr(key);
    } catch (error) {
      errorLogger.error(colors.red(`Redis DECR error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Add to a set
   */
  async addToSet(key: string, ...members: string[]): Promise<void> {
    try {
      await redisClient.sadd(key, ...members);
    } catch (error) {
      errorLogger.error(colors.red(`Redis SADD error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Remove from a set
   */
  async removeFromSet(key: string, ...members: string[]): Promise<void> {
    try {
      await redisClient.srem(key, ...members);
    } catch (error) {
      errorLogger.error(colors.red(`Redis SREM error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Get all members of a set
   */
  async getSetMembers(key: string): Promise<string[]> {
    try {
      return await redisClient.smembers(key);
    } catch (error) {
      errorLogger.error(colors.red(`Redis SMEMBERS error for key ${key}:`), error);
      throw error;
    }
  },

  /**
   * Check if member exists in set
   */
  async isSetMember(key: string, member: string): Promise<boolean> {
    try {
      const result = await redisClient.sismember(key, member);
      return result === 1;
    } catch (error) {
      errorLogger.error(colors.red(`Redis SISMEMBER error for key ${key}:`), error);
      throw error;
    }
  },
};

// Graceful shutdown
export const closeRedisConnections = async (): Promise<void> => {
  try {
    await redisClient.quit();
    await redisPubClient.quit();
    await redisSubClient.quit();
    logger.info(colors.green(' Redis connections closed'));
  } catch (error) {
    errorLogger.error(colors.red('L Error closing Redis connections:'), error);
  }
};

export default redisClient;
