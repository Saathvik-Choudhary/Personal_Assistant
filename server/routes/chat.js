const express = require('express');
const router = express.Router();
const { aiService } = require('../services/aiService');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');

// Get chat history
router.get('/history', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    // This would typically fetch from database
    // For now, return conversation history from AI service
    const history = aiService.getConversationHistory(userId, limit + offset);
    const paginatedHistory = history.slice(offset, offset + limit);

    res.json({
      success: true,
      messages: paginatedHistory,
      total: history.length,
      hasMore: history.length > offset + limit,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Chat history error:', error);
    res.status(500).json({ error: 'Failed to retrieve chat history' });
  }
});

// Send message
router.post('/message', auth, async (req, res) => {
  try {
    const { message, context = {} } = req.body;
    const userId = req.user.id;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Process with AI service
    const aiResponse = await aiService.processUserInput(userId, message, {
      ...context,
      inputType: 'chat',
      timestamp: new Date()
    });

    // Store message in database (placeholder)
    const chatMessage = {
      id: Date.now().toString(),
      userId,
      message,
      response: aiResponse.response.text,
      intent: aiResponse.intent,
      entities: aiResponse.entities,
      timestamp: new Date(),
      confidence: aiResponse.confidence
    };

    res.json({
      success: true,
      message: chatMessage,
      actions: aiResponse.actions,
      suggestions: aiResponse.response.suggestions,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Chat message error:', error);
    res.status(500).json({ 
      error: 'Failed to process message',
      message: 'I apologize, but I encountered an error. Please try again.'
    });
  }
});

// Get conversation context
router.get('/context', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const conversationHistory = aiService.getConversationHistory(userId, 10);
    const userProfile = await aiService.getUserProfile(userId);

    res.json({
      success: true,
      context: {
        recentMessages: conversationHistory,
        userProfile,
        activeTasks: [], // Would fetch from task service
        upcomingEvents: [], // Would fetch from calendar service
        preferences: userProfile.preferences || {}
      },
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Chat context error:', error);
    res.status(500).json({ error: 'Failed to retrieve chat context' });
  }
});

// Clear conversation history
router.delete('/history', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Clear conversation history
    aiService.conversationMemory.delete(userId);

    res.json({
      success: true,
      message: 'Conversation history cleared',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Clear history error:', error);
    res.status(500).json({ error: 'Failed to clear conversation history' });
  }
});

// Export conversation
router.get('/export', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const format = req.query.format || 'json';
    const conversationHistory = aiService.getConversationHistory(userId);

    if (format === 'json') {
      res.json({
        success: true,
        data: {
          userId,
          exportedAt: new Date(),
          messageCount: conversationHistory.length,
          messages: conversationHistory
        }
      });
    } else if (format === 'txt') {
      const textExport = conversationHistory.map(msg => 
        `[${msg.timestamp}] User: ${msg.input}\n[${msg.timestamp}] Assistant: ${msg.response}\n`
      ).join('\n');

      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Content-Disposition', `attachment; filename="conversation_${userId}_${Date.now()}.txt"`);
      res.send(textExport);
    } else {
      res.status(400).json({ error: 'Unsupported export format' });
    }

  } catch (error) {
    logger.error('Export conversation error:', error);
    res.status(500).json({ error: 'Failed to export conversation' });
  }
});

// Search conversation history
router.get('/search', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { query, limit = 20 } = req.query;

    if (!query || query.trim().length === 0) {
      return res.status(400).json({ error: 'Search query is required' });
    }

    const conversationHistory = aiService.getConversationHistory(userId);
    
    // Simple text search (in production, use Elasticsearch or similar)
    const searchResults = conversationHistory.filter(msg => 
      msg.input.toLowerCase().includes(query.toLowerCase()) ||
      msg.response.toLowerCase().includes(query.toLowerCase())
    ).slice(0, limit);

    res.json({
      success: true,
      query,
      results: searchResults,
      total: searchResults.length,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Search conversation error:', error);
    res.status(500).json({ error: 'Failed to search conversation history' });
  }
});

// Get conversation insights
router.get('/insights', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const conversationHistory = aiService.getConversationHistory(userId);

    // Analyze conversation patterns
    const insights = {
      totalMessages: conversationHistory.length,
      mostCommonIntents: getMostCommonIntents(conversationHistory),
      averageConfidence: getAverageConfidence(conversationHistory),
      conversationDuration: getConversationDuration(conversationHistory),
      topTopics: getTopTopics(conversationHistory),
      userEngagement: getUserEngagement(conversationHistory)
    };

    res.json({
      success: true,
      insights,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Conversation insights error:', error);
    res.status(500).json({ error: 'Failed to generate conversation insights' });
  }
});

// Helper functions
function getMostCommonIntents(history) {
  const intentCounts = {};
  history.forEach(msg => {
    intentCounts[msg.intent] = (intentCounts[msg.intent] || 0) + 1;
  });
  
  return Object.entries(intentCounts)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 5)
    .map(([intent, count]) => ({ intent, count }));
}

function getAverageConfidence(history) {
  if (history.length === 0) return 0;
  const totalConfidence = history.reduce((sum, msg) => sum + (msg.confidence || 0), 0);
  return Math.round((totalConfidence / history.length) * 100) / 100;
}

function getConversationDuration(history) {
  if (history.length < 2) return 0;
  const firstMessage = history[0].timestamp;
  const lastMessage = history[history.length - 1].timestamp;
  return new Date(lastMessage) - new Date(firstMessage);
}

function getTopTopics(history) {
  // Simple keyword extraction (in production, use NLP)
  const keywords = {};
  history.forEach(msg => {
    const words = (msg.input + ' ' + msg.response).toLowerCase().split(/\s+/);
    words.forEach(word => {
      if (word.length > 3) {
        keywords[word] = (keywords[word] || 0) + 1;
      }
    });
  });
  
  return Object.entries(keywords)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 10)
    .map(([word, count]) => ({ word, count }));
}

function getUserEngagement(history) {
  const now = new Date();
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  
  const recentMessages = history.filter(msg => new Date(msg.timestamp) > lastWeek);
  const monthlyMessages = history.filter(msg => new Date(msg.timestamp) > lastMonth);
  
  return {
    messagesThisWeek: recentMessages.length,
    messagesThisMonth: monthlyMessages.length,
    averageMessagesPerDay: Math.round((monthlyMessages.length / 30) * 100) / 100,
    lastActivity: history.length > 0 ? history[history.length - 1].timestamp : null
  };
}

module.exports = router;
