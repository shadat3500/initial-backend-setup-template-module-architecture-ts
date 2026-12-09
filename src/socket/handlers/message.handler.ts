import { Server, Socket } from 'socket.io';
import { Types } from 'mongoose';
import colors from 'colors';
import { MessageService } from '../../modules/message/message.service';
import { IMessage, MessageType } from '../../modules/message/message.interface';
import { logger } from '../../middlewares/logger.middleware';

/**
 * Enhanced message handlers with WhatsApp/Messenger-like features
 */
export const registerMessageHandlers = (io: Server, socket: Socket) => {

  /**
   * Send message with delivery status
   */
  socket.on(
    'message:send',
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
          status: {
            isSent: true,
            sentAt: new Date(),
          },
        };

        if (messageData.replyToId) {
          payload.replyTo = new Types.ObjectId(messageData.replyToId);
        }

        // Save message to database
        const savedMessage = await MessageService.sendMessage(payload);

        // Emit to sender (confirmation with 'sent' status)
        socket.emit('message:sent', {
          success: true,
          data: savedMessage,
          status: 'sent',
        });

        // Check if receiver is online
        const isReceiverOnline = io.isUserOnline?.(messageData.receiverId);

        if (isReceiverOnline) {
          // Emit to receiver (if online, mark as delivered)
          io.to(messageData.receiverId).emit('message:received', {
            ...savedMessage,
            status: 'delivered',
          });

          // Update message status to delivered
          await MessageService.updateMessageStatus(
            savedMessage._id.toString(),
            'delivered'
          );

          // Notify sender that message was delivered
          socket.emit('message:delivered', {
            messageId: savedMessage._id,
            timestamp: new Date(),
          });
        } else {
          // Receiver offline - will be delivered when they come online
          logger.info(
            colors.blue(
              `Message ${savedMessage._id} saved. Receiver ${messageData.receiverId} is offline.`
            )
          );
        }
      } catch (error) {
        logger.error(colors.red(`Error sending message: ${error}`));
        socket.emit('message:sent', {
          success: false,
          error: 'Failed to send message',
        });
      }
    }
  );

  /**
   * Mark message as delivered
   */
  socket.on('message:delivered', async (data: { messageId: string }) => {
    try {
      const message = await MessageService.updateMessageStatus(
        data.messageId,
        'delivered'
      );

      // Notify sender that message was delivered
      if (message && message.senderId) {
        io.to(message.senderId.toString()).emit('message:delivered', {
          messageId: data.messageId,
          timestamp: new Date(),
        });
      }
    } catch (error) {
      logger.error(colors.red(`Error marking message as delivered: ${error}`));
    }
  });

  /**
   * Mark message as read (with blue checkmarks)
   */
  socket.on('message:read', async (data: { messageId: string }) => {
    try {
      const message = await MessageService.markMessageSeen(data.messageId);

      // Notify sender that message was read (blue checkmarks)
      if (message && message.senderId) {
        io.to(message.senderId.toString()).emit('message:read', {
          messageId: data.messageId,
          userId: socket.userId,
          timestamp: new Date(),
        });
      }

      socket.emit('message:read:response', {
        success: true,
        data: message,
      });
    } catch (error) {
      logger.error(colors.red(`Error marking message as read: ${error}`));
      socket.emit('message:read:response', {
        success: false,
        error: 'Failed to mark message as read',
      });
    }
  });

  /**
   * Mark all messages in a chat as read
   */
  socket.on(
    'messages:read-all',
    async (data: { chatId?: string; senderId?: string }) => {
      try {
        const userId = socket.userId;
        if (!userId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        // Mark all unread messages from sender as read
        const result = await MessageService.markAllMessagesAsRead(
          userId,
          data.senderId || ''
        );

        // Notify sender that all messages were read
        if (data.senderId) {
          io.to(data.senderId).emit('messages:read-all', {
            userId,
            count: result.modifiedCount,
            timestamp: new Date(),
          });
        }

        socket.emit('messages:read-all:response', {
          success: true,
          count: result.modifiedCount,
        });
      } catch (error) {
        logger.error(colors.red(`Error marking all messages as read: ${error}`));
        socket.emit('messages:read-all:response', {
          success: false,
          error: 'Failed to mark messages as read',
        });
      }
    }
  );

  /**
   * Typing indicator (start)
   */
  socket.on(
    'typing:start',
    ({ chatId, receiverId }: { chatId?: string; receiverId: string }) => {
      if (receiverId) {
        io.to(receiverId).emit('typing:start', {
          chatId,
          userId: socket.userId,
          userEmail: socket.userEmail,
        });
      }
    }
  );

  /**
   * Typing indicator (stop)
   */
  socket.on(
    'typing:stop',
    ({ chatId, receiverId }: { chatId?: string; receiverId: string }) => {
      if (receiverId) {
        io.to(receiverId).emit('typing:stop', {
          chatId,
          userId: socket.userId,
        });
      }
    }
  );

  /**
   * Voice recording indicator
   */
  socket.on('recording:start', ({ receiverId }: { receiverId: string }) => {
    if (receiverId) {
      io.to(receiverId).emit('recording:start', {
        userId: socket.userId,
      });
    }
  });

  socket.on('recording:stop', ({ receiverId }: { receiverId: string }) => {
    if (receiverId) {
      io.to(receiverId).emit('recording:stop', {
        userId: socket.userId,
      });
    }
  });

  /**
   * Delete message
   */
  socket.on('message:delete', async (data: { messageId: string }) => {
    try {
      const userId = socket.userId;
      if (!userId) {
        socket.emit('error', { message: 'User not authenticated' });
        return;
      }

      const message = await MessageService.deleteMessage(userId, data.messageId);

      socket.emit('message:delete:response', {
        success: true,
        data: message,
      });

      // Notify receiver about deletion
      if (message && message.receiverId) {
        io.to(message.receiverId.toString()).emit('message:deleted', {
          messageId: data.messageId,
          deletedBy: userId,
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

  /**
   * Update/Edit message
   */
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
          io.to(updatedMessage.receiverId.toString()).emit('message:updated', {
            ...updatedMessage,
            isEdited: true,
          });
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

  /**
   * Add reaction to message (like WhatsApp)
   */
  socket.on(
    'message:react',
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

        socket.emit('message:react:response', {
          success: true,
          data: message,
        });

        // Notify other users in the chat
        if (message) {
          const receiverId = message.receiverId?.toString();
          const senderId = message.senderId?.toString();

          if (receiverId && receiverId !== userId) {
            io.to(receiverId).emit('message:reacted', {
              messageId: data.messageId,
              userId,
              emoji: data.emoji,
            });
          }
          if (senderId && senderId !== userId) {
            io.to(senderId).emit('message:reacted', {
              messageId: data.messageId,
              userId,
              emoji: data.emoji,
            });
          }
        }
      } catch (error) {
        logger.error(colors.red(`Error adding reaction: ${error}`));
        socket.emit('message:react:response', {
          success: false,
          error: 'Failed to add reaction',
        });
      }
    }
  );

  /**
   * Forward message
   */
  socket.on(
    'message:forward',
    async (data: { messageId: string; receiverIds: string[] }) => {
      try {
        const senderId = socket.userId;
        if (!senderId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const originalMessage = await MessageService.getMessageById(
          data.messageId
        );
        if (!originalMessage) {
          socket.emit('message:forward:response', {
            success: false,
            error: 'Message not found',
          });
          return;
        }

        // Forward to multiple receivers
        const forwardedMessages = [];
        for (const receiverId of data.receiverIds) {
          const payload: Partial<IMessage> = {
            senderId: new Types.ObjectId(senderId),
            receiverId: new Types.ObjectId(receiverId),
            content: originalMessage.content,
            isForwarded: true,
            status: {
              isSent: true,
              sentAt: new Date(),
            },
          };

          const forwarded = await MessageService.sendMessage(payload);
          forwardedMessages.push(forwarded);

          // Send to receiver if online
          if (io.isUserOnline?.(receiverId)) {
            io.to(receiverId).emit('message:received', forwarded);
          }
        }

        socket.emit('message:forward:response', {
          success: true,
          data: forwardedMessages,
        });
      } catch (error) {
        logger.error(colors.red(`Error forwarding message: ${error}`));
        socket.emit('message:forward:response', {
          success: false,
          error: 'Failed to forward message',
        });
      }
    }
  );

  /**
   * Search messages in chat
   */
  socket.on(
    'messages:search',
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

        socket.emit('messages:search:response', {
          success: true,
          data: messages,
        });
      } catch (error) {
        logger.error(colors.red(`Error searching messages: ${error}`));
        socket.emit('messages:search:response', {
          success: false,
          error: 'Failed to search messages',
        });
      }
    }
  );
};
