import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, 
  MicOff, 
  Send, 
  Volume2, 
  VolumeX, 
  Settings, 
  Download,
  Trash2,
  Search,
  Lightbulb,
  Clock,
  User,
  Bot
} from 'lucide-react';
import { useAI } from '../../contexts/AIContext';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import MessageBubble from './MessageBubble';
import VoiceProcessingWindow from './VoiceProcessingWindow';
import SuggestionCards from './SuggestionCards';
import TypingIndicator from './TypingIndicator';

const ChatInterface = () => {
  const { 
    conversationHistory, 
    isProcessing, 
    sendMessage, 
    sendVoiceMessage,
    proactiveSuggestions,
    voiceSettings,
    setVoiceSettings
  } = useAI();
  
  const { 
    isConnected, 
    sendMessage: socketSendMessage,
    startTyping,
    stopTyping,
    typingUsers,
    requestSuggestions
  } = useSocket();
  
  const { user } = useAuth();

  const [inputMessage, setInputMessage] = useState('');
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showVoiceWindow, setShowVoiceWindow] = useState(false);
  const [voiceSessionId, setVoiceSessionId] = useState(null);
  const [currentTranscription, setCurrentTranscription] = useState('');
  const [voiceActivity, setVoiceActivity] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const voiceActivityTimeoutRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversationHistory]);

  // Initialize voice recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onstart = () => {
        setIsListening(true);
        setVoiceActivity(true);
      };

      recognitionRef.current.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }

        setCurrentTranscription(interimTranscript);
        
        if (finalTranscript) {
          handleVoiceInput(finalTranscript);
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        setVoiceActivity(false);
        toast.error('Voice recognition error');
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
        setVoiceActivity(false);
      };
    }
  }, []);

  // Voice activity detection
  useEffect(() => {
    if (voiceActivity) {
      if (voiceActivityTimeoutRef.current) {
        clearTimeout(voiceActivityTimeoutRef.current);
      }
      voiceActivityTimeoutRef.current = setTimeout(() => {
        setVoiceActivity(false);
      }, 2000);
    }
  }, [voiceActivity]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isProcessing) return;

    const message = inputMessage.trim();
    setInputMessage('');
    
    // Add user message to history immediately
    const userMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: message,
      timestamp: new Date()
    };

    // Send via socket for real-time processing
    if (isConnected) {
      socketSendMessage(message, { inputType: 'text' });
    } else {
      // Fallback to HTTP API
      await sendMessage(message, { inputType: 'text' });
    }
  };

  const handleVoiceInput = async (transcript) => {
    if (!transcript.trim()) return;

    setCurrentTranscription('');
    
    // Send voice message
    if (isConnected) {
      socketSendMessage(transcript, { inputType: 'voice' });
    } else {
      await sendMessage(transcript, { inputType: 'voice' });
    }
  };

  const startVoiceRecording = () => {
    if (!isVoiceMode) {
      setIsVoiceMode(true);
      setShowVoiceWindow(true);
      return;
    }

    if (isRecording) return;

    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(stream => {
        mediaRecorderRef.current = new MediaRecorder(stream);
        audioChunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (event) => {
          audioChunksRef.current.push(event.data);
        };

        mediaRecorderRef.current.onstop = async () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const sessionId = Date.now().toString();
          setVoiceSessionId(sessionId);

          // Convert to base64 for API
          const reader = new FileReader();
          reader.onloadend = async () => {
            const base64Audio = reader.result.split(',')[1];
            await sendVoiceMessage(base64Audio, { inputType: 'voice' });
          };
          reader.readAsDataURL(audioBlob);

          // Stop all tracks
          stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorderRef.current.start();
        setIsRecording(true);
        setVoiceActivity(true);
      })
      .catch(error => {
        console.error('Error accessing microphone:', error);
        toast.error('Microphone access denied');
      });
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setVoiceActivity(false);
    }
  };

  const toggleVoiceMode = () => {
    if (isVoiceMode) {
      if (isRecording) {
        stopVoiceRecording();
      }
      setIsVoiceMode(false);
      setShowVoiceWindow(false);
      setCurrentTranscription('');
    } else {
      setIsVoiceMode(true);
      setShowVoiceWindow(true);
    }
  };

  const startContinuousListening = () => {
    if (recognitionRef.current && !isListening) {
      recognitionRef.current.start();
    }
  };

  const stopContinuousListening = () => {
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const clearConversation = async () => {
    if (window.confirm('Are you sure you want to clear the conversation history?')) {
      // This would call the clear function from AI context
      toast.success('Conversation cleared');
    }
  };

  const exportConversation = async () => {
    // This would call the export function from AI context
    toast.success('Conversation exported');
  };

  const handleSuggestionClick = (suggestion) => {
    setInputMessage(suggestion);
    inputRef.current?.focus();
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    // This would call the search function from AI context
    setTimeout(() => {
      setIsSearching(false);
      toast.success('Search completed');
    }, 1000);
  };

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-purple-50 to-blue-50">
      {/* Header */}
      <div className="glass p-4 border-b border-white/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full flex items-center justify-center">
              <Bot className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-gray-800">Alex</h1>
              <p className="text-sm text-gray-600">
                {isConnected ? 'Connected' : 'Disconnected'} • 
                {isProcessing ? ' Processing...' : ' Ready'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowSuggestions(!showSuggestions)}
              className={`p-2 rounded-lg transition-colors ${
                showSuggestions 
                  ? 'bg-purple-100 text-purple-600' 
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              <Lightbulb className="w-5 h-5" />
            </button>
            
            <button
              onClick={requestSuggestions}
              className="p-2 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
            >
              <Clock className="w-5 h-5" />
            </button>
            
            <button
              onClick={exportConversation}
              className="p-2 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
            >
              <Download className="w-5 h-5" />
            </button>
            
            <button
              onClick={clearConversation}
              className="p-2 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-4 border-b border-white/20">
        <div className="flex items-center space-x-2">
          <div className="flex-1 relative">
            <input
              type="text"
              placeholder="Search conversation history..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              className="w-full px-4 py-2 bg-white/50 border border-white/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
            {isSearching && (
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                <div className="animate-spin w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full"></div>
              </div>
            )}
          </div>
          <button
            onClick={handleSearch}
            disabled={isSearching}
            className="p-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors disabled:opacity-50"
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Proactive Suggestions */}
      <AnimatePresence>
        {showSuggestions && proactiveSuggestions.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="border-b border-white/20"
          >
            <SuggestionCards 
              suggestions={proactiveSuggestions}
              onSuggestionClick={handleSuggestionClick}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence>
          {conversationHistory.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <MessageBubble message={message} />
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Typing Indicator */}
        {typingUsers.length > 0 && (
          <TypingIndicator users={typingUsers} />
        )}

        {/* Processing Indicator */}
        {isProcessing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center space-x-2 text-gray-500"
          >
            <div className="typing-indicator">
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
            </div>
            <span>Alex is thinking...</span>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Voice Processing Window */}
      <AnimatePresence>
        {showVoiceWindow && (
          <VoiceProcessingWindow
            isRecording={isRecording}
            isListening={isListening}
            voiceActivity={voiceActivity}
            currentTranscription={currentTranscription}
            onClose={() => setShowVoiceWindow(false)}
            onStartRecording={startVoiceRecording}
            onStopRecording={stopVoiceRecording}
            onStartListening={startContinuousListening}
            onStopListening={stopContinuousListening}
          />
        )}
      </AnimatePresence>

      {/* Input Area */}
      <div className="glass p-4 border-t border-white/20">
        <div className="flex items-end space-x-3">
          {/* Voice Mode Toggle */}
          <button
            onClick={toggleVoiceMode}
            className={`p-3 rounded-full transition-all duration-300 ${
              isVoiceMode
                ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                : 'bg-white/50 text-gray-600 hover:bg-white/70'
            }`}
          >
            {isVoiceMode ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          {/* Text Input */}
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              onFocus={startTyping}
              onBlur={stopTyping}
              placeholder={isVoiceMode ? "Voice mode active - speak or type..." : "Type your message..."}
              className="w-full px-4 py-3 bg-white/50 border border-white/30 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              rows={1}
              style={{ minHeight: '48px', maxHeight: '120px' }}
            />
            
            {/* Voice Activity Indicator */}
            {isVoiceMode && voiceActivity && (
              <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
              </div>
            )}
          </div>

          {/* Send Button */}
          <button
            onClick={handleSendMessage}
            disabled={!inputMessage.trim() || isProcessing}
            className="p-3 bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-full hover:from-purple-600 hover:to-blue-600 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-6 h-6" />
          </button>
        </div>

        {/* Voice Mode Controls */}
        {isVoiceMode && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 flex items-center justify-center space-x-4"
          >
            <button
              onClick={startVoiceRecording}
              disabled={isRecording}
              className={`px-4 py-2 rounded-lg transition-all ${
                isRecording
                  ? 'bg-red-500 text-white'
                  : 'bg-green-500 text-white hover:bg-green-600'
              }`}
            >
              {isRecording ? 'Recording...' : 'Start Recording'}
            </button>
            
            <button
              onClick={startContinuousListening}
              disabled={isListening}
              className={`px-4 py-2 rounded-lg transition-all ${
                isListening
                  ? 'bg-blue-500 text-white'
                  : 'bg-blue-400 text-white hover:bg-blue-500'
              }`}
            >
              {isListening ? 'Listening...' : 'Continuous Listen'}
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default ChatInterface;
