import { Server, Socket } from 'socket.io';
import colors from 'colors';
import { logger } from '../../middlewares/logger.middleware';

/**
 * Call handlers for voice/video calling (WebRTC signaling)
 * WhatsApp/Messenger-like calling functionality
 */

interface CallData {
  callId: string;
  callerId: string;
  receiverId: string;
  callType: 'voice' | 'video';
  offer?: any;
  answer?: any;
  iceCandidate?: any;
}

// Store active calls
const activeCalls = new Map<string, CallData>();

export const registerCallHandlers = (io: Server, socket: Socket) => {

  /**
   * Initiate a call (voice or video)
   */
  socket.on(
    'call:initiate',
    async (data: {
      receiverId: string;
      callType: 'voice' | 'video';
      offer: any;
    }) => {
      try {
        const callerId = socket.userId;
        if (!callerId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const callId = `call_${Date.now()}_${callerId}`;
        const callData: CallData = {
          callId,
          callerId,
          receiverId: data.receiverId,
          callType: data.callType,
          offer: data.offer,
        };

        // Store active call
        activeCalls.set(callId, callData);

        // Check if receiver is online
        const isReceiverOnline = io.isUserOnline?.(data.receiverId);

        if (!isReceiverOnline) {
          socket.emit('call:failed', {
            callId,
            reason: 'User is offline',
          });
          activeCalls.delete(callId);
          return;
        }

        // Send call notification to receiver
        io.to(data.receiverId).emit('call:incoming', {
          callId,
          callerId,
          callerEmail: socket.userEmail,
          callType: data.callType,
          offer: data.offer,
        });

        // Confirm to caller
        socket.emit('call:initiated', {
          callId,
          status: 'ringing',
        });

        logger.info(
          colors.cyan(
            `${data.callType} call initiated: ${callerId} → ${data.receiverId}`
          )
        );
      } catch (error) {
        logger.error(colors.red(`Error initiating call: ${error}`));
        socket.emit('call:failed', {
          reason: 'Failed to initiate call',
        });
      }
    }
  );

  /**
   * Accept call
   */
  socket.on(
    'call:accept',
    async (data: { callId: string; answer: any }) => {
      try {
        const call = activeCalls.get(data.callId);
        if (!call) {
          socket.emit('error', { message: 'Call not found' });
          return;
        }

        // Update call with answer
        call.answer = data.answer;
        activeCalls.set(data.callId, call);

        // Notify caller that call was accepted
        io.to(call.callerId).emit('call:accepted', {
          callId: data.callId,
          answer: data.answer,
        });

        // Confirm to receiver
        socket.emit('call:connected', {
          callId: data.callId,
          status: 'connected',
        });

        logger.info(colors.green(`Call ${data.callId} accepted`));
      } catch (error) {
        logger.error(colors.red(`Error accepting call: ${error}`));
        socket.emit('error', { message: 'Failed to accept call' });
      }
    }
  );

  /**
   * Reject/Decline call
   */
  socket.on('call:reject', async (data: { callId: string; reason?: string }) => {
    try {
      const call = activeCalls.get(data.callId);
      if (!call) {
        socket.emit('error', { message: 'Call not found' });
        return;
      }

      // Notify caller that call was rejected
      io.to(call.callerId).emit('call:rejected', {
        callId: data.callId,
        reason: data.reason || 'Call declined',
      });

      // Remove call from active calls
      activeCalls.delete(data.callId);

      logger.info(colors.yellow(`Call ${data.callId} rejected`));
    } catch (error) {
      logger.error(colors.red(`Error rejecting call: ${error}`));
    }
  });

  /**
   * End call
   */
  socket.on('call:end', async (data: { callId: string }) => {
    try {
      const call = activeCalls.get(data.callId);
      if (!call) {
        return;
      }

      const userId = socket.userId;

      // Notify the other party
      const otherPartyId = userId === call.callerId ? call.receiverId : call.callerId;
      io.to(otherPartyId).emit('call:ended', {
        callId: data.callId,
        endedBy: userId,
      });

      // Remove call from active calls
      activeCalls.delete(data.callId);

      logger.info(colors.blue(`Call ${data.callId} ended by ${userId}`));
    } catch (error) {
      logger.error(colors.red(`Error ending call: ${error}`));
    }
  });

  /**
   * WebRTC ICE candidate exchange
   */
  socket.on(
    'call:ice-candidate',
    async (data: { callId: string; candidate: any }) => {
      try {
        const call = activeCalls.get(data.callId);
        if (!call) {
          return;
        }

        const userId = socket.userId;
        const otherPartyId = userId === call.callerId ? call.receiverId : call.callerId;

        // Forward ICE candidate to the other party
        io.to(otherPartyId).emit('call:ice-candidate', {
          callId: data.callId,
          candidate: data.candidate,
          from: userId,
        });

        logger.info(colors.gray(`ICE candidate exchanged for call ${data.callId}`));
      } catch (error) {
        logger.error(colors.red(`Error exchanging ICE candidate: ${error}`));
      }
    }
  );

  /**
   * Toggle video during call
   */
  socket.on('call:toggle-video', async (data: { callId: string; enabled: boolean }) => {
    try {
      const call = activeCalls.get(data.callId);
      if (!call) {
        return;
      }

      const userId = socket.userId;
      const otherPartyId = userId === call.callerId ? call.receiverId : call.callerId;

      // Notify the other party about video toggle
      io.to(otherPartyId).emit('call:video-toggled', {
        callId: data.callId,
        userId,
        videoEnabled: data.enabled,
      });

      logger.info(
        colors.cyan(
          `Video ${data.enabled ? 'enabled' : 'disabled'} in call ${data.callId}`
        )
      );
    } catch (error) {
      logger.error(colors.red(`Error toggling video: ${error}`));
    }
  });

  /**
   * Toggle audio during call
   */
  socket.on('call:toggle-audio', async (data: { callId: string; enabled: boolean }) => {
    try {
      const call = activeCalls.get(data.callId);
      if (!call) {
        return;
      }

      const userId = socket.userId;
      const otherPartyId = userId === call.callerId ? call.receiverId : call.callerId;

      // Notify the other party about audio toggle
      io.to(otherPartyId).emit('call:audio-toggled', {
        callId: data.callId,
        userId,
        audioEnabled: data.enabled,
      });

      logger.info(
        colors.cyan(
          `Audio ${data.enabled ? 'enabled' : 'disabled'} in call ${data.callId}`
        )
      );
    } catch (error) {
      logger.error(colors.red(`Error toggling audio: ${error}`));
    }
  });

  /**
   * Call busy signal
   */
  socket.on('call:busy', async (data: { callId: string }) => {
    try {
      const call = activeCalls.get(data.callId);
      if (!call) {
        return;
      }

      // Notify caller that receiver is busy
      io.to(call.callerId).emit('call:busy', {
        callId: data.callId,
      });

      // Remove call from active calls
      activeCalls.delete(data.callId);

      logger.info(colors.yellow(`Call ${data.callId} - receiver busy`));
    } catch (error) {
      logger.error(colors.red(`Error sending busy signal: ${error}`));
    }
  });

  /**
   * Group call handlers (for future implementation)
   */
  socket.on(
    'call:group:initiate',
    async (data: {
      participantIds: string[];
      callType: 'voice' | 'video';
    }) => {
      try {
        const callerId = socket.userId;
        if (!callerId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const callId = `group_call_${Date.now()}_${callerId}`;

        // Notify all participants
        data.participantIds.forEach((participantId) => {
          io.to(participantId).emit('call:group:incoming', {
            callId,
            callerId,
            callType: data.callType,
            participants: data.participantIds,
          });
        });

        socket.emit('call:group:initiated', {
          callId,
          participants: data.participantIds,
        });

        logger.info(
          colors.cyan(
            `Group ${data.callType} call initiated: ${callId} with ${data.participantIds.length} participants`
          )
        );
      } catch (error) {
        logger.error(colors.red(`Error initiating group call: ${error}`));
      }
    }
  );

  /**
   * Handle disconnect - end any active calls
   */
  socket.on('disconnect', () => {
    const userId = socket.userId;
    if (!userId) return;

    // Find and end any active calls for this user
    activeCalls.forEach((call, callId) => {
      if (call.callerId === userId || call.receiverId === userId) {
        const otherPartyId = userId === call.callerId ? call.receiverId : call.callerId;

        io.to(otherPartyId).emit('call:ended', {
          callId,
          endedBy: userId,
          reason: 'User disconnected',
        });

        activeCalls.delete(callId);
        logger.info(colors.yellow(`Call ${callId} ended due to disconnect`));
      }
    });
  });
};

/**
 * Get active calls count
 */
export const getActiveCallsCount = (): number => {
  return activeCalls.size;
};

/**
 * Get call details
 */
export const getCallDetails = (callId: string): CallData | undefined => {
  return activeCalls.get(callId);
};
