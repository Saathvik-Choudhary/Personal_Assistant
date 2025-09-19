const express = require('express');
const router = express.Router();
const { aiService } = require('../services/aiService');
const { voiceService } = require('../services/voiceService');
const auth = require('../middleware/auth');
const multer = require('multer');
const logger = require('../utils/logger');

// Configure multer for audio uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('audio/') || file.mimetype === 'application/octet-stream') {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed'), false);
    }
  }
});

// Main AI chat endpoint
router.post('/chat', auth, async (req, res) => {
  try {
    const { message, context = {} } = req.body;
    const userId = req.user.id;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Process with AI service
    const aiResponse = await aiService.processUserInput(userId, message, {
      ...context,
      inputType: 'text',
      timestamp: new Date()
    });

    res.json({
      success: true,
      response: aiResponse.response.text,
      intent: aiResponse.intent,
      entities: aiResponse.entities,
      actions: aiResponse.actions,
      suggestions: aiResponse.response.suggestions,
      confidence: aiResponse.confidence,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('AI chat error:', error);
    res.status(500).json({ 
      error: 'Failed to process message',
      message: 'I apologize, but I encountered an error. Please try again.'
    });
  }
});

// Voice message processing
router.post('/voice', auth, upload.single('audio'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { context = {} } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    // Process speech-to-text
    const transcription = await voiceService.speechToText(
      req.file.buffer, 
      userId, 
      context
    );

    // Process with AI
    const aiResponse = await aiService.processUserInput(
      userId, 
      transcription.text, 
      {
        ...context,
        inputType: 'voice',
        audioMetadata: {
          duration: transcription.duration,
          language: transcription.language,
          confidence: transcription.confidence
        }
      }
    );

    // Generate voice response if requested
    let voiceResponse = null;
    if (context.generateVoiceResponse) {
      voiceResponse = await voiceService.textToSpeech(
        aiResponse.response.text,
        userId,
        { emotion: getEmotionFromIntent(aiResponse.intent.intent) }
      );
    }

    res.json({
      success: true,
      transcription: {
        text: transcription.text,
        confidence: transcription.confidence,
        language: transcription.language,
        duration: transcription.duration
      },
      aiResponse: {
        text: aiResponse.response.text,
        intent: aiResponse.intent,
        entities: aiResponse.entities,
        actions: aiResponse.actions,
        suggestions: aiResponse.response.suggestions,
        confidence: aiResponse.confidence
      },
      voiceResponse: voiceResponse ? {
        audioData: voiceResponse.audioBuffer.toString('base64'),
        duration: voiceResponse.duration,
        voice: voiceResponse.voice,
        emotion: voiceResponse.emotion
      } : null,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Voice processing error:', error);
    res.status(500).json({ 
      error: 'Failed to process voice message',
      message: 'I apologize, but I had trouble understanding your voice message. Please try again.'
    });
  }
});

// Wake word detection
router.post('/wake-word', auth, upload.single('audio'), async (req, res) => {
  try {
    const userId = req.user.id;

    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const wakeWordResult = await voiceService.detectWakeWord(req.file.buffer, userId);

    res.json({
      success: true,
      detected: wakeWordResult.detected,
      confidence: wakeWordResult.confidence,
      wakeWord: wakeWordResult.wakeWord,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Wake word detection error:', error);
    res.status(500).json({ error: 'Failed to detect wake word' });
  }
});

// Speaker diarization
router.post('/diarize', auth, upload.single('audio'), async (req, res) => {
  try {
    const userId = req.user.id;

    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const diarizationResult = await voiceService.diarizeSpeakers(req.file.buffer, userId);

    res.json({
      success: true,
      speakers: diarizationResult.speakers,
      segments: diarizationResult.segments,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Speaker diarization error:', error);
    res.status(500).json({ error: 'Failed to diarize speakers' });
  }
});

// Proactive suggestions
router.get('/suggestions', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const suggestions = await aiService.generateProactiveSuggestions(userId);

    res.json({
      success: true,
      suggestions,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Proactive suggestions error:', error);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// Conversation history
router.get('/conversation-history', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit) || 20;
    
    const history = aiService.getConversationHistory(userId, limit);

    res.json({
      success: true,
      history,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Conversation history error:', error);
    res.status(500).json({ error: 'Failed to retrieve conversation history' });
  }
});

// Intent analysis
router.post('/analyze-intent', auth, async (req, res) => {
  try {
    const { text } = req.body;
    const userId = req.user.id;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const conversationHistory = aiService.getConversationHistory(userId);
    const intent = await aiService.analyzeIntent(text, conversationHistory);

    res.json({
      success: true,
      intent,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Intent analysis error:', error);
    res.status(500).json({ error: 'Failed to analyze intent' });
  }
});

// Entity extraction
router.post('/extract-entities', auth, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const entities = await aiService.extractEntities(text);

    res.json({
      success: true,
      entities,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Entity extraction error:', error);
    res.status(500).json({ error: 'Failed to extract entities' });
  }
});

// AI personality configuration
router.put('/personality', auth, async (req, res) => {
  try {
    const { name, tone, style, proactive } = req.body;
    const userId = req.user.id;

    // Update AI personality for user
    const personality = {
      name: name || 'Alex',
      tone: tone || 'friendly and professional',
      style: style || 'concise but helpful',
      proactive: proactive !== undefined ? proactive : true
    };

    // This would typically save to database
    // For now, we'll just return success
    res.json({
      success: true,
      personality,
      message: 'AI personality updated successfully',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Personality update error:', error);
    res.status(500).json({ error: 'Failed to update AI personality' });
  }
});

// Get AI personality
router.get('/personality', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // This would typically fetch from database
    const personality = {
      name: 'Alex',
      tone: 'friendly and professional',
      style: 'concise but helpful',
      proactive: true
    };

    res.json({
      success: true,
      personality,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Personality fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch AI personality' });
  }
});

// New Groq-powered endpoints

// Code generation
router.post('/generate-code', auth, async (req, res) => {
  try {
    const { prompt, language = 'javascript', context = {} } = req.body;
    const userId = req.user.id;

    if (!prompt || prompt.trim().length === 0) {
      return res.status(400).json({ error: 'Code prompt is required' });
    }

    const result = await aiService.generateCode(userId, prompt, language, context);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Code generation error:', error);
    res.status(500).json({ 
      error: 'Failed to generate code',
      message: 'I apologize, but I encountered an error while generating code. Please try again.'
    });
  }
});

// Document summarization
router.post('/summarize', auth, async (req, res) => {
  try {
    const { content, maxLength = 200 } = req.body;
    const userId = req.user.id;

    if (!content || content.trim().length === 0) {
      return res.status(400).json({ error: 'Content is required' });
    }

    const result = await aiService.summarizeDocument(userId, content, maxLength);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Document summarization error:', error);
    res.status(500).json({ 
      error: 'Failed to summarize document',
      message: 'I apologize, but I encountered an error while summarizing. Please try again.'
    });
  }
});

// Text translation
router.post('/translate', auth, async (req, res) => {
  try {
    const { text, targetLanguage, sourceLanguage = 'auto' } = req.body;
    const userId = req.user.id;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Text is required' });
    }

    if (!targetLanguage) {
      return res.status(400).json({ error: 'Target language is required' });
    }

    const result = await aiService.translateText(userId, text, targetLanguage, sourceLanguage);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Translation error:', error);
    res.status(500).json({ 
      error: 'Failed to translate text',
      message: 'I apologize, but I encountered an error while translating. Please try again.'
    });
  }
});

// AI Provider status and configuration
router.get('/provider-status', auth, async (req, res) => {
  try {
    const status = await aiService.getProviderStatus();

    res.json({
      success: true,
      status,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Provider status error:', error);
    res.status(500).json({ error: 'Failed to get provider status' });
  }
});

// Update AI provider configuration
router.put('/provider-config', auth, async (req, res) => {
  try {
    const { primary, fallback, useGroqForFastTasks, useOpenAIForComplexTasks } = req.body;

    const config = {};
    if (primary) config.primary = primary;
    if (fallback) config.fallback = fallback;
    if (useGroqForFastTasks !== undefined) config.useGroqForFastTasks = useGroqForFastTasks;
    if (useOpenAIForComplexTasks !== undefined) config.useOpenAIForComplexTasks = useOpenAIForComplexTasks;

    aiService.updateProviderConfig(config);

    res.json({
      success: true,
      message: 'AI provider configuration updated successfully',
      configuration: aiService.providerConfig,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Provider config update error:', error);
    res.status(500).json({ error: 'Failed to update provider configuration' });
  }
});

// Fast chat with Groq (alternative endpoint)
router.post('/fast-chat', auth, async (req, res) => {
  try {
    const { message, context = {} } = req.body;
    const userId = req.user.id;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Force use of Groq for this endpoint
    const originalConfig = { ...aiService.providerConfig };
    aiService.updateProviderConfig({ primary: 'groq', useGroqForFastTasks: true });

    // Process with AI service
    const aiResponse = await aiService.processUserInput(userId, message, {
      ...context,
      inputType: 'text',
      timestamp: new Date(),
      fastMode: true
    });

    // Restore original configuration
    aiService.updateProviderConfig(originalConfig);

    res.json({
      success: true,
      response: aiResponse.response.text,
      intent: aiResponse.intent,
      entities: aiResponse.entities,
      actions: aiResponse.actions,
      suggestions: aiResponse.response.suggestions,
      confidence: aiResponse.confidence,
      provider: aiResponse.response.provider || 'groq',
      model: aiResponse.response.model,
      usage: aiResponse.response.usage,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Fast chat error:', error);
    res.status(500).json({ 
      error: 'Failed to process fast message',
      message: 'I apologize, but I encountered an error. Please try again.'
    });
  }
});

// Helper function
function getEmotionFromIntent(intent) {
  const emotionMap = {
    urgent: 'urgent',
    schedule: 'friendly',
    task: 'neutral',
    communication: 'friendly',
    reminder: 'calm',
    query: 'neutral',
    automation: 'neutral',
    delegation: 'professional',
    preference: 'neutral',
    casual: 'friendly'
  };
  
  return emotionMap[intent] || 'neutral';
}

module.exports = router;
