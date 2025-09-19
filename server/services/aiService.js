const OpenAI = require('openai');
const { visionService } = require('./visionService');
const { documentService } = require('./documentService');
const { memoryService } = require('./memoryService');
const { workflowService } = require('./workflowService');
const { proactiveService } = require('./proactiveService');
const { googleService } = require('./googleService');
const { groqService } = require('./groqService');
const logger = require('../utils/logger');

class AIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.conversationMemory = new Map();
    this.userPreferences = new Map();
    this.assistantPersonality = {
      name: "Alex",
      tone: "friendly and professional",
      style: "concise but helpful",
      proactive: true
    };
    
    // AI Provider configuration
    this.providerConfig = {
      primary: process.env.AI_PRIMARY_PROVIDER || 'groq', // 'openai' or 'groq'
      fallback: process.env.AI_FALLBACK_PROVIDER || 'openai',
      useGroqForFastTasks: process.env.USE_GROQ_FOR_FAST_TASKS === 'true' || true,
      useOpenAIForComplexTasks: process.env.USE_OPENAI_FOR_COMPLEX_TASKS === 'true' || true
    };
  }

  async initializeAI() {
    try {
      // Test OpenAI connection
      await this.openai.models.list();
      logger.info('OpenAI service initialized successfully');
      
      // Test Groq connection
      await groqService.initialize();
      logger.info('Groq service initialized successfully');
      
      logger.info('AI Service initialized successfully with both providers');
      return true;
    } catch (error) {
      logger.error('Failed to initialize AI service:', error);
      throw error;
    }
  }

  // Core AI Agent - The brain of the personal assistant
  async processUserInput(userId, input, context = {}) {
    try {
      const conversationHistory = this.getConversationHistory(userId);
      const userProfile = await memoryService.getUserProfile(userId);
      
      // Determine intent and extract entities
      const intent = await this.analyzeIntent(input, conversationHistory);
      const entities = await this.extractEntities(input);
      
      // Generate contextual response
      const response = await this.generateResponse({
        input,
        intent,
        entities,
        context,
        conversationHistory,
        userProfile,
        personality: this.assistantPersonality
      });

      // Store conversation for memory
      this.storeConversation(userId, input, response, intent);
      
      // Learn from user behavior
      await memoryService.learnFromPattern(userId, {
        action: intent.intent,
        context: { input, entities },
        outcome: 'success',
        timestamp: new Date()
      });
      
      // Execute actions based on intent
      const actions = await this.executeActions(userId, intent, entities, context);
      
      // Generate proactive suggestions
      const suggestions = await proactiveService.generateProactiveSuggestions(userId, context);
      
      return {
        response,
        intent,
        entities,
        actions,
        suggestions,
        confidence: response.confidence || 0.8
      };
    } catch (error) {
      logger.error('Error processing user input:', error);
      return {
        response: "I apologize, but I'm having trouble processing that right now. Could you please try again?",
        intent: 'error',
        entities: {},
        actions: [],
        suggestions: [],
        confidence: 0
      };
    }
  }

  async analyzeIntent(input, conversationHistory) {
    // Use Groq for fast intent analysis
    if (this.providerConfig.useGroqForFastTasks) {
      try {
        return await groqService.analyzeIntent(input, conversationHistory);
      } catch (error) {
        logger.warn('Groq intent analysis failed, falling back to OpenAI:', error);
      }
    }

    // Fallback to OpenAI
    const prompt = `
    Analyze the user's intent from this input: "${input}"
    
    Previous conversation context: ${JSON.stringify(conversationHistory.slice(-3))}
    
    Classify the intent into one of these categories:
    - schedule: Scheduling meetings, appointments, or events
    - task: Creating, updating, or managing tasks
    - query: Asking questions or requesting information
    - communication: Sending emails, messages, or calls
    - automation: Setting up rules or automation
    - reminder: Setting reminders or notifications
    - delegation: Assigning tasks to others
    - preference: Updating user preferences or settings
    - casual: General conversation or greetings
    - urgent: Time-sensitive or high-priority requests
    
    Respond with JSON: {"intent": "category", "confidence": 0.0-1.0, "reasoning": "explanation"}
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 200
      });

      return JSON.parse(completion.choices[0].message.content);
    } catch (error) {
      logger.error('Error analyzing intent:', error);
      return { intent: 'query', confidence: 0.5, reasoning: 'Fallback due to error' };
    }
  }

  async extractEntities(input) {
    // Use Groq for fast entity extraction
    if (this.providerConfig.useGroqForFastTasks) {
      try {
        return await groqService.extractEntities(input);
      } catch (error) {
        logger.warn('Groq entity extraction failed, falling back to OpenAI:', error);
      }
    }

    // Fallback to OpenAI
    const prompt = `
    Extract structured entities from this text: "${input}"
    
    Look for:
    - dates and times (when, duration)
    - people (names, roles)
    - locations (where)
    - tasks or actions (what needs to be done)
    - priorities (urgent, important, etc.)
    - contact information (emails, phone numbers)
    
    Respond with JSON: {
      "dates": [],
      "times": [],
      "people": [],
      "locations": [],
      "tasks": [],
      "priorities": [],
      "contacts": []
    }
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 300
      });

      return JSON.parse(completion.choices[0].message.content);
    } catch (error) {
      logger.error('Error extracting entities:', error);
      return { dates: [], times: [], people: [], locations: [], tasks: [], priorities: [], contacts: [] };
    }
  }

  async generateResponse({ input, intent, entities, context, conversationHistory, userProfile, personality }) {
    // Use Groq for fast response generation
    if (this.providerConfig.primary === 'groq' || this.providerConfig.useGroqForFastTasks) {
      try {
        const groqResponse = await groqService.generateResponse({
          input, intent, entities, context, conversationHistory, userProfile, personality
        });
        
        return {
          text: groqResponse.text,
          confidence: groqResponse.confidence,
          suggestions: await this.generateSuggestions(intent, entities),
          provider: 'groq',
          model: groqResponse.model,
          usage: groqResponse.usage
        };
      } catch (error) {
        logger.warn('Groq response generation failed, falling back to OpenAI:', error);
      }
    }

    // Fallback to OpenAI
    const systemPrompt = `
    You are ${personality.name}, an AI personal assistant. Your personality is ${personality.tone} and ${personality.style}.
    
    User Profile: ${JSON.stringify(userProfile)}
    Current Context: ${JSON.stringify(context)}
    Recent Conversation: ${JSON.stringify(conversationHistory.slice(-2))}
    
    Intent: ${intent.intent} (confidence: ${intent.confidence})
    Extracted Entities: ${JSON.stringify(entities)}
    
    Guidelines:
    - Be proactive and helpful
    - Ask clarifying questions when needed
    - Suggest next steps or related actions
    - Maintain context across conversations
    - Be concise but thorough
    - Show empathy and understanding
    
    Respond naturally as a personal assistant would.
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input }
        ],
        temperature: 0.7,
        max_tokens: 500
      });

      return {
        text: completion.choices[0].message.content,
        confidence: intent.confidence,
        suggestions: await this.generateSuggestions(intent, entities),
        provider: 'openai',
        model: 'gpt-4'
      };
    } catch (error) {
      logger.error('Error generating response:', error);
      return {
        text: "I'm here to help! Could you tell me more about what you'd like me to do?",
        confidence: 0.5,
        suggestions: [],
        provider: 'fallback'
      };
    }
  }

  async generateSuggestions(intent, entities) {
    const suggestionMap = {
      schedule: ["Add to calendar", "Set reminder", "Check availability"],
      task: ["Set priority", "Add deadline", "Assign to team"],
      query: ["Search calendar", "Check tasks", "Review notes"],
      communication: ["Send email", "Make call", "Schedule meeting"],
      automation: ["Create rule", "Set up workflow", "Configure alerts"]
    };

    return suggestionMap[intent.intent] || ["How can I help?", "What's next?", "Anything else?"];
  }

  async executeActions(userId, intent, entities, context) {
    const actions = [];
    
    try {
      switch (intent.intent) {
        case 'schedule':
          actions.push(await this.scheduleEvent(userId, entities, context));
          break;
        case 'task':
          actions.push(await this.createTask(userId, entities, context));
          break;
        case 'communication':
          actions.push(await this.initiateCommunication(userId, entities, context));
          break;
        case 'reminder':
          actions.push(await this.setReminder(userId, entities, context));
          break;
        default:
          // For other intents, just log for learning
          this.logUserBehavior(userId, intent, entities);
      }
    } catch (error) {
      logger.error('Error executing actions:', error);
    }

    return actions.filter(action => action !== null);
  }

  // Memory and Learning System
  getConversationHistory(userId, limit = 10) {
    return this.conversationMemory.get(userId) || [];
  }

  storeConversation(userId, input, response, intent) {
    if (!this.conversationMemory.has(userId)) {
      this.conversationMemory.set(userId, []);
    }
    
    const history = this.conversationMemory.get(userId);
    history.push({
      timestamp: new Date(),
      input,
      response: response.text,
      intent: intent.intent,
      confidence: intent.confidence
    });
    
    // Keep only recent conversations
    if (history.length > 50) {
      history.splice(0, history.length - 50);
    }
  }

  async getUserProfile(userId) {
    // This would typically fetch from database
    return this.userPreferences.get(userId) || {
      name: "User",
      preferences: {},
      habits: {},
      timezone: "UTC"
    };
  }

  // Proactive Assistant Features
  async generateProactiveSuggestions(userId) {
    const userProfile = await this.getUserProfile(userId);
    const conversationHistory = this.getConversationHistory(userId);
    
    // Analyze patterns and suggest actions
    const suggestions = await this.analyzeUserPatterns(userId, conversationHistory);
    return suggestions;
  }

  async analyzeUserPatterns(userId, history) {
    // Use Groq for fast pattern analysis
    if (this.providerConfig.useGroqForFastTasks) {
      try {
        return await groqService.generateProactiveSuggestions(userId, history);
      } catch (error) {
        logger.warn('Groq pattern analysis failed, falling back to OpenAI:', error);
      }
    }

    // Fallback to OpenAI
    const prompt = `
    Analyze this user's conversation history and suggest proactive actions:
    ${JSON.stringify(history.slice(-10))}
    
    Suggest 2-3 proactive actions the assistant could take to help the user.
    Consider: scheduling, reminders, task management, communication, etc.
    
    Respond with JSON array of suggestions with action, reason, and priority.
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.5,
        max_tokens: 300
      });

      return JSON.parse(completion.choices[0].message.content);
    } catch (error) {
      logger.error('Error analyzing user patterns:', error);
      return [];
    }
  }

  // Enhanced action methods with real integrations
  async scheduleEvent(userId, entities, context) {
    try {
      const eventData = {
        summary: entities.tasks?.[0] || 'Scheduled Event',
        description: context.description || '',
        start: entities.dates?.[0] || new Date().toISOString(),
        end: entities.times?.[0] || new Date(Date.now() + 3600000).toISOString(),
        attendees: entities.people || [],
        location: entities.locations?.[0] || ''
      };

      const result = await googleService.createEvent(userId, eventData);
      
      // Store in memory
      await memoryService.storeMemory(userId, 'fact', 
        `Scheduled event: ${eventData.summary} for ${eventData.start}`, 
        { type: 'calendar_event', eventId: result.id }
      );

      return { 
        type: 'schedule', 
        status: 'completed', 
        data: result,
        message: `Event "${eventData.summary}" scheduled successfully`
      };
    } catch (error) {
      logger.error('Error scheduling event:', error);
      return { type: 'schedule', status: 'failed', error: error.message };
    }
  }

  async createTask(userId, entities, context) {
    try {
      const taskData = {
        title: entities.tasks?.[0] || 'New Task',
        description: context.description || '',
        priority: entities.priorities?.[0] || 'medium',
        dueDate: entities.dates?.[0] || null,
        assignee: entities.people?.[0] || null
      };

      // This would integrate with a task management system
      const taskId = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Store in memory
      await memoryService.storeMemory(userId, 'task', 
        `Created task: ${taskData.title}`, 
        { type: 'task', taskId, priority: taskData.priority }
      );

      return { 
        type: 'task', 
        status: 'completed', 
        data: { taskId, ...taskData },
        message: `Task "${taskData.title}" created successfully`
      };
    } catch (error) {
      logger.error('Error creating task:', error);
      return { type: 'task', status: 'failed', error: error.message };
    }
  }

  async initiateCommunication(userId, entities, context) {
    try {
      const emailData = {
        to: entities.contacts?.[0] || entities.people?.[0] || '',
        subject: context.subject || 'Message from Alex AI Assistant',
        body: context.message || entities.tasks?.[0] || '',
        htmlBody: context.htmlBody || ''
      };

      const result = await googleService.sendEmail(userId, emailData);
      
      // Store in memory
      await memoryService.storeMemory(userId, 'communication', 
        `Sent email to ${emailData.to}: ${emailData.subject}`, 
        { type: 'email', messageId: result.id }
      );

      return { 
        type: 'communication', 
        status: 'completed', 
        data: result,
        message: `Email sent to ${emailData.to} successfully`
      };
    } catch (error) {
      logger.error('Error sending communication:', error);
      return { type: 'communication', status: 'failed', error: error.message };
    }
  }

  async setReminder(userId, entities, context) {
    try {
      const reminderData = {
        message: entities.tasks?.[0] || context.message || 'Reminder',
        scheduledTime: entities.dates?.[0] || entities.times?.[0] || new Date(Date.now() + 3600000).toISOString(),
        priority: entities.priorities?.[0] || 'medium'
      };

      // This would integrate with a notification system
      const reminderId = `reminder_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Store in memory
      await memoryService.storeMemory(userId, 'reminder', 
        `Set reminder: ${reminderData.message} for ${reminderData.scheduledTime}`, 
        { type: 'reminder', reminderId, scheduledTime: reminderData.scheduledTime }
      );

      return { 
        type: 'reminder', 
        status: 'completed', 
        data: { reminderId, ...reminderData },
        message: `Reminder set for ${reminderData.scheduledTime}`
      };
    } catch (error) {
      logger.error('Error setting reminder:', error);
      return { type: 'reminder', status: 'failed', error: error.message };
    }
  }

  // New advanced action methods
  async processDocument(userId, documentData, context) {
    try {
      const result = await documentService.processDocument(
        documentData.buffer,
        documentData.filename,
        userId,
        {
          generateSummary: true,
          generateQuiz: context.generateQuiz || false,
          extractKeyPoints: true,
          analyzeSentiment: context.analyzeSentiment || false
        }
      );

      // Store in memory
      await memoryService.storeMemory(userId, 'document', 
        `Processed document: ${documentData.filename}`, 
        { type: 'document', documentId: result.documentId, analysis: result.analysisResults }
      );

      return {
        type: 'document_processing',
        status: 'completed',
        data: result,
        message: `Document "${documentData.filename}" processed successfully`
      };
    } catch (error) {
      logger.error('Error processing document:', error);
      return { type: 'document_processing', status: 'failed', error: error.message };
    }
  }

  async analyzeImage(userId, imageData, context) {
    try {
      const result = await visionService.analyzeImage(
        imageData.buffer,
        userId,
        {
          analysisType: context.analysisType || 'general',
          includeOCR: context.includeOCR !== false,
          includeObjects: context.includeObjects !== false
        }
      );

      // Store in memory
      await memoryService.storeMemory(userId, 'image_analysis', 
        `Analyzed image: ${result.visionAnalysis?.description || 'Image analysis completed'}`, 
        { type: 'image_analysis', analysis: result }
      );

      return {
        type: 'image_analysis',
        status: 'completed',
        data: result,
        message: 'Image analyzed successfully'
      };
    } catch (error) {
      logger.error('Error analyzing image:', error);
      return { type: 'image_analysis', status: 'failed', error: error.message };
    }
  }

  async createWorkflow(userId, description, context) {
    try {
      const result = await workflowService.createWorkflow(userId, description, {
        name: context.name,
        triggerType: context.triggerType || 'manual',
        isActive: context.isActive !== false
      });

      // Store in memory
      await memoryService.storeMemory(userId, 'workflow', 
        `Created workflow: ${result.name}`, 
        { type: 'workflow', workflowId: result.id, description: result.description }
      );

      return {
        type: 'workflow_creation',
        status: 'completed',
        data: result,
        message: `Workflow "${result.name}" created successfully`
      };
    } catch (error) {
      logger.error('Error creating workflow:', error);
      return { type: 'workflow_creation', status: 'failed', error: error.message };
    }
  }

  logUserBehavior(userId, intent, entities) {
    // Log for machine learning and pattern recognition
    logger.info('User behavior logged:', { userId, intent, entities, timestamp: new Date() });
  }

  // New Groq-powered methods for enhanced capabilities
  async generateCode(userId, prompt, language = 'javascript', context = {}) {
    try {
      const result = await groqService.generateCode(prompt, language, context);
      
      // Store in memory
      await memoryService.storeMemory(userId, 'code_generation', 
        `Generated ${language} code: ${prompt}`, 
        { type: 'code', language, code: result.code }
      );

      return {
        type: 'code_generation',
        status: 'completed',
        data: result,
        message: `${language} code generated successfully`
      };
    } catch (error) {
      logger.error('Error generating code:', error);
      return { type: 'code_generation', status: 'failed', error: error.message };
    }
  }

  async summarizeDocument(userId, content, maxLength = 200) {
    try {
      const result = await groqService.summarizeDocument(content, maxLength);
      
      // Store in memory
      await memoryService.storeMemory(userId, 'document_summary', 
        `Document summarized: ${result.summary}`, 
        { type: 'summary', originalLength: result.originalLength, summaryLength: result.summaryLength }
      );

      return {
        type: 'document_summary',
        status: 'completed',
        data: result,
        message: 'Document summarized successfully'
      };
    } catch (error) {
      logger.error('Error summarizing document:', error);
      return { type: 'document_summary', status: 'failed', error: error.message };
    }
  }

  async translateText(userId, text, targetLanguage, sourceLanguage = 'auto') {
    try {
      const result = await groqService.translateText(text, targetLanguage, sourceLanguage);
      
      // Store in memory
      await memoryService.storeMemory(userId, 'translation', 
        `Translated text to ${targetLanguage}`, 
        { type: 'translation', sourceLanguage: result.sourceLanguage, targetLanguage: result.targetLanguage }
      );

      return {
        type: 'translation',
        status: 'completed',
        data: result,
        message: `Text translated to ${targetLanguage} successfully`
      };
    } catch (error) {
      logger.error('Error translating text:', error);
      return { type: 'translation', status: 'failed', error: error.message };
    }
  }

  // Get AI provider status and capabilities
  async getProviderStatus() {
    try {
      const groqHealth = await groqService.healthCheck();
      const openaiHealth = await this.testOpenAIHealth();
      
      return {
        groq: groqHealth,
        openai: openaiHealth,
        configuration: this.providerConfig,
        availableModels: groqService.getAvailableModels()
      };
    } catch (error) {
      logger.error('Error getting provider status:', error);
      return {
        groq: { status: 'error', error: error.message },
        openai: { status: 'error', error: error.message },
        configuration: this.providerConfig
      };
    }
  }

  async testOpenAIHealth() {
    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: "Hello" }],
        max_tokens: 5
      });

      return {
        status: 'healthy',
        model: 'gpt-3.5-turbo',
        responseTime: Date.now(),
        usage: completion.usage
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  // Update provider configuration
  updateProviderConfig(config) {
    this.providerConfig = { ...this.providerConfig, ...config };
    logger.info('AI provider configuration updated:', this.providerConfig);
  }
}

// Singleton instance
const aiService = new AIService();

module.exports = { aiService, initializeAI: () => aiService.initializeAI() };
