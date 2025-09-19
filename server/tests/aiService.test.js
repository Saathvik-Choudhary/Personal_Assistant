const { aiService } = require('../services/aiService');
const { memoryService } = require('../services/memoryService');

// Mock OpenAI
jest.mock('openai', () => {
  return {
    OpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  intent: 'task',
                  confidence: 0.9,
                  reasoning: 'User wants to create a task'
                })
              }
            }]
          })
        }
      }
    }))
  };
});

describe('AIService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processUserInput', () => {
    it('should process user input and return structured response', async () => {
      const userId = 'test-user-123';
      const input = 'Create a task to review the quarterly report';
      const context = { inputType: 'text' };

      const result = await aiService.processUserInput(userId, input, context);

      expect(result).toHaveProperty('response');
      expect(result).toHaveProperty('intent');
      expect(result).toHaveProperty('entities');
      expect(result).toHaveProperty('actions');
      expect(result).toHaveProperty('confidence');
    });

    it('should handle errors gracefully', async () => {
      const userId = 'test-user-123';
      const input = '';
      const context = {};

      const result = await aiService.processUserInput(userId, input, context);

      expect(result.response).toContain('apologize');
      expect(result.intent).toBe('error');
      expect(result.confidence).toBe(0);
    });
  });

  describe('analyzeIntent', () => {
    it('should analyze intent from user input', async () => {
      const input = 'Schedule a meeting with John tomorrow at 2 PM';
      const conversationHistory = [];

      const result = await aiService.analyzeIntent(input, conversationHistory);

      expect(result).toHaveProperty('intent');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('reasoning');
    });
  });

  describe('extractEntities', () => {
    it('should extract entities from user input', async () => {
      const input = 'Schedule a meeting with John tomorrow at 2 PM in the conference room';

      const result = await aiService.extractEntities(input);

      expect(result).toHaveProperty('dates');
      expect(result).toHaveProperty('times');
      expect(result).toHaveProperty('people');
      expect(result).toHaveProperty('locations');
      expect(result).toHaveProperty('tasks');
    });
  });

  describe('generateResponse', () => {
    it('should generate contextual response', async () => {
      const params = {
        input: 'Hello',
        intent: { intent: 'casual', confidence: 0.8 },
        entities: {},
        context: {},
        conversationHistory: [],
        userProfile: { name: 'Test User' },
        personality: { name: 'Alex', tone: 'friendly' }
      };

      const result = await aiService.generateResponse(params);

      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('suggestions');
    });
  });

  describe('executeActions', () => {
    it('should execute actions based on intent', async () => {
      const userId = 'test-user-123';
      const intent = { intent: 'schedule', confidence: 0.9 };
      const entities = {
        dates: ['2024-01-15'],
        times: ['14:00'],
        people: ['John Doe']
      };
      const context = {};

      const result = await aiService.executeActions(userId, intent, entities, context);

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('generateProactiveSuggestions', () => {
    it('should generate proactive suggestions for user', async () => {
      const userId = 'test-user-123';

      const result = await aiService.generateProactiveSuggestions(userId);

      expect(Array.isArray(result)).toBe(true);
    });
  });
});

describe('MemoryService', () => {
  describe('storeMemory', () => {
    it('should store memory with enhanced content', async () => {
      const userId = 'test-user-123';
      const memoryType = 'preference';
      const content = 'User prefers morning meetings';
      const metadata = { category: 'scheduling' };

      const result = await memoryService.storeMemory(userId, memoryType, content, metadata);

      expect(result).toHaveProperty('memoryId');
      expect(result).toHaveProperty('importance');
      expect(result).toHaveProperty('enhanced');
    });
  });

  describe('retrieveMemories', () => {
    it('should retrieve relevant memories', async () => {
      const userId = 'test-user-123';
      const query = 'meeting preferences';
      const options = { limit: 5 };

      const result = await memoryService.retrieveMemories(userId, query, options);

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('learnFromPattern', () => {
    it('should learn from user behavior patterns', async () => {
      const userId = 'test-user-123';
      const patternData = {
        action: 'schedule_meeting',
        context: { time: 'morning', day: 'monday' },
        outcome: 'successful',
        timestamp: new Date()
      };

      await expect(memoryService.learnFromPattern(userId, patternData))
        .resolves.not.toThrow();
    });
  });

  describe('getUserProfile', () => {
    it('should build comprehensive user profile', async () => {
      const userId = 'test-user-123';

      const result = await memoryService.getUserProfile(userId);

      expect(result).toHaveProperty('preferences');
      expect(result).toHaveProperty('habits');
      expect(result).toHaveProperty('goals');
      expect(result).toHaveProperty('personality');
      expect(result).toHaveProperty('communicationStyle');
      expect(result).toHaveProperty('workPatterns');
    });
  });
});
