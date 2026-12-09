import { Server, Socket } from 'socket.io';
import colors from 'colors';
import { User } from '../../modules/user/user.model';
import { logger } from '../../middlewares/logger.middleware';
import { redisUtils } from '../../config/redis';

/**
 * Enhanced presence handlers for online/offline status and last seen
 * WhatsApp/Messenger-like presence management
 */

// Store active users with their socket IDs and last seen
const activeUsers = new Map<string, Set<string>>();

export const registerPresenceHandlers = (io: Server, socket: Socket) => {

  /**
   * Update user online status
   */
  const updateUserOnlineStatus = async (
    userId: string,
    isOnline: boolean
  ) => {
    try {
      const now = new Date();

      // Update in database
      await User.findByIdAndUpdate(userId, {
        $set: {
          'profile.isOnline': isOnline,
          'metadata.lastLoginAt': now,
        },
      });

      // Update in Redis for fast access
      await redisUtils.set(
        `user:${userId}:presence`,
        {
          isOnline,
          lastSeen: now,
        },
        3600 // 1 hour TTL
      );

      // Broadcast to user's contacts/friends
      io.emit('user:presence', {
        userId,
        isOnline,
        lastSeen: now,
      });

      logger.info(
        colors.cyan(
          `User ${userId} is now ${isOnline ? 'online' : 'offline'}`
        )
      );
    } catch (error) {
      logger.error(colors.red(`Error updating user status: ${error}`));
    }
  };

  /**
   * Handle user connection
   */
  socket.on('user:online', async () => {
    const userId = socket.userId;
    if (!userId) return;

    // Add to active users tracking
    if (!activeUsers.has(userId)) {
      activeUsers.set(userId, new Set());
    }
    activeUsers.get(userId)!.add(socket.id);

    // Join user's personal room
    socket.join(userId);

    // Update online status
    await updateUserOnlineStatus(userId, true);

    // Send confirmation to user
    socket.emit('user:online:confirmed', {
      userId,
      status: 'online',
      timestamp: new Date(),
    });

    logger.info(colors.green(`User ${userId} is online (socket: ${socket.id})`));
  });

  /**
   * Handle user going away/idle
   */
  socket.on('user:away', async () => {
    const userId = socket.userId;
    if (!userId) return;

    try {
      // Update status in Redis
      await redisUtils.set(
        `user:${userId}:presence`,
        {
          isOnline: false,
          status: 'away',
          lastSeen: new Date(),
        },
        3600
      );

      // Broadcast away status
      io.emit('user:presence', {
        userId,
        isOnline: false,
        status: 'away',
        lastSeen: new Date(),
      });

      logger.info(colors.yellow(`User ${userId} is away`));
    } catch (error) {
      logger.error(colors.red(`Error setting user away: ${error}`));
    }
  });

  /**
   * Get last seen for a user
   */
  socket.on('user:last-seen', async (data: { userId: string }) => {
    try {
      // Try to get from Redis first
      const presence = await redisUtils.get(`user:${data.userId}:presence`);

      if (presence) {
        socket.emit('user:last-seen:response', {
          userId: data.userId,
          ...presence,
        });
        return;
      }

      // Fallback to database
      const user = await User.findById(data.userId).select(
        'profile.isOnline metadata.lastLoginAt'
      );

      if (user) {
        socket.emit('user:last-seen:response', {
          userId: data.userId,
          isOnline: user.profile.isOnline,
          lastSeen: user.metadata.lastLoginAt,
        });
      } else {
        socket.emit('user:last-seen:response', {
          userId: data.userId,
          error: 'User not found',
        });
      }
    } catch (error) {
      logger.error(colors.red(`Error getting last seen: ${error}`));
      socket.emit('user:last-seen:response', {
        userId: data.userId,
        error: 'Failed to get last seen',
      });
    }
  });

  /**
   * Get online status of multiple users
   */
  socket.on('users:online-status', async (data: { userIds: string[] }) => {
    try {
      const statuses = await Promise.all(
        data.userIds.map(async (userId) => {
          // Check Redis first
          const presence = await redisUtils.get(`user:${userId}:presence`);
          if (presence) {
            return { userId, ...presence };
          }

          // Fallback to checking active users map
          const isOnline = activeUsers.has(userId) && activeUsers.get(userId)!.size > 0;
          return {
            userId,
            isOnline,
            lastSeen: null,
          };
        })
      );

      socket.emit('users:online-status:response', {
        success: true,
        data: statuses,
      });
    } catch (error) {
      logger.error(colors.red(`Error getting online statuses: ${error}`));
      socket.emit('users:online-status:response', {
        success: false,
        error: 'Failed to get online statuses',
      });
    }
  });

  /**
   * Heartbeat to keep connection alive and update last seen
   */
  socket.on('user:heartbeat', async () => {
    const userId = socket.userId;
    if (!userId) return;

    try {
      const now = new Date();

      // Update last seen in Redis (lightweight)
      await redisUtils.set(
        `user:${userId}:last-active`,
        now.toISOString(),
        300 // 5 minutes TTL
      );

      // Update socket's last seen
      socket.lastSeen = now;

      // Acknowledge heartbeat
      socket.emit('user:heartbeat:ack', { timestamp: now });
    } catch (error) {
      logger.error(colors.red(`Error processing heartbeat: ${error}`));
    }
  });

  /**
   * Handle user disconnect
   */
  const handleDisconnect = async () => {
    const userId = socket.userId;
    if (!userId) return;

    try {
      // Remove from active users tracking
      if (activeUsers.has(userId)) {
        activeUsers.get(userId)!.delete(socket.id);

        // If no more active sockets for this user, mark as offline
        if (activeUsers.get(userId)!.size === 0) {
          activeUsers.delete(userId);

          // Update offline status (delayed to avoid flickering for reconnections)
          setTimeout(async () => {
            // Check again if user is still offline
            if (!activeUsers.has(userId)) {
              await updateUserOnlineStatus(userId, false);
            }
          }, 3000); // 3 second grace period
        }
      }
    } catch (error) {
      logger.error(colors.red(`Error in handleDisconnect: ${error}`));
    }
  };

  socket.on('disconnect', () => {
    logger.info(colors.yellow(`Socket disconnected: ${socket.id}`));
    handleDisconnect();
  });

  socket.on('user:offline', handleDisconnect);
};

/**
 * Helper function to get active users
 */
export const getActiveUsers = (): string[] => {
  return Array.from(activeUsers.keys());
};

/**
 * Helper function to check if user is online
 */
export const isUserOnline = (userId: string): boolean => {
  return activeUsers.has(userId) && activeUsers.get(userId)!.size > 0;
};

/**
 * Helper function to emit to specific user
 */
export const emitToUser = (
  io: Server,
  userId: string,
  event: string,
  data: any
) => {
  io.to(userId).emit(event, data);
};

/**
 * Helper function to broadcast user status change
 */
export const emitUserStatusChange = (
  io: Server,
  userId: string,
  isOnline: boolean,
  lastSeen: Date
) => {
  io.emit('user:presence', {
    userId,
    isOnline,
    lastSeen,
  });
};
