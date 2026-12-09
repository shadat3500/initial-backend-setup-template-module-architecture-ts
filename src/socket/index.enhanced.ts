import colors from 'colors';
import { Secret } from 'jsonwebtoken';
import { Server, Socket } from 'socket.io';
import { config } from '../config';
import { TokenType } from '../modules/token/token.interface';
import { TokenService } from '../modules/token/token.services';
import { User } from '../modules/user/user.model';
import { logger } from '../middlewares/logger.middleware';

// Import enhanced handlers
import { registerMessageHandlers } from './handlers/message.handler';
import { registerPresenceHandlers } from './handlers/presence.handler';
import { registerCallHandlers } from './handlers/call.handler';

// Import existing handlers
import { ChatService } from '../modules/chat/chat.service';
import { MessageService } from '../modules/message/message.service';

declare module 'socket.io' {
  interface Socket {
    userId?: string;
    userEmail?: string;
    userRole?: string;
    lastSeen?: Date;
    isAuthenticated?: boolean;
  }

  interface Server {
    getOnlineUsers(): string[];
    isUserOnline(userId: string): boolean;
    emitToUser(userId: string, event: string, data: any): void;
  }
}

// Store active users with their socket IDs
const activeUsers = new Map<string, Set<string>>();

const socket = (io: Server) => {
  // Socket Authentication Middleware
  io.use(async (socket: Socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      // Verify token
      const verifiedUser = await TokenService.verifyToken(
        token,
        config.jwt.accessSecret as Secret,
        TokenType.ACCESS
      );

      if (!verifiedUser) {
        return next(new Error('Invalid authentication token'));
      }

      // Check user status
      const user = await User.findById(verifiedUser.userId);
      if (!user || user.status !== 'Active') {
        return next(new Error('User account is not active'));
      }

      // Attach user info to socket
      socket.userId = verifiedUser.userId;
      socket.userEmail = verifiedUser.email;
      socket.userRole = verifiedUser.role;
      socket.isAuthenticated = true;
      socket.lastSeen = new Date();

      next();
    } catch (error) {
      logger.error(colors.red(`Socket authentication failed: ${error}`));
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: Socket) => {
    logger.info(
      colors.green(
        `✅ User ${socket.userId} connected (socket: ${socket.id})`
      )
    );

    // Register all event handlers
    registerPresenceHandlers(io, socket);
    registerMessageHandlers(io, socket);
    registerCallHandlers(io, socket);

    // ============================
    // CHAT HANDLERS
    // ============================

    // Get conversation list
    socket.on('conversation-list', async (data: { userId?: string }) => {
      try {
        const userId = data?.userId || socket.userId;
        if (!userId) {
          socket.emit('error', { message: 'User ID required' });
          return;
        }

        const filters = { senderId: userId };
        const options = {
          page: 1,
          limit: 50,
          sortBy: 'createdAt:desc',
        };

        const chats = await ChatService.getAllChatsByUserId(filters, options);

        socket.emit('conversation-list:response', {
          success: true,
          data: chats,
        });
      } catch (error) {
        logger.error(colors.red(`Error fetching conversation list: ${error}`));
        socket.emit('conversation-list:response', {
          success: false,
          error: 'Failed to fetch conversation list',
        });
      }
    });

    // Get all messages between two users
    socket.on(
      'get-all-messages',
      async (data: { receiverId: string; page?: number; limit?: number }) => {
        try {
          const senderId = socket.userId;
          const { receiverId, page = 1, limit = 50 } = data;

          if (!senderId || !receiverId) {
            socket.emit('error', {
              message: 'Sender and receiver IDs required',
            });
            return;
          }

          const options = {
            page,
            limit,
            sortBy: 'createdAt:desc',
          };

          const messages = await MessageService.getAllMessagesByReceiverId(
            { senderId, receiverId },
            options
          );

          socket.emit('get-all-messages:response', {
            success: true,
            data: messages,
          });
        } catch (error) {
          logger.error(colors.red(`Error fetching messages: ${error}`));
          socket.emit('get-all-messages:response', {
            success: false,
            error: 'Failed to fetch messages',
          });
        }
      }
    );

    // Create single chat
    socket.on('chat:create-single', async (data: { receiverId: string }) => {
      try {
        const senderId = socket.userId;
        if (!senderId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const chat = await ChatService.createSingleChat(
          senderId,
          data.receiverId
        );

        socket.emit('chat:create-single:response', {
          success: true,
          data: chat,
        });

        // Notify receiver about new chat
        io.to(data.receiverId).emit('chat:created', chat);
      } catch (error) {
        logger.error(colors.red(`Error creating chat: ${error}`));
        socket.emit('chat:create-single:response', {
          success: false,
          error: 'Failed to create chat',
        });
      }
    });

    // Create group chat
    socket.on(
      'chat:create-group',
      async (data: { chatName: string; participantIds: string[] }) => {
        try {
          const userId = socket.userId;
          if (!userId) {
            socket.emit('error', { message: 'User not authenticated' });
            return;
          }

          const chat = await ChatService.createGroupChatService(
            data.chatName,
            data.participantIds,
            userId
          );

          socket.emit('chat:create-group:response', {
            success: true,
            data: chat,
          });

          // Notify all participants about new group
          data.participantIds.forEach(participantId => {
            if (participantId !== userId) {
              io.to(participantId).emit('chat:group-created', chat);
            }
          });
        } catch (error) {
          logger.error(colors.red(`Error creating group chat: ${error}`));
          socket.emit('chat:create-group:response', {
            success: false,
            error: 'Failed to create group chat',
          });
        }
      }
    );

    // ============================
    // POSTS REAL-TIME EVENTS
    // ============================

    // Join post room
    socket.on('post:join', ({ postId }: { postId: string }) => {
      socket.join(`post:${postId}`);
      logger.info(colors.blue(`User ${socket.userId} joined post room: ${postId}`));
    });

    // Leave post room
    socket.on('post:leave', ({ postId }: { postId: string }) => {
      socket.leave(`post:${postId}`);
      logger.info(colors.blue(`User ${socket.userId} left post room: ${postId}`));
    });

    // Real-time post events
    socket.on('post:like', (data: { postId: string; userId: string }) => {
      io.to(`post:${data.postId}`).emit('post:liked', {
        postId: data.postId,
        userId: data.userId,
        timestamp: new Date(),
      });
    });

    socket.on('post:unlike', (data: { postId: string; userId: string }) => {
      io.to(`post:${data.postId}`).emit('post:unliked', {
        postId: data.postId,
        userId: data.userId,
        timestamp: new Date(),
      });
    });

    socket.on('post:comment', (data: { postId: string; comment: any }) => {
      io.to(`post:${data.postId}`).emit('post:commented', {
        postId: data.postId,
        comment: data.comment,
        timestamp: new Date(),
      });
    });

    socket.on('post:share', (data: { postId: string; userId: string }) => {
      io.to(`post:${data.postId}`).emit('post:shared', {
        postId: data.postId,
        userId: data.userId,
        timestamp: new Date(),
      });
    });

    // ============================
    // FRIENDS REAL-TIME EVENTS
    // ============================

    socket.on('friend:request:send', (data: { receiverId: string; request: any }) => {
      io.to(data.receiverId).emit('friend:request:received', {
        request: data.request,
        timestamp: new Date(),
      });
    });

    socket.on('friend:request:accept', (data: { senderId: string; receiverId: string }) => {
      io.to(data.senderId).emit('friend:request:accepted', {
        userId: data.receiverId,
        timestamp: new Date(),
      });
    });

    socket.on('friend:request:reject', (data: { senderId: string }) => {
      io.to(data.senderId).emit('friend:request:rejected', {
        timestamp: new Date(),
      });
    });

    socket.on('friend:remove', (data: { friendId: string }) => {
      io.to(data.friendId).emit('friend:removed', {
        userId: socket.userId,
        timestamp: new Date(),
      });
    });

    // ============================
    // NOTIFICATION EVENTS
    // ============================

    socket.on('notification:send', notificationData => {
      if (notificationData.receiverId) {
        io.to(notificationData.receiverId).emit('notification:received', notificationData);
      }
    });

    // Handle errors
    socket.on('error', error => {
      logger.error(colors.red(`Socket error: ${error}`));
    });
  });

  // Helper functions
  io.getOnlineUsers = () => {
    return Array.from(activeUsers.keys());
  };

  io.isUserOnline = (userId: string) => {
    return activeUsers.has(userId) && activeUsers.get(userId)!.size > 0;
  };

  io.emitToUser = (userId: string, event: string, data: any) => {
    io.to(userId).emit(event, data);
  };
};

export const socketHelper = { socket };
