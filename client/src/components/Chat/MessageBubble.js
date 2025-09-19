import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  User, 
  Bot, 
  Mic, 
  Calendar, 
  CheckCircle, 
  Clock, 
  MapPin, 
  Phone, 
  Mail,
  Copy,
  ThumbsUp,
  ThumbsDown,
  MoreVertical,
  Play,
  Pause
} from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const MessageBubble = ({ message }) => {
  const [showActions, setShowActions] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const isUser = message.type === 'user';
  const isVoice = message.inputType === 'voice';
  const hasVoiceResponse = message.voiceResponse;

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    toast.success('Message copied to clipboard');
  };

  const handleFeedback = (positive) => {
    // This would send feedback to the backend
    toast.success(positive ? 'Thanks for the feedback!' : 'Feedback recorded');
  };

  const handlePlayVoice = () => {
    if (hasVoiceResponse) {
      const audio = new Audio(`data:audio/mp3;base64,${message.voiceResponse.audioData}`);
      audio.play();
      setIsPlaying(true);
      audio.onended = () => setIsPlaying(false);
    }
  };

  const renderEntities = () => {
    if (!message.entities) return null;

    const entityIcons = {
      dates: Calendar,
      times: Clock,
      locations: MapPin,
      people: User,
      contacts: Phone,
      emails: Mail
    };

    return (
      <div className="mt-2 flex flex-wrap gap-1">
        {Object.entries(message.entities).map(([type, values]) => {
          if (!values || values.length === 0) return null;
          const IconComponent = entityIcons[type];
          
          return values.map((value, index) => (
            <span
              key={`${type}-${index}`}
              className="inline-flex items-center space-x-1 px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full"
            >
              {IconComponent && <IconComponent className="w-3 h-3" />}
              <span>{value}</span>
            </span>
          ));
        })}
      </div>
    );
  };

  const renderSuggestions = () => {
    if (!message.suggestions || message.suggestions.length === 0) return null;

    return (
      <div className="mt-3 space-y-2">
        <p className="text-xs text-gray-500">Quick actions:</p>
        <div className="flex flex-wrap gap-2">
          {message.suggestions.map((suggestion, index) => (
            <button
              key={index}
              className="px-3 py-1 bg-purple-100 text-purple-700 text-xs rounded-full hover:bg-purple-200 transition-colors"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderActions = () => {
    if (!message.actions || message.actions.length === 0) return null;

    return (
      <div className="mt-3 space-y-2">
        <p className="text-xs text-gray-500">Actions taken:</p>
        <div className="space-y-1">
          {message.actions.map((action, index) => (
            <div
              key={index}
              className="flex items-center space-x-2 px-3 py-2 bg-green-50 border border-green-200 rounded-lg"
            >
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span className="text-sm text-green-700">
                {action.type === 'schedule' && 'Event scheduled'}
                {action.type === 'task' && 'Task created'}
                {action.type === 'reminder' && 'Reminder set'}
                {action.type === 'communication' && 'Message sent'}
                {!['schedule', 'task', 'reminder', 'communication'].includes(action.type) && 
                  `${action.type} completed`}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderIntent = () => {
    if (!message.intent) return null;

    const intentColors = {
      schedule: 'bg-blue-100 text-blue-700',
      task: 'bg-green-100 text-green-700',
      query: 'bg-yellow-100 text-yellow-700',
      communication: 'bg-purple-100 text-purple-700',
      reminder: 'bg-orange-100 text-orange-700',
      automation: 'bg-indigo-100 text-indigo-700',
      delegation: 'bg-pink-100 text-pink-700',
      preference: 'bg-gray-100 text-gray-700',
      casual: 'bg-teal-100 text-teal-700',
      urgent: 'bg-red-100 text-red-700'
    };

    return (
      <div className="mt-2">
        <span className={`inline-block px-2 py-1 text-xs rounded-full ${intentColors[message.intent.intent] || 'bg-gray-100 text-gray-700'}`}>
          {message.intent.intent} ({Math.round((message.intent.confidence || 0) * 100)}%)
        </span>
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}
    >
      <div className={`flex items-start space-x-3 max-w-xs lg:max-w-md ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}>
        {/* Avatar */}
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
          isUser 
            ? 'bg-gradient-to-r from-purple-500 to-blue-500' 
            : 'bg-gradient-to-r from-blue-500 to-purple-500'
        }`}>
          {isUser ? (
            <User className="w-4 h-4 text-white" />
          ) : (
            <Bot className="w-4 h-4 text-white" />
          )}
        </div>

        {/* Message Content */}
        <div className={`relative group ${isUser ? 'text-right' : 'text-left'}`}>
          {/* Message Bubble */}
          <div
            className={`message-bubble ${isUser ? 'user' : 'assistant'} p-4 shadow-sm`}
            onMouseEnter={() => setShowActions(true)}
            onMouseLeave={() => setShowActions(false)}
          >
            {/* Voice Input Indicator */}
            {isVoice && (
              <div className="flex items-center space-x-1 mb-2 text-xs opacity-70">
                <Mic className="w-3 h-3" />
                <span>Voice input</span>
              </div>
            )}

            {/* Message Text */}
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {message.content}
            </p>

            {/* Voice Response */}
            {hasVoiceResponse && (
              <div className="mt-3 pt-3 border-t border-white/20">
                <button
                  onClick={handlePlayVoice}
                  className="flex items-center space-x-2 text-xs hover:opacity-80 transition-opacity"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  <span>Play response</span>
                </button>
              </div>
            )}

            {/* Entities */}
            {renderEntities()}

            {/* Intent */}
            {renderIntent()}

            {/* Suggestions */}
            {renderSuggestions()}

            {/* Actions */}
            {renderActions()}

            {/* Timestamp */}
            <div className={`text-xs opacity-60 mt-2 ${isUser ? 'text-right' : 'text-left'}`}>
              {format(new Date(message.timestamp), 'HH:mm')}
            </div>
          </div>

          {/* Message Actions */}
          <AnimatePresence>
            {showActions && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={`absolute top-0 ${isUser ? 'left-0' : 'right-0'} transform -translate-y-full mb-2`}
              >
                <div className="flex items-center space-x-1 bg-white rounded-lg shadow-lg border border-gray-200 p-1">
                  <button
                    onClick={handleCopy}
                    className="p-2 hover:bg-gray-100 rounded transition-colors"
                    title="Copy message"
                  >
                    <Copy className="w-4 h-4 text-gray-600" />
                  </button>
                  
                  {!isUser && (
                    <>
                      <button
                        onClick={() => handleFeedback(true)}
                        className="p-2 hover:bg-green-100 rounded transition-colors"
                        title="Good response"
                      >
                        <ThumbsUp className="w-4 h-4 text-green-600" />
                      </button>
                      <button
                        onClick={() => handleFeedback(false)}
                        className="p-2 hover:bg-red-100 rounded transition-colors"
                        title="Poor response"
                      >
                        <ThumbsDown className="w-4 h-4 text-red-600" />
                      </button>
                    </>
                  )}
                  
                  <button
                    className="p-2 hover:bg-gray-100 rounded transition-colors"
                    title="More options"
                  >
                    <MoreVertical className="w-4 h-4 text-gray-600" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
};

export default MessageBubble;
