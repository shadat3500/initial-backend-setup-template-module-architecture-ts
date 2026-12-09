import { StatusCodes } from 'http-status-codes';
import { Types } from 'mongoose';
import { IPaginationOptions, IPaginationResult } from '../../types/pagination';
import Chat from '../chat/chat.model';
import { ChatService } from '../chat/chat.service';
import { User } from '../user/user.model';
import { IMessage } from './message.interface';
import Message from './message.model';
import colors from 'colors';
import ApiError from '../../errors/ApiError';
import { logger } from '../../middlewares/logger.middleware';

// View all messages by receiver ID (aligned with GET /:receiverId)
const getAllMessagesByReceiverId = async (
  filter: Record<string, any>,
  options: IPaginationOptions
): Promise<IPaginationResult<IMessage>> => {
  const query = {
    $or: [
      { senderId: filter.senderId, receiverId: filter.receiverId },
      { senderId: filter.receiverId, receiverId: filter.senderId },
    ],
    isDeleted: false,
  };

  // Update messages to mark them as seen by the receiver
  await Message.updateMany(
    {
      $or: [
        {
          senderId: new Types.ObjectId(filter.receiverId),
          receiverId: new Types.ObjectId(filter.senderId),
        },
      ],
      seenBy: { $nin: [new Types.ObjectId(filter.senderId)] },
      deliveryStatus: { $ne: 'seen' },
    },
    {
      $addToSet: { seenBy: new Types.ObjectId(filter?.senderId) },
      deliveryStatus: 'seen',
    }
  );
  options.populate = [
    {
      path: 'receiverId',
      select: 'profile email',
      populate: {
        path: 'profile',
        select: 'fullName profileImage',
      },
    },
    {
      path: 'replyTo',
      select: 'content senderId',
    },
    {
      path: 'forwardedFrom',
      select: 'content senderId',
    },
  ];
  options.sortBy = options.sortBy || 'createdAt';
  const result = await Message.paginate(query, options);
  return result;
};

// View all messages in a chat
const viewAllMessages = async (chatId: string, receiverId: string) => {
  const result = await Message.updateMany(
    {
      chatId: new Types.ObjectId(chatId),
      receiverId: new Types.ObjectId(receiverId),
      deliveryStatus: 'sent',
      isDeleted: false,
    },
    { seenBy: [receiverId], deliveryStatus: 'seen' },
    { new: true }
  );
  return result;
};

// Count unviewed messages
const unviewedMessagesCount = async (
  userId: string,
  chatId?: string
): Promise<number> => {
  const query: Record<string, any> = {
    chatId: new Types.ObjectId(chatId),
    receiverId: new Types.ObjectId(userId),
    isDeleted: false,
    seenBy: { $nin: [userId] },
  };

  return Message.countDocuments(query);
};

// Send a message
const sendMessage = async (payload: Partial<IMessage>) => {
  if (!payload?.senderId || !payload?.receiverId || !payload?.content) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Missing required fields');
  }
  let chatId: string = '';
  // Check if an existing chat exists
  const existingChat = await ChatService.checkSenderIdExistInChat(
    payload?.senderId.toString(),
    payload?.receiverId.toString()
  );
  if (existingChat) {
    chatId = existingChat._id;
  } else {
    // Create a new chat if none exists
    const newChat = await ChatService.createSingleChat(
      payload.senderId.toString(),
      payload.receiverId.toString()
    );
    if (!newChat) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Chat Not Found');
    }
    chatId = newChat._id as string;
  }

  // Set chatId in payload
  payload.chatId = new Types.ObjectId(chatId);
  const newMessage = await Message.create(payload);
  // Update last message in chat
  const chat = await Chat.findById(payload.chatId);
  if (chat) {
    chat.lastMessage = newMessage?.id;
    chat.updatedAt = newMessage?.createdAt;
    await chat.save();
  }

  // update chat
  const updateChat = await Chat.findById(payload.chatId);

  // update message
  const message = await Message.findById(newMessage.id);
  return message;
};

