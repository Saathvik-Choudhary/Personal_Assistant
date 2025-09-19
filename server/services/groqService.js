const OpenAI = require('openai');
const logger = require('../utils/logger');

class GroqService {
  constructor() {
    this.groq = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: 'https://api.groq.com/openai/v1'
    });
    
    // Available Groq models with their characteristics
    this.models = {
      // Fast inference models
      'llama-3.1-70b-versatile': {
        name: 'Llama 3.1 70B Versatile',
        description: 'High-quality reasoning and instruction following',
        maxTokens: 8192,
        useCase: 'complex reasoning, analysis, creative tasks'
      },
      'llama-3.1-8b-instant': {
        name: 'Llama 3.1 8B Instant',
        description: 'Ultra-fast responses for simple tasks',
        maxTokens: 8192,
        useCase: 'quick responses, simple queries, real-time chat'
      },
      'mixtral-8x7b-32768': {
        name: 'Mixtral 8x7B',
        description: 'Balanced performance and speed',
        maxTokens: 32768,
        useCase: 'general purpose, long context tasks'
      },
      'gemma-7b-it': {
        name: 'Gemma 7B IT',
        description: 'Efficient instruction-tuned model',
        maxTokens: 8192,
        useCase: 'instruction following, code generation'
      }
    };
  }

  async initialize() {
    try {
      // Test Groq connection
      const models = await this.groq.models.list();
      logger.info('Groq Service initialized successfully');
      logger.info(`Available models: ${models.data.map(m => m.id).join(', ')}`);
      return true;
    } catch (error) {
      logger.error('Failed to initialize Groq service:', error);
      throw error;
    }
  }

  // Fast chat completion with automatic model selection
  async chatCompletion(messages, options = {}) {
    try {
      const {
        model = 'llama-3.1-8b-instant', // Default to fastest model
        temperature = 0.7,
        maxTokens = 1000,
        stream = false,
        useCase = 'general'
      } = options;

      // Auto-select model based on use case
      const selectedModel = this.selectModelForUseCase(useCase, maxTokens);
      
      const completion = await this.groq.chat.completions.create({
        model: selectedModel,
        messages,
        temperature,
        max_tokens: Math.min(maxTokens, this.models[selectedModel]?.maxTokens || 8192),
        stream
      });

      return {
        model: selectedModel,
        response: completion.choices[0].message.content,
        usage: completion.usage,
        finishReason: completion.choices[0].finish_reason
      };
    } catch (error) {
      logger.error('Groq chat completion error:', error);
      throw error;
    }
  }

  // Fast intent analysis using Groq's speed
  async analyzeIntent(input, conversationHistory = []) {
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
      const result = await this.chatCompletion(
        [{ role: "user", content: prompt }],
        { 
          model: 'llama-3.1-8b-instant', // Use fastest model for intent analysis
          temperature: 0.3,
          maxTokens: 200,
          useCase: 'intent_analysis'
        }
      );

      return JSON.parse(result.response);
    } catch (error) {
      logger.error('Error analyzing intent with Groq:', error);
      return { intent: 'query', confidence: 0.5, reasoning: 'Fallback due to error' };
    }
  }

  // Fast entity extraction
  async extractEntities(input) {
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
      const result = await this.chatCompletion(
        [{ role: "user", content: prompt }],
        { 
          model: 'llama-3.1-8b-instant',
          temperature: 0.2,
          maxTokens: 300,
          useCase: 'entity_extraction'
        }
      );

      return JSON.parse(result.response);
    } catch (error) {
      logger.error('Error extracting entities with Groq:', error);
      return { dates: [], times: [], people: [], locations: [], tasks: [], priorities: [], contacts: [] };
    }
  }

  // Fast response generation
  async generateResponse({ input, intent, entities, context, conversationHistory, userProfile, personality }) {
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
      const result = await this.chatCompletion(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: input }
        ],
        { 
          model: 'llama-3.1-70b-versatile', // Use higher quality model for responses
          temperature: 0.7,
          maxTokens: 500,
          useCase: 'response_generation'
        }
      );

      return {
        text: result.response,
        confidence: intent.confidence,
        model: result.model,
        usage: result.usage
      };
    } catch (error) {
      logger.error('Error generating response with Groq:', error);
      return {
        text: "I'm here to help! Could you tell me more about what you'd like me to do?",
        confidence: 0.5,
        model: 'fallback'
      };
    }
  }

  // Fast proactive suggestions
  async generateProactiveSuggestions(userId, conversationHistory) {
    const prompt = `
    Analyze this user's conversation history and suggest proactive actions:
    ${JSON.stringify(conversationHistory.slice(-10))}
    
    Suggest 2-3 proactive actions the assistant could take to help the user.
    Consider: scheduling, reminders, task management, communication, etc.
    
    Respond with JSON array of suggestions with action, reason, and priority.
    `;

    try {
      const result = await this.chatCompletion(
        [{ role: "user", content: prompt }],
        { 
          model: 'llama-3.1-8b-instant',
          temperature: 0.5,
          maxTokens: 300,
          useCase: 'proactive_suggestions'
        }
      );

      return JSON.parse(result.response);
    } catch (error) {
      logger.error('Error generating proactive suggestions with Groq:', error);
      return [];
    }
  }

  // Fast code generation and analysis
  async generateCode(prompt, language = 'javascript', context = {}) {
    const systemPrompt = `
    You are an expert ${language} developer. Generate clean, efficient, and well-documented code.
    
    Context: ${JSON.stringify(context)}
    
    Guidelines:
    - Write production-ready code
    - Include proper error handling
    - Add helpful comments
    - Follow best practices
    - Consider edge cases
    `;

    try {
      const result = await this.chatCompletion(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt }
        ],
        { 
          model: 'gemma-7b-it', // Use code-optimized model
          temperature: 0.3,
          maxTokens: 2000,
          useCase: 'code_generation'
        }
      );

      return {
        code: result.response,
        language,
        model: result.model,
        usage: result.usage
      };
    } catch (error) {
      logger.error('Error generating code with Groq:', error);
      throw error;
    }
  }

  // Fast document summarization
  async summarizeDocument(content, maxLength = 200) {
    const prompt = `
    Summarize the following content in ${maxLength} words or less:
    
    ${content}
    
    Provide a concise, informative summary that captures the key points.
    `;

    try {
      const result = await this.chatCompletion(
        [{ role: "user", content: prompt }],
        { 
          model: 'llama-3.1-8b-instant',
          temperature: 0.3,
          maxTokens: Math.min(maxLength * 2, 1000),
          useCase: 'summarization'
        }
      );

      return {
        summary: result.response,
        originalLength: content.length,
        summaryLength: result.response.length,
        model: result.model
      };
    } catch (error) {
      logger.error('Error summarizing document with Groq:', error);
      throw error;
    }
  }

  // Fast translation
  async translateText(text, targetLanguage, sourceLanguage = 'auto') {
    const prompt = `
    Translate the following text to ${targetLanguage}${sourceLanguage !== 'auto' ? ` from ${sourceLanguage}` : ''}:
    
    ${text}
    
    Provide only the translation, maintaining the original tone and context.
    `;

    try {
      const result = await this.chatCompletion(
        [{ role: "user", content: prompt }],
        { 
          model: 'llama-3.1-8b-instant',
          temperature: 0.2,
          maxTokens: 1000,
          useCase: 'translation'
        }
      );

      return {
        translatedText: result.response,
        sourceLanguage,
        targetLanguage,
        model: result.model
      };
    } catch (error) {
      logger.error('Error translating text with Groq:', error);
      throw error;
    }
  }

  // Model selection based on use case
  selectModelForUseCase(useCase, maxTokens) {
    const useCaseMap = {
      'intent_analysis': 'llama-3.1-8b-instant',
      'entity_extraction': 'llama-3.1-8b-instant',
      'response_generation': 'llama-3.1-70b-versatile',
      'proactive_suggestions': 'llama-3.1-8b-instant',
      'code_generation': 'gemma-7b-it',
      'summarization': 'llama-3.1-8b-instant',
      'translation': 'llama-3.1-8b-instant',
      'long_context': 'mixtral-8x7b-32768',
      'general': 'llama-3.1-8b-instant'
    };

    let selectedModel = useCaseMap[useCase] || 'llama-3.1-8b-instant';

    // Override for long context if needed
    if (maxTokens > 8000) {
      selectedModel = 'mixtral-8x7b-32768';
    }

    return selectedModel;
  }

  // Get available models
  getAvailableModels() {
    return this.models;
  }

  // Health check
  async healthCheck() {
    try {
      const result = await this.chatCompletion(
        [{ role: "user", content: "Hello" }],
        { 
          model: 'llama-3.1-8b-instant',
          maxTokens: 10,
          useCase: 'health_check'
        }
      );

      return {
        status: 'healthy',
        model: result.model,
        responseTime: Date.now(),
        usage: result.usage
      };
    } catch (error) {
      logger.error('Groq health check failed:', error);
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }
}

// Singleton instance
const groqService = new GroqService();

module.exports = { groqService, initializeGroq: () => groqService.initialize() };
