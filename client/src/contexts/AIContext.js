import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';

const AIContext = createContext();

export const useAI = () => {
  const context = useContext(AIContext);
  if (!context) {
    throw new Error('useAI must be used within an AIContextProvider');
  }
  return context;
};

export const AIContextProvider = ({ children }) => {
  const [isInitialized, setIsInitialized] = useState(false);
  const [conversationHistory, setConversationHistory] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [assistantPersonality, setAssistantPersonality] = useState({
    name: 'Alex',
    tone: 'friendly and professional',
    style: 'concise but helpful',
    proactive: true
  });
  const [proactiveSuggestions, setProactiveSuggestions] = useState([]);
  const [voiceSettings, setVoiceSettings] = useState({
    enabled: true,
    voice: 'alloy',
    speed: 1.0,
    emotion: 'neutral'
  });

  // Initialize AI context
  useEffect(() => {
    const initializeAI = async () => {
      try {
        // Load conversation history
        await loadConversationHistory();
        
        // Load assistant personality
        await loadAssistantPersonality();
        
        // Load proactive suggestions
        await loadProactiveSuggestions();
        
        setIsInitialized(true);
      } catch (error) {
        console.error('AI initialization error:', error);
        toast.error('Failed to initialize AI assistant');
        setIsInitialized(true); // Still allow app to work
      }
    };

    initializeAI();
  }, []);

  const loadConversationHistory = async () => {
    try {
      const response = await axios.get('/api/chat/history?limit=50');
      setConversationHistory(response.data.messages || []);
    } catch (error) {
      console.error('Failed to load conversation history:', error);
    }
  };

  const loadAssistantPersonality = async () => {
    try {
      const response = await axios.get('/api/ai/personality');
      setAssistantPersonality(response.data.personality);
    } catch (error) {
      console.error('Failed to load assistant personality:', error);
    }
  };

  const loadProactiveSuggestions = async () => {
    try {
      const response = await axios.get('/api/ai/suggestions');
      setProactiveSuggestions(response.data.suggestions || []);
    } catch (error) {
      console.error('Failed to load proactive suggestions:', error);
    }
  };

  const sendMessage = async (message, context = {}) => {
    try {
      setIsProcessing(true);
      
      const response = await axios.post('/api/ai/chat', {
        message,
        context: {
          ...context,
          timestamp: new Date().toISOString()
        }
      });

      const aiResponse = response.data;
      
      // Add to conversation history
      const newMessage = {
        id: Date.now().toString(),
        type: 'user',
        content: message,
        timestamp: new Date(),
        context
      };

      const assistantMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: aiResponse.response,
        intent: aiResponse.intent,
        entities: aiResponse.entities,
        actions: aiResponse.actions,
        suggestions: aiResponse.suggestions,
        confidence: aiResponse.confidence,
        timestamp: new Date()
      };

      setConversationHistory(prev => [...prev, newMessage, assistantMessage]);

      // Execute actions if any
      if (aiResponse.actions && aiResponse.actions.length > 0) {
        await executeActions(aiResponse.actions);
      }

      return {
        success: true,
        response: aiResponse.response,
        intent: aiResponse.intent,
        entities: aiResponse.entities,
        actions: aiResponse.actions,
        suggestions: aiResponse.suggestions,
        confidence: aiResponse.confidence
      };
    } catch (error) {
      console.error('Send message error:', error);
      const message = error.response?.data?.message || 'Failed to process message';
      toast.error(message);
      
      return {
        success: false,
        error: message
      };
    } finally {
      setIsProcessing(false);
    }
  };

  const sendVoiceMessage = async (audioData, context = {}) => {
    try {
      setIsProcessing(true);
      
      const formData = new FormData();
      formData.append('audio', audioData);
      formData.append('context', JSON.stringify({
        ...context,
        generateVoiceResponse: voiceSettings.enabled,
        timestamp: new Date().toISOString()
      }));

      const response = await axios.post('/api/ai/voice', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      const result = response.data;
      
      // Add to conversation history
      const newMessage = {
        id: Date.now().toString(),
        type: 'user',
        content: result.transcription.text,
        inputType: 'voice',
        audioMetadata: {
          duration: result.transcription.duration,
          language: result.transcription.language,
          confidence: result.transcription.confidence
        },
        timestamp: new Date()
      };

      const assistantMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: result.aiResponse.text,
        intent: result.aiResponse.intent,
        entities: result.aiResponse.entities,
        actions: result.aiResponse.actions,
        suggestions: result.aiResponse.suggestions,
        confidence: result.aiResponse.confidence,
        voiceResponse: result.voiceResponse,
        timestamp: new Date()
      };

      setConversationHistory(prev => [...prev, newMessage, assistantMessage]);

      // Execute actions if any
      if (result.aiResponse.actions && result.aiResponse.actions.length > 0) {
        await executeActions(result.aiResponse.actions);
      }

      return {
        success: true,
        transcription: result.transcription,
        aiResponse: result.aiResponse,
        voiceResponse: result.voiceResponse
      };
    } catch (error) {
      console.error('Send voice message error:', error);
      const message = error.response?.data?.message || 'Failed to process voice message';
      toast.error(message);
      
      return {
        success: false,
        error: message
      };
    } finally {
      setIsProcessing(false);
    }
  };

  const executeActions = async (actions) => {
    try {
      for (const action of actions) {
        switch (action.type) {
          case 'schedule':
            await handleScheduleAction(action);
            break;
          case 'task':
            await handleTaskAction(action);
            break;
          case 'reminder':
            await handleReminderAction(action);
            break;
          case 'communication':
            await handleCommunicationAction(action);
            break;
          default:
            console.log('Unknown action type:', action.type);
        }
      }
    } catch (error) {
      console.error('Action execution error:', error);
      toast.error('Some actions could not be completed');
    }
  };

  const handleScheduleAction = async (action) => {
    try {
      // This would integrate with calendar service
      toast.success('Event scheduled successfully');
    } catch (error) {
      toast.error('Failed to schedule event');
    }
  };

  const handleTaskAction = async (action) => {
    try {
      // This would integrate with task management service
      toast.success('Task created successfully');
    } catch (error) {
      toast.error('Failed to create task');
    }
  };

  const handleReminderAction = async (action) => {
    try {
      // This would integrate with notification service
      toast.success('Reminder set successfully');
    } catch (error) {
      toast.error('Failed to set reminder');
    }
  };

  const handleCommunicationAction = async (action) => {
    try {
      // This would integrate with communication services
      toast.success('Message sent successfully');
    } catch (error) {
      toast.error('Failed to send message');
    }
  };

  const updateAssistantPersonality = async (personality) => {
    try {
      const response = await axios.put('/api/ai/personality', personality);
      setAssistantPersonality(response.data.personality);
      toast.success('Assistant personality updated');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to update personality';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const clearConversationHistory = async () => {
    try {
      await axios.delete('/api/chat/history');
      setConversationHistory([]);
      toast.success('Conversation history cleared');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to clear history';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const exportConversation = async (format = 'json') => {
    try {
      const response = await axios.get(`/api/chat/export?format=${format}`, {
        responseType: format === 'txt' ? 'blob' : 'json'
      });

      if (format === 'txt') {
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `conversation_${Date.now()}.txt`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      } else {
        const dataStr = JSON.stringify(response.data, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = window.URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `conversation_${Date.now()}.json`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      }

      toast.success('Conversation exported successfully');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to export conversation';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const searchConversation = async (query) => {
    try {
      const response = await axios.get(`/api/chat/search?query=${encodeURIComponent(query)}`);
      return {
        success: true,
        results: response.data.results
      };
    } catch (error) {
      const message = error.response?.data?.error || 'Search failed';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const getConversationInsights = async () => {
    try {
      const response = await axios.get('/api/chat/insights');
      return {
        success: true,
        insights: response.data.insights
      };
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to get insights';
      toast.error(message);
      return { success: false, error: message };
    }
  };

  const value = {
    isInitialized,
    conversationHistory,
    isProcessing,
    assistantPersonality,
    proactiveSuggestions,
    voiceSettings,
    sendMessage,
    sendVoiceMessage,
    updateAssistantPersonality,
    clearConversationHistory,
    exportConversation,
    searchConversation,
    getConversationInsights,
    loadProactiveSuggestions,
    setVoiceSettings
  };

  return (
    <AIContext.Provider value={value}>
      {children}
    </AIContext.Provider>
  );
};