// Update message
const updateMessage = async (
  messageId: string,
  text: string
): Promise<IMessage | null> => {
  const message = await Message.findOne({
    _id: messageId,
    isDeleted: false,
  });
  if (!message) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Message not found');
  }
  message.content.text = text;
  await message.save();

  return message;
};

// Delete message
const deleteMessage = async (
  userId: string,
  messageId: string
): Promise<IMessage | null> => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'User not found');
  }
  const message = await Message.findById(messageId);
  if (!message) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Message not found');
  }
  if (message.senderId.toString() !== userId) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'You are not allowed to delete this message'
    );
  }
  message.isDeleted = true;
  await message.save();

  return message;
};

// Mark message as seen
const markMessageSeen = async (messageId: string): Promise<IMessage | null> => {
  const message = await Message.findOne({
    _id: messageId,
    isDeleted: false,
  });
  if (message) {
    message.deliveryStatus = 'seen';
    await message.save();
  }

  return message;
};

// Update delivery status
const updateDeliveryStatus = async (
  messageId: string,
  status: 'delivered' | 'seen'
): Promise<IMessage | null> => {
  const message = await Message.findByIdAndUpdate(
    messageId,
    { deliveryStatus: status },
    { new: true }
  );
  return message;
};

// Add reaction
const addReaction = async (
  messageId: string,
  userId: string,
  emoji: string
): Promise<IMessage | null> => {
  const message = await Message.findByIdAndUpdate(
    messageId,
    {
      $push: {
        reactions: { userId: new Types.ObjectId(userId), emoji },
      },
    },
    { new: true }
  );
  return message;
};

// Remove reaction
const removeReaction = async (
  messageId: string,
  userId: string
): Promise<IMessage | null> => {
  const message = await Message.findByIdAndUpdate(
    messageId,
    {
      $pull: {
        reactions: { userId: new Types.ObjectId(userId) },
      },
    },
    { new: true }
  );
  return message;
};

// Reply to a message
const replyToMessage = async (
  payload: IMessage,
  replyToId: string
): Promise<IMessage> => {
  const replyToMessage = await Message.findById(replyToId);
  if (!replyToMessage) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Message to reply to not found');
  }
  const newMessage = await Message.create({
    ...payload,
    replyTo: new Types.ObjectId(replyToId),
    deliveryStatus: 'sent',
  });

  if (payload.chatId) {
    const chat = await Chat.findById(payload.chatId);
    if (chat) {
      chat.lastMessage = new Types.ObjectId(newMessage._id);
      chat.updatedAt = newMessage.createdAt;
      await chat.save();
    }
  }
  return newMessage;
};

// Forward a message
const forwardMessage = async (
  messageId: string,
  senderId: string,
  chatIds: string[]
): Promise<IMessage[]> => {
  const originalMessage = await Message.findById(messageId);
  if (!originalMessage) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Message not found');
  }

  const forwardedMessages: IMessage[] = [];
  for (const chatId of chatIds) {
    const newMessage = await Message.create({
      chatId: new Types.ObjectId(chatId),
      senderId: new Types.ObjectId(senderId),
      receiverId: originalMessage.receiverId,
      content: originalMessage.content,
      forwardedFrom: new Types.ObjectId(messageId),
      deliveryStatus: 'sent',
    });

    const chat = await Chat.findById(chatId);
    if (chat) {
      chat.lastMessage = new Types.ObjectId(newMessage._id);
      chat.updatedAt = newMessage.createdAt;
      await chat.save();
    }

    forwardedMessages.push(newMessage);
  }

  return forwardedMessages;
};

