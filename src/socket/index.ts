import colors from 'colors';
import { Secret } from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';
import { Server, Socket } from 'socket.io';
import { config } from '../config';
import { ChatService } from '../modules/chat/chat.service';
import { IMessage, MessageType } from '../modules/message/message.interface';
import { MessageService } from '../modules/message/message.service';
import { TokenType } from '../modules/token/token.interface';
import { TokenService } from '../modules/token/token.services';
import { User } from '../modules/user/user.model';
import { logger } from '../middlewares/logger.middleware';

declare module 'socket.io' {
  interface Socket {
    userId?: string;
    userEmail?: string;
    userRole?: string;
    lastSeen?: Date;
    isAuthenticated?: boolean;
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
        `Authenticated user ${socket.userId} connected with socket ${socket.id}`
      )
    );

    // Join user's personal room immediately after connection
    if (socket.userId) {
      socket.join(socket.userId);

      // Track active users
      if (!activeUsers.has(socket.userId)) {
        activeUsers.set(socket.userId, new Set());
      }
      activeUsers.get(socket.userId)!.add(socket.id);

      // Update user status to online
      User.findByIdAndUpdate(
        socket.userId,
        {
          $set: {
            'profile.isOnline': true,
            'metadata.lastLoginAt': new Date(),
          },
        },
        { new: true }
      )
        .then(() => {
          // Notify other users that this user is online
          socketService.emitUserStatusChange(socket.userId!, true, new Date());

          // Send connection success to user
          socket.emit('user:connected', {
            userId: socket.userId,
            status: 'online',
            timestamp: new Date(),
          });
        })
        .catch(error => {
          logger.error(colors.red(`Error updating user status: ${error}`));
        });
    }

    // Get conversation list (all chat users)
    socket.on('conversation-list', async (data: { userId?: string }) => {
      try {
        const userId = data?.userId || socket.userId;
        if (!userId) {
          socket.emit('error', { message: 'User ID required' });
          return;
        }

        // Get all chats for the user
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

    // Send message via socket
    socket.on(
      'send-message',
      async (messageData: {
        receiverId: string;
        message?: string;
        fileUrls?: string[];
        fileMetadata?: any[];
        messageType?: string;
        replyToId?: string;
      }) => {
        try {
          const senderId = socket.userId;
          if (!senderId) {
            socket.emit('error', { message: 'User not authenticated' });
            return;
          }

          // Prepare message payload
          const payload: Partial<IMessage> = {
            senderId: new Types.ObjectId(senderId),
            receiverId: new Types.ObjectId(messageData.receiverId),
            content: {
              messageType: (messageData.messageType as MessageType) || 'TEXT',
              text: messageData.message || '',
              fileUrls: messageData.fileUrls || [],
              fileMetadata: messageData.fileMetadata || [],
            },
          };

          if (messageData.replyToId) {
            payload.replyTo = new Types.ObjectId(messageData.replyToId);
          }

          // Save message to database
          const savedMessage = await MessageService.sendMessage(payload);

          // Emit to sender (confirmation)
          socket.emit('message:sent', {
            success: true,
            data: savedMessage,
          });

          // Emit to receiver
          io.to(messageData.receiverId).emit('message:received', savedMessage);
        } catch (error) {
          logger.error(colors.red(`Error sending message: ${error}`));
          socket.emit('message:sent', {
            success: false,
            error: 'Failed to send message',
          });
        }
      }
    );

    // Mark message as seen
    socket.on('message:mark-seen', async (data: { messageId: string }) => {
      try {
        const message = await MessageService.markMessageSeen(data.messageId);

        // Notify sender that message was seen
        if (message && message.senderId) {
          io.to(message.senderId.toString()).emit('message:seen', {
            messageId: data.messageId,
            userId: socket.userId,
            timestamp: new Date(),
          });
        }

        socket.emit('message:mark-seen:response', {
          success: true,
          data: message,
        });
      } catch (error) {
        logger.error(colors.red(`Error marking message as seen: ${error}`));
        socket.emit('message:mark-seen:response', {
          success: false,
          error: 'Failed to mark message as seen',
        });
      }
    });

    // Delete message
    socket.on('message:delete', async (data: { messageId: string }) => {
      try {
        const userId = socket.userId;
        if (!userId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const message = await MessageService.deleteMessage(
          userId,
          data.messageId
        );

        socket.emit('message:delete:response', {
          success: true,
          data: message,
        });

        // Notify receiver about deletion
        if (message && message.receiverId) {
          io.to(message.receiverId.toString()).emit('message:deleted', {
            messageId: data.messageId,
          });
        }
      } catch (error) {
        logger.error(colors.red(`Error deleting message: ${error}`));
        socket.emit('message:delete:response', {
          success: false,
          error: 'Failed to delete message',
        });
      }
    });

    // Update message
    socket.on(
      'message:update',
      async (data: { messageId: string; message: string }) => {
        try {
          const updatedMessage = await MessageService.updateMessage(
            data.messageId,
            data.message
          );

          socket.emit('message:update:response', {
            success: true,
            data: updatedMessage,
          });

          // Notify receiver about update
          if (updatedMessage && updatedMessage.receiverId) {
            io.to(updatedMessage.receiverId.toString()).emit(
              'message:updated',
              updatedMessage
            );
          }
        } catch (error) {
          logger.error(colors.red(`Error updating message: ${error}`));
          socket.emit('message:update:response', {
            success: false,
            error: 'Failed to update message',
          });
        }
      }
    );

    // Add reaction to message
    socket.on(
      'message:add-reaction',
      async (data: { messageId: string; emoji: string }) => {
        try {
          const userId = socket.userId;
          if (!userId) {
            socket.emit('error', { message: 'User not authenticated' });
            return;
          }

          const message = await MessageService.addReaction(
            data.messageId,
            userId,
            data.emoji
          );

          socket.emit('message:add-reaction:response', {
            success: true,
            data: message,
          });

          // Notify other users in the chat
          if (message) {
            const receiverId = message.receiverId?.toString();
            const senderId = message.senderId?.toString();

            if (receiverId && receiverId !== userId) {
              io.to(receiverId).emit('message:reaction-added', {
                messageId: data.messageId,
                userId,
                emoji: data.emoji,
              });
            }
            if (senderId && senderId !== userId) {
              io.to(senderId).emit('message:reaction-added', {
                messageId: data.messageId,
                userId,
                emoji: data.emoji,
              });
            }
          }
        } catch (error) {
          logger.error(colors.red(`Error adding reaction: ${error}`));
          socket.emit('message:add-reaction:response', {
            success: false,
            error: 'Failed to add reaction',
          });
        }
      }
    );

    // Search messages
    socket.on(
      'message:search',
      async (data: {
        chatId: string;
        searchTerm: string;
        page?: number;
        limit?: number;
      }) => {
        try {
          const options = {
            page: data.page || 1,
            limit: data.limit || 20,
            sortBy: 'createdAt:desc',
          };

          const messages = await MessageService.searchMessages(
            data.chatId,
            data.searchTerm,
            options
          );

          socket.emit('message:search:response', {
            success: true,
            data: messages,
          });
        } catch (error) {
          logger.error(colors.red(`Error searching messages: ${error}`));
          socket.emit('message:search:response', {
            success: false,
            error: 'Failed to search messages',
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

    // Legacy user:connect event for backward compatibility
    socket.on(
      'user:connect',
      async (data: { userId: string; token?: string }) => {
        try {
          const { userId } = data;

          if (!mongoose.Types.ObjectId.isValid(userId)) {
            logger.error(colors.red(`Invalid user ID: ${userId}`));
            socket.emit('error', { message: 'Invalid user ID' });
            return;
          }

          // Set socket user info
          socket.userId = userId;
          socket.lastSeen = new Date();
          socket.join(userId); // Join user's personal room

          // Track active users
          if (!activeUsers.has(userId)) {
            activeUsers.set(userId, new Set());
          }
          activeUsers.get(userId)!.add(socket.id);

          // Update user status to online
          await User.findByIdAndUpdate(
            userId,
            {
              $set: {
                'profile.isOnline': true,
                'metadata.lastLoginAt': new Date(),
              },
            },
            { new: true }
          );

          // Notify other users that this user is online
          socketService.emitUserStatusChange(userId, true, new Date());

          // Send confirmation to user
          socket.emit('user:connected', {
            userId,
            status: 'online',
            timestamp: new Date(),
          });

          logger.info(
            colors.green(`User ${userId} connected via socket ${socket.id}`)
          );
        } catch (error) {
          logger.error(colors.red(`Error in user:connect: ${error}`));
          socket.emit('error', { message: 'Connection failed' });
        }
      }
    );

    // Handle typing indicators
    socket.on('typing:start', ({ chatId, userId, receiverId }) => {
      if (receiverId) {
        socket.to(receiverId).emit('typing:start', { chatId, userId });
      }
    });

    socket.on('typing:stop', ({ chatId, userId, receiverId }) => {
      if (receiverId) {
        socket.to(receiverId).emit('typing:stop', { chatId, userId });
      }
    });

    // Legacy message events (kept for backward compatibility)
    socket.on('message:send', messageData => {
      // Emit to receiver
      if (messageData.receiverId) {
        socket.to(messageData.receiverId).emit('message:received', messageData);
      }

      // Emit to chat room if it's a group chat
      if (messageData.chatId) {
        socket.to(messageData.chatId).emit('message:received', messageData);
      }
    });

    socket.on('message:seen', ({ messageId, userId, chatId }) => {
      // Notify sender that message was seen
      socket
        .to(chatId)
        .emit('message:seen', { messageId, userId, timestamp: new Date() });
    });

    // Handle notification events
    socket.on('notification:send', notificationData => {
      if (notificationData.receiverId) {
        socket
          .to(notificationData.receiverId)
          .emit('notification:received', notificationData);
      }
    });

    // Handle user status updates
    socket.on(
      'user:status',
      async ({ status }: { status: 'online' | 'away' | 'busy' }) => {
        if (socket.userId) {
          try {
            await User.findByIdAndUpdate(socket.userId, {
              $set: {
                'profile.isOnline': status === 'online',
                'metadata.lastLoginAt': new Date(),
              },
            });

            socketService.emitUserStatusChange(
              socket.userId,
              status === 'online',
              new Date()
            );
          } catch (error) {
            logger.error(colors.red(`Error updating user status: ${error}`));
          }
        }
      }
    );

    // Handle disconnection
    const handleDisconnect = async () => {
      if (!socket.userId) return;

      try {
        const userId = socket.userId;

        // Remove from active users tracking
        if (activeUsers.has(userId)) {
          activeUsers.get(userId)!.delete(socket.id);

          // If no more active sockets for this user, mark as offline
          if (activeUsers.get(userId)!.size === 0) {
            activeUsers.delete(userId);

            // Update user status to offline
            await User.findByIdAndUpdate(userId, {
              $set: {
                'profile.isOnline': false,
                'metadata.lastLoginAt': new Date(),
              },
            });

            // Notify other users that this user is offline
            socketService.emitUserStatusChange(userId, false, new Date());

            logger.info(
              colors.yellow(`User ${userId} disconnected and marked offline`)
            );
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

    socket.on('user:disconnect', handleDisconnect);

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

    // Real-time post like
    socket.on('post:like', (data: { postId: string; userId: string }) => {
      io.to(`post:${data.postId}`).emit('post:liked', {
        postId: data.postId,
        userId: data.userId,
        timestamp: new Date(),
      });
    });

    // Real-time post unlike
    socket.on('post:unlike', (data: { postId: string; userId: string }) => {
      io.to(`post:${data.postId}`).emit('post:unliked', {
        postId: data.postId,
        userId: data.userId,
        timestamp: new Date(),
      });
    });

    // Real-time post comment
    socket.on('post:comment', (data: { postId: string; comment: any }) => {
      io.to(`post:${data.postId}`).emit('post:commented', {
        postId: data.postId,
        comment: data.comment,
        timestamp: new Date(),
      });
    });

    // Real-time post share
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

    // Real-time friend request
    socket.on('friend:request:send', (data: { receiverId: string; request: any }) => {
      io.to(data.receiverId).emit('friend:request:received', {
        request: data.request,
        timestamp: new Date(),
      });
    });

    // Real-time friend request accepted
    socket.on('friend:request:accept', (data: { senderId: string; receiverId: string }) => {
      io.to(data.senderId).emit('friend:request:accepted', {
        userId: data.receiverId,
        timestamp: new Date(),
      });
    });

    // Real-time friend request rejected
    socket.on('friend:request:reject', (data: { senderId: string }) => {
      io.to(data.senderId).emit('friend:request:rejected', {
        timestamp: new Date(),
      });
    });

    // Real-time friend removed
    socket.on('friend:remove', (data: { friendId: string }) => {
      io.to(data.friendId).emit('friend:removed', {
        userId: socket.userId,
        timestamp: new Date(),
      });
    });

    // Handle errors
    socket.on('error', error => {
      logger.error(colors.red(`Socket error: ${error}`));
    });
  });

  // Helper function to get online users
  io.getOnlineUsers = () => {
    return Array.from(activeUsers.keys());
  };

  // Helper function to check if user is online
  io.isUserOnline = (userId: string) => {
    return activeUsers.has(userId) && activeUsers.get(userId)!.size > 0;
  };

  // Helper function to emit to specific user
  io.emitToUser = (userId: string, event: string, data: any) => {
    io.to(userId).emit(event, data);
  };
};

// Extend Socket.IO Server interface
declare module 'socket.io' {
  interface Server {
    getOnlineUsers(): string[];
    isUserOnline(userId: string): boolean;
    emitToUser(userId: string, event: string, data: any): void;
  }
}

export const socketHelper = { socket };
