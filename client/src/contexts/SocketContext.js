import React, { createContext, useContext, useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [realTimeMessages, setRealTimeMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [voiceSession, setVoiceSession] = useState(null);
  const { user, token } = useAuth();

  useEffect(() => {
    if (user && token) {
      const newSocket = io(process.env.REACT_APP_SOCKET_URL || 'http://localhost:3000', {
        auth: {
          userId: user.id,
          token: token
        },
        transports: ['websocket', 'polling']
      });

      // Connection events
      newSocket.on('connect', () => {
        console.log('Socket connected:', newSocket.id);
        setIsConnected(true);
        setConnectionError(null);
        toast.success('Connected to AI Assistant');
      });

      newSocket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
        setIsConnected(false);
        if (reason === 'io server disconnect') {
          // Server disconnected, try to reconnect
          newSocket.connect();
        }
      });

      newSocket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        setConnectionError(error.message);
        setIsConnected(false);
        toast.error('Connection to AI Assistant failed');
      });

      // Authentication events
      newSocket.on('authenticated', (data) => {
        console.log('Socket authenticated:', data);
        toast.success('AI Assistant ready');
      });

      newSocket.on('auth_error', (error) => {
        console.error('Socket auth error:', error);
        toast.error('Authentication failed');
      });

      // Chat events
      newSocket.on('ai_response', (data) => {
        console.log('AI response received:', data);
        setRealTimeMessages(prev => [...prev, {
          id: Date.now().toString(),
          type: 'assistant',
          content: data.message,
          intent: data.intent,
          entities: data.entities,
          actions: data.actions,
          suggestions: data.suggestions,
          confidence: data.confidence,
          timestamp: new Date()
        }]);
      });

      newSocket.on('actions_executed', (actions) => {
        console.log('Actions executed:', actions);
        actions.forEach(action => {
          switch (action.type) {
            case 'schedule':
              toast.success('Event scheduled successfully');
              break;
            case 'task':
              toast.success('Task created successfully');
              break;
            case 'reminder':
              toast.success('Reminder set successfully');
              break;
            case 'communication':
              toast.success('Message sent successfully');
              break;
            default:
              toast.success('Action completed');
          }
        });
      });

      // Voice events
      newSocket.on('voice_transcription', (data) => {
        console.log('Voice transcription:', data);
        setRealTimeMessages(prev => [...prev, {
          id: Date.now().toString(),
          type: 'user',
          content: data.text,
          inputType: 'voice',
          confidence: data.confidence,
          timestamps: data.timestamps,
          timestamp: new Date()
        }]);
      });

      newSocket.on('voice_response', (data) => {
        console.log('Voice response received:', data);
        // Handle voice response audio
        const audio = new Audio(`data:audio/mp3;base64,${data.audioData}`);
        audio.play().catch(error => {
          console.error('Error playing voice response:', error);
        });
      });

      // Real-time voice streaming
      newSocket.on('voice_stream_ready', (data) => {
        console.log('Voice stream ready:', data);
        setVoiceSession(data);
      });

      newSocket.on('voice_activity_detected', (data) => {
        console.log('Voice activity detected:', data);
        // Handle voice activity detection
      });

      newSocket.on('voice_stream_complete', (data) => {
        console.log('Voice stream complete:', data);
        setVoiceSession(null);
      });

      // Wake word events
      newSocket.on('wake_word_confirmed', (data) => {
        console.log('Wake word confirmed:', data);
        toast.success(`Wake word detected: ${data.wakeWord}`);
      });

      newSocket.on('start_listening', (data) => {
        console.log('Start listening:', data);
        toast.success(data.message);
      });

      // Typing indicators
      newSocket.on('user_typing', (data) => {
        if (data.userId !== user.id) {
          setTypingUsers(prev => {
            if (data.isTyping) {
              return [...prev.filter(u => u.userId !== data.userId), data];
            } else {
              return prev.filter(u => u.userId !== data.userId);
            }
          });
        }
      });

      // Proactive suggestions
      newSocket.on('proactive_suggestions', (suggestions) => {
        console.log('Proactive suggestions:', suggestions);
        if (suggestions && suggestions.length > 0) {
          toast.success('New suggestions available', {
            duration: 5000,
            action: {
              label: 'View',
              onClick: () => {
                // Handle viewing suggestions
                console.log('Viewing suggestions:', suggestions);
              }
            }
          });
        }
      });

      // Error handling
      newSocket.on('error', (error) => {
        console.error('Socket error:', error);
        toast.error(error.message || 'An error occurred');
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
        setSocket(null);
        setIsConnected(false);
      };
    }
  }, [user, token]);

  const sendMessage = (message, context = {}) => {
    if (socket && isConnected) {
      socket.emit('chat_message', { message, context });
    } else {
      toast.error('Not connected to AI Assistant');
    }
  };

  const sendVoiceMessage = (audioData, sessionId, context = {}) => {
    if (socket && isConnected) {
      socket.emit('voice_message', { audioData, sessionId, context });
    } else {
      toast.error('Not connected to AI Assistant');
    }
  };

  const startVoiceStream = (sessionId) => {
    if (socket && isConnected) {
      socket.emit('voice_stream_start', { sessionId });
    } else {
      toast.error('Not connected to AI Assistant');
    }
  };

  const sendVoiceChunk = (sessionId, audioChunk) => {
    if (socket && isConnected) {
      socket.emit('voice_stream_chunk', { sessionId, audioChunk });
    }
  };

  const endVoiceStream = (sessionId) => {
    if (socket && isConnected) {
      socket.emit('voice_stream_end', { sessionId });
    }
  };

  const detectWakeWord = (audioData) => {
    if (socket && isConnected) {
      socket.emit('wake_word_detected', { audioData });
    } else {
      toast.error('Not connected to AI Assistant');
    }
  };

  const requestSuggestions = () => {
    if (socket && isConnected) {
      socket.emit('request_suggestions');
    } else {
      toast.error('Not connected to AI Assistant');
    }
  };

  const startTyping = () => {
    if (socket && isConnected) {
      socket.emit('typing_start');
    }
  };

  const stopTyping = () => {
    if (socket && isConnected) {
      socket.emit('typing_stop');
    }
  };

  const value = {
    socket,
    isConnected,
    connectionError,
    realTimeMessages,
    typingUsers,
    voiceSession,
    sendMessage,
    sendVoiceMessage,
    startVoiceStream,
    sendVoiceChunk,
    endVoiceStream,
    detectWakeWord,
    requestSuggestions,
    startTyping,
    stopTyping
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};
