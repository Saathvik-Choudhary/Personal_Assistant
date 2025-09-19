const logger = require('../utils/logger');
const { aiService } = require('./aiService');
const { voiceService } = require('./voiceService');

class SocketService {
  constructor() {
    this.activeSessions = new Map();
    this.voiceSessions = new Map();
  }

  setupSocketHandlers(io) {
    io.on('connection', (socket) => {
      logger.info(`User connected: ${socket.id}`);

      // Authentication
      socket.on('authenticate', async (data) => {
        try {
          const { userId, token } = data;
          // Verify token and associate socket with user
          socket.userId = userId;
          socket.join(`user_${userId}`);
          
          this.activeSessions.set(socket.id, {
            userId,
            connectedAt: new Date(),
            lastActivity: new Date()
          });

          socket.emit('authenticated', { success: true });
          logger.info(`User ${userId} authenticated on socket ${socket.id}`);
        } catch (error) {
          socket.emit('auth_error', { error: 'Authentication failed' });
          logger.error('Socket authentication error:', error);
        }
      });

      // Chat messages
      socket.on('chat_message', async (data) => {
        try {
          const { message, context } = data;
          const userId = socket.userId;
          
          if (!userId) {
            socket.emit('error', { message: 'Not authenticated' });
            return;
          }

          // Update activity
          this.updateActivity(socket.id);

          // Process with AI
          const aiResponse = await aiService.processUserInput(userId, message, context);
          
          // Send response back
          socket.emit('ai_response', {
            message: aiResponse.response.text,
            intent: aiResponse.intent,
            entities: aiResponse.entities,
            actions: aiResponse.actions,
            suggestions: aiResponse.response.suggestions,
            confidence: aiResponse.confidence
          });

          // Execute any actions
          if (aiResponse.actions && aiResponse.actions.length > 0) {
            socket.emit('actions_executed', aiResponse.actions);
          }

        } catch (error) {
          logger.error('Chat message error:', error);
          socket.emit('error', { message: 'Failed to process message' });
        }
      });

      // Voice messages
      socket.on('voice_message', async (data) => {
        try {
          const { audioData, sessionId, context } = data;
          const userId = socket.userId;
          
          if (!userId) {
            socket.emit('error', { message: 'Not authenticated' });
            return;
          }

          // Convert audio data to buffer
          const audioBuffer = Buffer.from(audioData, 'base64');
          
          // Process voice
          const transcription = await voiceService.speechToText(audioBuffer, userId, context);
          
          // Send transcription
          socket.emit('voice_transcription', {
            text: transcription.text,
            confidence: transcription.confidence,
            timestamps: transcription.timestamps
          });

          // Process with AI
          const aiResponse = await aiService.processUserInput(userId, transcription.text, {
            ...context,
            inputType: 'voice',
            audioMetadata: {
              duration: transcription.duration,
              language: transcription.language
            }
          });

          // Send AI response
          socket.emit('ai_response', {
            message: aiResponse.response.text,
            intent: aiResponse.intent,
            entities: aiResponse.entities,
            actions: aiResponse.actions,
            suggestions: aiResponse.response.suggestions,
            confidence: aiResponse.confidence
          });

          // Generate voice response if requested
          if (context.generateVoiceResponse) {
            const voiceResponse = await voiceService.textToSpeech(
              aiResponse.response.text, 
              userId, 
              { emotion: this.getEmotionFromIntent(aiResponse.intent.intent) }
            );
            
            socket.emit('voice_response', {
              audioData: voiceResponse.audioBuffer.toString('base64'),
              duration: voiceResponse.duration,
              voice: voiceResponse.voice
            });
          }

        } catch (error) {
          logger.error('Voice message error:', error);
          socket.emit('error', { message: 'Failed to process voice message' });
        }
      });

      // Real-time voice streaming
      socket.on('voice_stream_start', (data) => {
        const { sessionId } = data;
        const userId = socket.userId;
        
        this.voiceSessions.set(sessionId, {
          userId,
          socketId: socket.id,
          chunks: [],
          startTime: Date.now()
        });

        socket.emit('voice_stream_ready', { sessionId });
      });

      socket.on('voice_stream_chunk', async (data) => {
        try {
          const { sessionId, audioChunk } = data;
          const session = this.voiceSessions.get(sessionId);
          
          if (!session) {
            socket.emit('error', { message: 'Voice session not found' });
            return;
          }

          // Add chunk to session
          session.chunks.push(Buffer.from(audioChunk, 'base64'));
          
          // Process in real-time (optional)
          if (session.chunks.length % 5 === 0) { // Process every 5 chunks
            const combinedAudio = Buffer.concat(session.chunks);
            const vad = await voiceService.detectVoiceActivity(combinedAudio);
            
            if (vad.hasVoice) {
              socket.emit('voice_activity_detected', {
                energy: vad.energy,
                confidence: vad.confidence
              });
            }
          }

        } catch (error) {
          logger.error('Voice stream chunk error:', error);
        }
      });

      socket.on('voice_stream_end', async (data) => {
        try {
          const { sessionId } = data;
          const session = this.voiceSessions.get(sessionId);
          
          if (!session) {
            socket.emit('error', { message: 'Voice session not found' });
            return;
          }

          // Combine all chunks
          const fullAudio = Buffer.concat(session.chunks);
          
          // Process complete audio
          const transcription = await voiceService.speechToText(fullAudio, session.userId);
          
          socket.emit('voice_stream_complete', {
            text: transcription.text,
            confidence: transcription.confidence,
            duration: Date.now() - session.startTime
          });

          // Clean up session
          this.voiceSessions.delete(sessionId);

        } catch (error) {
          logger.error('Voice stream end error:', error);
        }
      });

      // Wake word detection
      socket.on('wake_word_detected', async (data) => {
        try {
          const { audioData } = data;
          const userId = socket.userId;
          
          const audioBuffer = Buffer.from(audioData, 'base64');
          const wakeWordResult = await voiceService.detectWakeWord(audioBuffer, userId);
          
          if (wakeWordResult.detected) {
            socket.emit('wake_word_confirmed', {
              wakeWord: wakeWordResult.wakeWord,
              confidence: wakeWordResult.confidence
            });
            
            // Start listening mode
            socket.emit('start_listening', { 
              message: "I'm listening. How can I help you?" 
            });
          }

        } catch (error) {
          logger.error('Wake word detection error:', error);
        }
      });

      // Proactive suggestions
      socket.on('request_suggestions', async () => {
        try {
          const userId = socket.userId;
          if (!userId) return;

          const suggestions = await aiService.generateProactiveSuggestions(userId);
          socket.emit('proactive_suggestions', suggestions);

        } catch (error) {
          logger.error('Proactive suggestions error:', error);
        }
      });

      // Typing indicators
      socket.on('typing_start', () => {
        socket.broadcast.to(`user_${socket.userId}`).emit('user_typing', {
          userId: socket.userId,
          isTyping: true
        });
      });

      socket.on('typing_stop', () => {
        socket.broadcast.to(`user_${socket.userId}`).emit('user_typing', {
          userId: socket.userId,
          isTyping: false
        });
      });

      // Disconnect handling
      socket.on('disconnect', () => {
        logger.info(`User disconnected: ${socket.id}`);
        
        // Clean up sessions
        this.activeSessions.delete(socket.id);
        
        // Clean up voice sessions for this socket
        for (const [sessionId, session] of this.voiceSessions.entries()) {
          if (session.socketId === socket.id) {
            this.voiceSessions.delete(sessionId);
          }
        }
      });

      // Error handling
      socket.on('error', (error) => {
        logger.error('Socket error:', error);
      });
    });

    // Periodic proactive suggestions
    setInterval(async () => {
      try {
        for (const [socketId, session] of this.activeSessions.entries()) {
          const socket = io.sockets.sockets.get(socketId);
          if (socket && this.isUserActive(socketId)) {
            const suggestions = await aiService.generateProactiveSuggestions(session.userId);
            if (suggestions && suggestions.length > 0) {
              socket.emit('proactive_suggestions', suggestions);
            }
          }
        }
      } catch (error) {
        logger.error('Periodic suggestions error:', error);
      }
    }, 300000); // Every 5 minutes
  }

  // Helper methods
  updateActivity(socketId) {
    const session = this.activeSessions.get(socketId);
    if (session) {
      session.lastActivity = new Date();
    }
  }

  isUserActive(socketId) {
    const session = this.activeSessions.get(socketId);
    if (!session) return false;
    
    const now = new Date();
    const timeSinceActivity = now - session.lastActivity;
    return timeSinceActivity < 300000; // 5 minutes
  }

  getEmotionFromIntent(intent) {
    const emotionMap = {
      urgent: 'urgent',
      schedule: 'friendly',
      task: 'neutral',
      communication: 'friendly',
      reminder: 'calm',
      query: 'neutral'
    };
    
    return emotionMap[intent] || 'neutral';
  }

  // Broadcast to specific user
  broadcastToUser(userId, event, data) {
    const io = require('../index').io; // Get io instance
    io.to(`user_${userId}`).emit(event, data);
  }

  // Get active sessions
  getActiveSessions() {
    return Array.from(this.activeSessions.values());
  }
}

// Singleton instance
const socketService = new SocketService();

module.exports = { socketService, setupSocketHandlers: (io) => socketService.setupSocketHandlers(io) };