// Pin a message
const pinMessage = async (
  messageId: string,
  chatId: string
): Promise<IMessage | null> => {
  const message = await Message.findByIdAndUpdate(
    messageId,
    { isPinned: true },
    { new: true }
  );

  if (message) {
    await Chat.findByIdAndUpdate(chatId, {
      $addToSet: { pinnedMessages: new Types.ObjectId(messageId) },
    });
  }

  return message;
};

// Unpin a message
const unpinMessage = async (
  messageId: string,
  chatId: string
): Promise<IMessage | null> => {
  const message = await Message.findByIdAndUpdate(
    messageId,
    { isPinned: false },
    { new: true }
  );

  if (message) {
    await Chat.findByIdAndUpdate(chatId, {
      $pull: { pinnedMessages: new Types.ObjectId(messageId) },
    });
  }

  return message;
};

// Search messages
const searchMessages = async (
  chatId: string,
  searchTerm: string,
  options: IPaginationOptions
): Promise<IPaginationResult<IMessage>> => {
  const query = {
    chatId: new Types.ObjectId(chatId),
    isDeleted: false,
    'content.text': { $regex: searchTerm, $options: 'i' },
  };

  options.populate = [
    {
      path: 'senderId',
      select: 'firstName lastName profileImage email',
    },
    {
      path: 'receiverId',
      select: 'firstName lastName profileImage email',
    },
  ];
  options.sortBy = options.sortBy || 'createdAt';
  return Message.paginate(query, options);
};

// Typing indicator
const sendTypingIndicator = async (chatId: string, userId: string) => {

};

// Stop typing indicator
const stopTypingIndicator = async (chatId: string, userId: string) => {

};

/**
 * Update message status (sent, delivered, read)
 */
const updateMessageStatus = async (
  messageId: string,
  status: 'sent' | 'delivered' | 'read'
): Promise<IMessage | null> => {
  try {
    const statusField =
      status === 'sent'
        ? { 'status.isSent': true, 'status.sentAt': new Date() }
        : status === 'delivered'
        ? { 'status.isDelivered': true, 'status.deliveredAt': new Date() }
        : { 'status.isRead': true, 'status.readAt': new Date() };

    const message = await Message.findByIdAndUpdate(
      messageId,
      { $set: statusField },
      { new: true }
    );

    return message;
  } catch (error) {
    logger.error(colors.red(`Error updating message status: ${error}`));
    throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Failed to update message status');
  }
};

/**
 * Mark all messages as read
 */
const markAllMessagesAsRead = async (
  userId: string,
  senderId: string
): Promise<any> => {
  try {
    const result = await Message.updateMany(
      {
        receiverId: new Types.ObjectId(userId),
        senderId: new Types.ObjectId(senderId),
        'status.isRead': { $ne: true },
      },
      {
        $set: {
          'status.isRead': true,
          'status.readAt': new Date(),
        },
      }
    );

    return result;
  } catch (error) {
    logger.error(colors.red(`Error marking all messages as read: ${error}`));
    throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Failed to mark messages as read');
  }
};

/**
 * Get message by ID
 */
const getMessageById = async (messageId: string): Promise<IMessage | null> => {
  try {
    const message = await Message.findById(messageId)
      .populate('senderId', 'profile email')
      .populate('receiverId', 'profile email');

    return message;
  } catch (error) {
    logger.error(colors.red(`Error getting message by ID: ${error}`));
    throw new ApiError(StatusCodes.INTERNAL_SERVER_ERROR, 'Failed to get message');
  }
};

export const MessageService = {
  getAllMessagesByReceiverId,
  viewAllMessages,
  unviewedMessagesCount,
  sendMessage,
  updateMessage,
  deleteMessage,
  markMessageSeen,
  updateDeliveryStatus,
  addReaction,
  removeReaction,
  replyToMessage,
  forwardMessage,
  pinMessage,
  unpinMessage,
  searchMessages,
  sendTypingIndicator,
  stopTypingIndicator,
  updateMessageStatus,
  markAllMessagesAsRead,
  getMessageById,
};
