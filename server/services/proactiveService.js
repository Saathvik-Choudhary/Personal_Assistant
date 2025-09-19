const OpenAI = require('openai');
const logger = require('../utils/logger');

class ProactiveService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.suggestionTypes = {
      REMINDER: 'reminder',
      AUTOMATION: 'automation',
      OPTIMIZATION: 'optimization',
      INSIGHT: 'insight',
      SCHEDULING: 'scheduling',
      TASK: 'task',
      COMMUNICATION: 'communication',
      LEARNING: 'learning'
    };
    this.patternTypes = {
      SCHEDULE: 'schedule',
      TASK: 'task',
      COMMUNICATION: 'communication',
      PREFERENCE: 'preference',
      WORKFLOW: 'workflow',
      HABIT: 'habit'
    };
  }

  // Generate proactive suggestions based on user behavior
  async generateProactiveSuggestions(userId, context = {}) {
    try {
      // Gather user data for analysis
      const userData = await this.gatherUserData(userId, context);
      
      // Analyze patterns and behaviors
      const analysis = await this.analyzeUserBehavior(userData);
      
      // Generate suggestions based on analysis
      const suggestions = await this.generateSuggestionsFromAnalysis(analysis, context);
      
      // Rank and filter suggestions
      const rankedSuggestions = await this.rankSuggestions(suggestions, userId);
      
      // Store suggestions for tracking
      await this.storeSuggestions(userId, rankedSuggestions);
      
      return rankedSuggestions;
    } catch (error) {
      logger.error('Error generating proactive suggestions:', error);
      return [];
    }
  }

  // Analyze user behavior patterns
  async analyzeUserBehavior(userData) {
    try {
      const {
        recentActivity,
        patterns,
        preferences,
        calendar,
        tasks,
        communications
      } = userData;

      const prompt = `
      Analyze this user's behavior patterns and generate insights:
      
      Recent Activity (last 7 days):
      ${JSON.stringify(recentActivity, null, 2)}
      
      Identified Patterns:
      ${JSON.stringify(patterns, null, 2)}
      
      User Preferences:
      ${JSON.stringify(preferences, null, 2)}
      
      Calendar Events:
      ${JSON.stringify(calendar, null, 2)}
      
      Tasks:
      ${JSON.stringify(tasks, null, 2)}
      
      Communications:
      ${JSON.stringify(communications, null, 2)}
      
      Return analysis in JSON format:
      {
        "behaviorInsights": [
          {
            "type": "pattern|preference|efficiency|opportunity",
            "description": "What was observed",
            "confidence": 0.0-1.0,
            "frequency": "daily|weekly|monthly|occasional",
            "impact": "high|medium|low"
          }
        ],
        "opportunities": [
          {
            "type": "automation|optimization|reminder|insight",
            "description": "Opportunity description",
            "potentialBenefit": "What the user could gain",
            "effort": "low|medium|high",
            "priority": "high|medium|low"
          }
        ],
        "risks": [
          {
            "type": "overload|missed|inefficiency|conflict",
            "description": "Potential issue",
            "likelihood": 0.0-1.0,
            "impact": "high|medium|low",
            "mitigation": "How to prevent"
          }
        ]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 1000
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error analyzing user behavior:', error);
      return {
        behaviorInsights: [],
        opportunities: [],
        risks: []
      };
    }
  }

  // Generate suggestions from behavior analysis
  async generateSuggestionsFromAnalysis(analysis, context) {
    try {
      const suggestions = [];

      // Generate suggestions from opportunities
      for (const opportunity of analysis.opportunities) {
        const suggestion = await this.createSuggestionFromOpportunity(opportunity, context);
        if (suggestion) {
          suggestions.push(suggestion);
        }
      }

      // Generate suggestions from risks
      for (const risk of analysis.risks) {
        const suggestion = await this.createSuggestionFromRisk(risk, context);
        if (suggestion) {
          suggestions.push(suggestion);
        }
      }

      // Generate contextual suggestions
      const contextualSuggestions = await this.generateContextualSuggestions(analysis, context);
      suggestions.push(...contextualSuggestions);

      return suggestions;
    } catch (error) {
      logger.error('Error generating suggestions from analysis:', error);
      return [];
    }
  }

  // Create suggestion from opportunity
  async createSuggestionFromOpportunity(opportunity, context) {
    try {
      const prompt = `
      Create a proactive suggestion based on this opportunity:
      
      Type: ${opportunity.type}
      Description: ${opportunity.description}
      Potential Benefit: ${opportunity.potentialBenefit}
      Effort: ${opportunity.effort}
      Priority: ${opportunity.priority}
      
      Current Context: ${JSON.stringify(context)}
      
      Return in JSON format:
      {
        "type": "reminder|automation|optimization|insight|scheduling|task|communication|learning",
        "title": "Suggestion title",
        "description": "Detailed description of the suggestion",
        "action": "Specific action the user should take",
        "benefit": "What the user will gain",
        "effort": "low|medium|high",
        "priority": "high|medium|low",
        "confidence": 0.0-1.0,
        "category": "productivity|efficiency|wellness|learning|automation",
        "estimatedImpact": "time saved|stress reduced|efficiency gained|knowledge gained"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4,
        max_tokens: 400
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error creating suggestion from opportunity:', error);
      return null;
    }
  }

  // Create suggestion from risk
  async createSuggestionFromRisk(risk, context) {
    try {
      const prompt = `
      Create a proactive suggestion to mitigate this risk:
      
      Type: ${risk.type}
      Description: ${risk.description}
      Likelihood: ${risk.likelihood}
      Impact: ${risk.impact}
      Mitigation: ${risk.mitigation}
      
      Current Context: ${JSON.stringify(context)}
      
      Return in JSON format:
      {
        "type": "reminder|automation|optimization|insight|scheduling|task|communication|learning",
        "title": "Risk mitigation suggestion",
        "description": "How to prevent or minimize the risk",
        "action": "Specific preventive action",
        "benefit": "Risk avoided or minimized",
        "effort": "low|medium|high",
        "priority": "high|medium|low",
        "confidence": 0.0-1.0,
        "category": "risk_mitigation|prevention|optimization",
        "estimatedImpact": "risk reduced|issue prevented|stress avoided"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 400
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Error creating suggestion from risk:', error);
      return null;
    }
  }

  // Generate contextual suggestions
  async generateContextualSuggestions(analysis, context) {
    try {
      const suggestions = [];

      // Time-based suggestions
      const timeSuggestions = await this.generateTimeBasedSuggestions(analysis, context);
      suggestions.push(...timeSuggestions);

      // Pattern-based suggestions
      const patternSuggestions = await this.generatePatternBasedSuggestions(analysis, context);
      suggestions.push(...patternSuggestions);

      // Efficiency suggestions
      const efficiencySuggestions = await this.generateEfficiencySuggestions(analysis, context);
      suggestions.push(...efficiencySuggestions);

      return suggestions;
    } catch (error) {
      logger.error('Error generating contextual suggestions:', error);
      return [];
    }
  }

  // Generate time-based suggestions
  async generateTimeBasedSuggestions(analysis, context) {
    try {
      const currentHour = new Date().getHours();
      const currentDay = new Date().getDay();
      
      const prompt = `
      Generate time-based proactive suggestions based on:
      
      Current Time: ${currentHour}:00 (${currentDay === 0 ? 'Sunday' : currentDay === 1 ? 'Monday' : currentDay === 2 ? 'Tuesday' : currentDay === 3 ? 'Wednesday' : currentDay === 4 ? 'Thursday' : currentDay === 5 ? 'Friday' : 'Saturday'})
      Analysis: ${JSON.stringify(analysis, null, 2)}
      Context: ${JSON.stringify(context)}
      
      Consider:
      - Morning routines and preparation
      - Work hours optimization
      - Break reminders
      - End-of-day wrap-up
      - Weekend planning
      
      Return array of suggestions in JSON format.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4,
        max_tokens: 500
      });

      return JSON.parse(response.choices[0].message.content) || [];
    } catch (error) {
      logger.error('Error generating time-based suggestions:', error);
      return [];
    }
  }

  // Generate pattern-based suggestions
  async generatePatternBasedSuggestions(analysis, context) {
    try {
      const prompt = `
      Generate suggestions based on identified user patterns:
      
      Behavior Insights: ${JSON.stringify(analysis.behaviorInsights, null, 2)}
      Context: ${JSON.stringify(context)}
      
      Focus on:
      - Automating repetitive tasks
      - Optimizing frequent workflows
      - Creating reminders for regular activities
      - Suggesting improvements to established patterns
      
      Return array of suggestions in JSON format.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4,
        max_tokens: 500
      });

      return JSON.parse(response.choices[0].message.content) || [];
    } catch (error) {
      logger.error('Error generating pattern-based suggestions:', error);
      return [];
    }
  }

  // Generate efficiency suggestions
  async generateEfficiencySuggestions(analysis, context) {
    try {
      const prompt = `
      Generate efficiency improvement suggestions:
      
      Analysis: ${JSON.stringify(analysis, null, 2)}
      Context: ${JSON.stringify(context)}
      
      Focus on:
      - Time-saving opportunities
      - Workflow optimizations
      - Tool recommendations
      - Process improvements
      - Automation opportunities
      
      Return array of suggestions in JSON format.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.4,
        max_tokens: 500
      });

      return JSON.parse(response.choices[0].message.content) || [];
    } catch (error) {
      logger.error('Error generating efficiency suggestions:', error);
      return [];
    }
  }

  // Rank suggestions by relevance and priority
  async rankSuggestions(suggestions, userId) {
    try {
      const prompt = `
      Rank these suggestions by relevance and priority for the user:
      
      Suggestions: ${JSON.stringify(suggestions, null, 2)}
      
      Consider:
      - User's current context and needs
      - Effort vs benefit ratio
      - Urgency and importance
      - User's preferences and patterns
      
      Return ranked suggestions with scores in JSON format:
      {
        "rankedSuggestions": [
          {
            "suggestion": {...},
            "relevanceScore": 0.0-1.0,
            "priorityScore": 0.0-1.0,
            "overallScore": 0.0-1.0,
            "reasoning": "Why this suggestion is ranked here"
          }
        ]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 800
      });

      const ranking = JSON.parse(response.choices[0].message.content);
      
      return ranking.rankedSuggestions
        .sort((a, b) => b.overallScore - a.overallScore)
        .slice(0, 10) // Top 10 suggestions
        .map(item => ({
          ...item.suggestion,
          relevanceScore: item.relevanceScore,
          priorityScore: item.priorityScore,
          overallScore: item.overallScore,
          reasoning: item.reasoning
        }));
    } catch (error) {
      logger.error('Error ranking suggestions:', error);
      return suggestions.slice(0, 10); // Fallback to first 10
    }
  }

  // Learn from user feedback on suggestions
  async learnFromFeedback(userId, suggestionId, feedback) {
    try {
      const {
        accepted,
        dismissed,
        executed,
        rating,
        comments
      } = feedback;

      // Store feedback for learning
      await this.storeFeedback(userId, suggestionId, feedback);
      
      // Update suggestion patterns
      await this.updateSuggestionPatterns(userId, suggestionId, feedback);
      
      // Adjust future suggestion generation
      await this.adjustSuggestionGeneration(userId, feedback);
      
      logger.info('Learned from suggestion feedback:', { userId, suggestionId, feedback });
    } catch (error) {
      logger.error('Error learning from feedback:', error);
    }
  }

  // Predict user needs
  async predictUserNeeds(userId, timeHorizon = '24h') {
    try {
      const userData = await this.gatherUserData(userId);
      
      const prompt = `
      Predict user needs for the next ${timeHorizon} based on:
      
      User Data: ${JSON.stringify(userData, null, 2)}
      
      Return predictions in JSON format:
      {
        "predictions": [
          {
            "need": "What the user might need",
            "probability": 0.0-1.0,
            "timeframe": "when this might be needed",
            "context": "under what circumstances",
            "suggestion": "how to prepare for this need"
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
      logger.error('Error predicting user needs:', error);
      return { predictions: [] };
    }
  }

  // Gather user data for analysis
  async gatherUserData(userId, context = {}) {
    try {
      // This would gather data from various sources
      // For now, return mock data structure
      return {
        recentActivity: [],
        patterns: [],
        preferences: {},
        calendar: [],
        tasks: [],
        communications: [],
        context
      };
    } catch (error) {
      logger.error('Error gathering user data:', error);
      return {
        recentActivity: [],
        patterns: [],
        preferences: {},
        calendar: [],
        tasks: [],
        communications: [],
        context
      };
    }
  }

  // Store suggestions
  async storeSuggestions(userId, suggestions) {
    try {
      // Mock implementation - would store in database
      logger.info('Suggestions stored:', { userId, count: suggestions.length });
    } catch (error) {
      logger.error('Error storing suggestions:', error);
    }
  }

  // Store feedback
  async storeFeedback(userId, suggestionId, feedback) {
    try {
      // Mock implementation - would store in database
      logger.info('Feedback stored:', { userId, suggestionId, feedback });
    } catch (error) {
      logger.error('Error storing feedback:', error);
    }
  }

  // Update suggestion patterns
  async updateSuggestionPatterns(userId, suggestionId, feedback) {
    try {
      // Mock implementation - would update patterns in database
      logger.info('Suggestion patterns updated:', { userId, suggestionId });
    } catch (error) {
      logger.error('Error updating suggestion patterns:', error);
    }
  }

  // Adjust suggestion generation
  async adjustSuggestionGeneration(userId, feedback) {
    try {
      // Mock implementation - would adjust AI prompts and parameters
      logger.info('Suggestion generation adjusted:', { userId });
    } catch (error) {
      logger.error('Error adjusting suggestion generation:', error);
    }
  }
}

// Singleton instance
const proactiveService = new ProactiveService();

module.exports = { proactiveService };
