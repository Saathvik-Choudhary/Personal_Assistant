const OpenAI = require('openai');
const logger = require('../utils/logger');

class MemoryService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.memoryTypes = {
      PREFERENCE: 'preference',
      PATTERN: 'pattern',
      CONTEXT: 'context',
      FACT: 'fact',
      RELATIONSHIP: 'relationship',
      GOAL: 'goal',
      HABIT: 'habit'
    };
  }

  // Store a memory
  async storeMemory(userId, memoryType, content, metadata = {}) {
    try {
      // Analyze and enhance the memory
      const enhancedMemory = await this.enhanceMemory(content, memoryType, metadata);
      
      // Calculate importance score
      const importance = await this.calculateImportance(content, memoryType, metadata);
      
      // Store in database (mock implementation)
      const memoryId = await this.saveToDatabase({
        userId,
        memoryType,
        content: enhancedMemory.content,
        metadata: enhancedMemory.metadata,
        importance,
        createdAt: new Date()
      });

      // Update related memories
      await this.updateRelatedMemories(userId, memoryId, enhancedMemory);

      return {
        memoryId,
        importance,
        enhanced: enhancedMemory
      };
    } catch (error) {
      logger.error('Error storing memory:', error);
      throw error;
    }
  }

  // Retrieve relevant memories
  async retrieveMemories(userId, query, options = {}) {
    try {
      const {
        memoryTypes = Object.values(this.memoryTypes),
        limit = 10,
        minImportance = 0.3,
        includeContext = true
      } = options;

      // Get all user memories
      const allMemories = await this.getUserMemories(userId, memoryTypes);
      
      // Filter by importance
      const filteredMemories = allMemories.filter(m => m.importance >= minImportance);
      
      // Rank by relevance to query
      const rankedMemories = await this.rankMemoriesByRelevance(filteredMemories, query);
      
      // Add contextual information
      const enrichedMemories = includeContext 
        ? await this.enrichWithContext(rankedMemories, userId)
        : rankedMemories;

      return enrichedMemories.slice(0, limit);
    } catch (error) {
      logger.error('Error retrieving memories:', error);
      return [];
    }
  }

  // Update memory importance based on usage
  async updateMemoryImportance(memoryId, userId, usageContext) {
    try {
      const memory = await this.getMemoryById(memoryId);
      if (!memory) return;

      // Calculate new importance based on usage patterns
      const newImportance = await this.calculateUpdatedImportance(memory, usageContext);
      
      // Update in database
      await this.updateMemoryInDatabase(memoryId, { 
        importance: newImportance,
        lastAccessed: new Date()
      });

      return newImportance;
    } catch (error) {
      logger.error('Error updating memory importance:', error);
    }
  }

  // Learn from user patterns
  async learnFromPattern(userId, patternData) {
    try {
      const {
        action,
        context,
        outcome,
        timestamp = new Date()
      } = patternData;

      // Analyze the pattern
      const patternAnalysis = await this.analyzePattern(patternData);
      
      // Check if similar pattern exists
      const existingPattern = await this.findSimilarPattern(userId, patternAnalysis);
      
      if (existingPattern) {
        // Update existing pattern
        await this.updatePattern(existingPattern.id, {
          occurrenceCount: existingPattern.occurrenceCount + 1,
          lastObserved: timestamp,
          confidence: Math.min(existingPattern.confidence + 0.1, 1.0),
          outcomes: [...existingPattern.outcomes, outcome]
        });
      } else {
        // Create new pattern
        await this.createPattern(userId, {
          patternType: patternAnalysis.type,
          patternData: patternAnalysis.data,
          confidence: 0.5,
          occurrenceCount: 1,
          firstObserved: timestamp,
          lastObserved: timestamp,
          outcomes: [outcome]
        });
      }

      // Generate proactive suggestions based on patterns
      await this.generatePatternBasedSuggestions(userId, patternAnalysis);

    } catch (error) {
      logger.error('Error learning from pattern:', error);
    }
  }

  // Generate proactive suggestions
  async generateProactiveSuggestions(userId, context = {}) {
    try {
      // Get user patterns and recent activity
      const patterns = await this.getUserPatterns(userId);
      const recentMemories = await this.getRecentMemories(userId, 7); // Last 7 days
      
      // Analyze context for suggestions
      const suggestions = await this.analyzeForSuggestions(patterns, recentMemories, context);
      
      // Store suggestions
      const storedSuggestions = await this.storeSuggestions(userId, suggestions);
      
      return storedSuggestions;
    } catch (error) {
      logger.error('Error generating proactive suggestions:', error);
      return [];
    }
  }

  // Get user profile from memories
  async getUserProfile(userId) {
    try {
      const preferences = await this.retrieveMemories(userId, '', {
        memoryTypes: [this.memoryTypes.PREFERENCE],
        limit: 50
      });
      
      const habits = await this.retrieveMemories(userId, '', {
        memoryTypes: [this.memoryTypes.HABIT],
        limit: 30
      });
      
      const goals = await this.retrieveMemories(userId, '', {
        memoryTypes: [this.memoryTypes.GOAL],
        limit: 20
      });

      // Build comprehensive profile
      const profile = {
        preferences: this.extractPreferences(preferences),
        habits: this.extractHabits(habits),
        goals: this.extractGoals(goals),
        personality: await this.inferPersonality(userId),
        communicationStyle: await this.inferCommunicationStyle(userId),
        workPatterns: await this.inferWorkPatterns(userId)
      };

      return profile;
    } catch (error) {
      logger.error('Error building user profile:', error);
      return {
        preferences: {},
        habits: {},
        goals: {},
        personality: {},
        communicationStyle: {},
        workPatterns: {}
      };
    }
  }

  // Private helper methods
  async enhanceMemory(content, memoryType, metadata) {
    try {
      const prompt = `
      Enhance and structure this memory for better storage and retrieval:
      
      Memory Type: ${memoryType}
      Content: ${content}
      Metadata: ${JSON.stringify(metadata)}
      
      Return in JSON format:
      {
        "content": "enhanced and structured content",
        "metadata": {
          "keywords": ["keyword1", "keyword2"],
          "categories": ["category1", "category2"],
          "entities": {"person": "name", "location": "place", "time": "when"},
          "sentiment": "positive|negative|neutral",
          "confidence": 0.0-1.0
        }
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 400
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error enhancing memory:', error);
      return {
        content,
        metadata: {
          keywords: [],
          categories: [],
          entities: {},
          sentiment: 'neutral',
          confidence: 0.5
        }
      };
    }
  }

  async calculateImportance(content, memoryType, metadata) {
    try {
      const prompt = `
      Calculate the importance score (0.0-1.0) for this memory:
      
      Type: ${memoryType}
      Content: ${content}
      Metadata: ${JSON.stringify(metadata)}
      
      Consider:
      - Frequency of similar information
      - User's explicit importance indicators
      - Recency and relevance
      - Emotional significance
      
      Return only a number between 0.0 and 1.0.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 10
      });

      const importance = parseFloat(response.choices[0].message.content);
      return Math.max(0, Math.min(1, importance || 0.5));
    } catch (error) {
      logger.error('Error calculating importance:', error);
      return 0.5;
    }
  }

  async rankMemoriesByRelevance(memories, query) {
    try {
      if (!query || memories.length === 0) return memories;

      const prompt = `
      Rank these memories by relevance to the query "${query}":
      
      ${memories.map((m, i) => `${i}: ${m.content}`).join('\n')}
      
      Return in JSON format:
      {
        "rankings": [
          {"index": 0, "relevance": 0.9, "reason": "explanation"},
          {"index": 1, "relevance": 0.7, "reason": "explanation"}
        ]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 500
      });

      const rankings = JSON.parse(response.choices[0].message.content);
      
      // Sort memories by relevance
      return memories
        .map((memory, index) => {
          const ranking = rankings.rankings.find(r => r.index === index);
          return {
            ...memory,
            relevance: ranking ? ranking.relevance : 0.5,
            relevanceReason: ranking ? ranking.reason : 'No specific reason'
          };
        })
        .sort((a, b) => b.relevance - a.relevance);
    } catch (error) {
      logger.error('Error ranking memories:', error);
      return memories;
    }
  }

  async analyzePattern(patternData) {
    try {
      const prompt = `
      Analyze this user behavior pattern:
      
      Action: ${patternData.action}
      Context: ${JSON.stringify(patternData.context)}
      Outcome: ${patternData.outcome}
      
      Return in JSON format:
      {
        "type": "schedule|task|communication|preference|workflow",
        "data": {
          "trigger": "what triggers this pattern",
          "behavior": "what the user does",
          "context": "when/where this happens",
          "outcome": "typical result"
        },
        "confidence": 0.0-1.0,
        "frequency": "daily|weekly|monthly|occasional"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 300
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error analyzing pattern:', error);
      return {
        type: 'unknown',
        data: {},
        confidence: 0.5,
        frequency: 'occasional'
      };
    }
  }

  async analyzeForSuggestions(patterns, recentMemories, context) {
    try {
      const prompt = `
      Analyze these patterns and memories to generate proactive suggestions:
      
      Patterns: ${JSON.stringify(patterns.slice(0, 5))}
      Recent Memories: ${JSON.stringify(recentMemories.slice(0, 10))}
      Current Context: ${JSON.stringify(context)}
      
      Return in JSON format:
      {
        "suggestions": [
          {
            "type": "reminder|automation|optimization|insight",
            "title": "Suggestion title",
            "description": "Detailed description",
            "action": "What the user should do",
            "priority": "high|medium|low",
            "confidence": 0.0-1.0
          }
        ]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4,
        max_tokens: 600
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error analyzing for suggestions:', error);
      return { suggestions: [] };
    }
  }

  async inferPersonality(userId) {
    try {
      const memories = await this.getUserMemories(userId, [this.memoryTypes.PREFERENCE, this.memoryTypes.HABIT]);
      
      const prompt = `
      Infer personality traits from these user memories:
      ${JSON.stringify(memories.slice(0, 20))}
      
      Return in JSON format:
      {
        "traits": {
          "openness": 0.0-1.0,
          "conscientiousness": 0.0-1.0,
          "extraversion": 0.0-1.0,
          "agreeableness": 0.0-1.0,
          "neuroticism": 0.0-1.0
        },
        "communicationStyle": "formal|casual|technical|friendly",
        "workStyle": "structured|flexible|collaborative|independent"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 300
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error inferring personality:', error);
      return {
        traits: { openness: 0.5, conscientiousness: 0.5, extraversion: 0.5, agreeableness: 0.5, neuroticism: 0.5 },
        communicationStyle: 'friendly',
        workStyle: 'flexible'
      };
    }
  }

  // Database interaction methods (mock implementations)
  async saveToDatabase(memoryData) {
    // Mock implementation - would use actual database
    const memoryId = `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    logger.info('Memory saved to database:', { memoryId, type: memoryData.memoryType });
    return memoryId;
  }

  async getUserMemories(userId, memoryTypes) {
    // Mock implementation - would fetch from database
    return [];
  }

  async getMemoryById(memoryId) {
    // Mock implementation
    return null;
  }

  async updateMemoryInDatabase(memoryId, updates) {
    // Mock implementation
    logger.info('Memory updated:', { memoryId, updates });
  }

  async findSimilarPattern(userId, patternAnalysis) {
    // Mock implementation
    return null;
  }

  async updatePattern(patternId, updates) {
    // Mock implementation
    logger.info('Pattern updated:', { patternId, updates });
  }

  async createPattern(userId, patternData) {
    // Mock implementation
    const patternId = `pattern_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    logger.info('Pattern created:', { patternId, userId });
    return patternId;
  }

  async getUserPatterns(userId) {
    // Mock implementation
    return [];
  }

  async getRecentMemories(userId, days) {
    // Mock implementation
    return [];
  }

  async storeSuggestions(userId, suggestions) {
    // Mock implementation
    return suggestions.suggestions || [];
  }

  async enrichWithContext(memories, userId) {
    // Mock implementation - would add contextual information
    return memories;
  }

  async calculateUpdatedImportance(memory, usageContext) {
    // Mock implementation
    return Math.min(memory.importance + 0.1, 1.0);
  }

  async updateRelatedMemories(userId, memoryId, enhancedMemory) {
    // Mock implementation
    logger.info('Related memories updated:', { userId, memoryId });
  }

  async generatePatternBasedSuggestions(userId, patternAnalysis) {
    // Mock implementation
    logger.info('Pattern-based suggestions generated:', { userId, patternType: patternAnalysis.type });
  }

  extractPreferences(preferences) {
    // Mock implementation
    return {};
  }

  extractHabits(habits) {
    // Mock implementation
    return {};
  }

  extractGoals(goals) {
    // Mock implementation
    return {};
  }

  async inferCommunicationStyle(userId) {
    // Mock implementation
    return {};
  }

  async inferWorkPatterns(userId) {
    // Mock implementation
    return {};
  }
}

// Singleton instance
const memoryService = new MemoryService();

module.exports = { memoryService };
