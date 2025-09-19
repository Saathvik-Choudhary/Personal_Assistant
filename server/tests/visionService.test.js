const { visionService } = require('../services/visionService');

// Mock dependencies
jest.mock('sharp', () => ({
  __esModule: true,
  default: jest.fn().mockReturnValue({
    metadata: jest.fn().mockResolvedValue({ format: 'png', width: 100, height: 100 }),
    sharpen: jest.fn().mockReturnThis(),
    modulate: jest.fn().mockReturnThis(),
    greyscale: jest.fn().mockReturnThis(),
    normalize: jest.fn().mockReturnThis(),
    resize: jest.fn().mockReturnThis(),
    png: jest.fn().mockReturnThis(),
    toBuffer: jest.fn().mockResolvedValue(Buffer.from('mock-image-data'))
  })
}));

jest.mock('tesseract.js', () => ({
  recognize: jest.fn().mockResolvedValue({
    data: {
      text: 'Sample extracted text',
      confidence: 85
    }
  })
}));

jest.mock('openai', () => {
  return {
    OpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  description: 'A screenshot of a web page',
                  confidence: 0.9,
                  analysisType: 'screenshot',
                  timestamp: new Date().toISOString()
                })
              }
            }]
          })
        }
      }
    }))
  };
});

describe('VisionService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('analyzeImage', () => {
    it('should analyze image and return structured results', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const userId = 'test-user-123';
      const options = {
        analysisType: 'general',
        includeOCR: true,
        includeObjects: true
      };

      const result = await visionService.analyzeImage(imageBuffer, userId, options);

      expect(result).toHaveProperty('analysisType');
      expect(result).toHaveProperty('visionAnalysis');
      expect(result).toHaveProperty('ocrResults');
      expect(result).toHaveProperty('objectDetection');
      expect(result).toHaveProperty('metadata');
    });

    it('should handle image validation errors', async () => {
      const emptyBuffer = Buffer.alloc(0);
      const userId = 'test-user-123';

      await expect(visionService.analyzeImage(emptyBuffer, userId))
        .rejects.toThrow('Image buffer is empty');
    });

    it('should handle oversized images', async () => {
      const oversizedBuffer = Buffer.alloc(25 * 1024 * 1024); // 25MB
      const userId = 'test-user-123';

      await expect(visionService.analyzeImage(oversizedBuffer, userId))
        .rejects.toThrow('Image size exceeds maximum allowed size');
    });
  });

  describe('analyzeScreenshot', () => {
    it('should analyze screenshot with UI focus', async () => {
      const imageBuffer = Buffer.from('mock-screenshot-data');
      const userId = 'test-user-123';
      const context = { pageType: 'webpage' };

      const result = await visionService.analyzeScreenshot(imageBuffer, userId, context);

      expect(result).toHaveProperty('insights');
      expect(result).toHaveProperty('recommendations');
      expect(result.analysisType).toBe('screenshot');
    });
  });

  describe('analyzeDocumentImage', () => {
    it('should analyze document image with text focus', async () => {
      const imageBuffer = Buffer.from('mock-document-data');
      const userId = 'test-user-123';
      const documentType = 'pdf';

      const result = await visionService.analyzeDocumentImage(imageBuffer, userId, documentType);

      expect(result).toHaveProperty('structure');
      expect(result).toHaveProperty('summary');
      expect(result.analysisType).toBe('document');
    });
  });

  describe('detectObjects', () => {
    it('should detect objects in image', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const userId = 'test-user-123';

      const result = await visionService.detectObjects(imageBuffer, userId);

      expect(result).toHaveProperty('objects');
      expect(Array.isArray(result.objects)).toBe(true);
    });
  });

  describe('preprocessImage', () => {
    it('should preprocess image for screenshot analysis', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const analysisType = 'screenshot';

      const result = await visionService.preprocessImage(imageBuffer, analysisType);

      expect(Buffer.isBuffer(result)).toBe(true);
    });

    it('should preprocess image for document analysis', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const analysisType = 'document';

      const result = await visionService.preprocessImage(imageBuffer, analysisType);

      expect(Buffer.isBuffer(result)).toBe(true);
    });

    it('should preprocess image for object detection', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const analysisType = 'object_detection';

      const result = await visionService.preprocessImage(imageBuffer, analysisType);

      expect(Buffer.isBuffer(result)).toBe(true);
    });
  });

  describe('performVisionAnalysis', () => {
    it('should perform vision analysis using OpenAI', async () => {
      const imageBuffer = Buffer.from('mock-image-data');
      const analysisType = 'general';
      const context = { focusAreas: ['general analysis'] };

      const result = await visionService.performVisionAnalysis(imageBuffer, analysisType, context);

      expect(result).toHaveProperty('description');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('analysisType');
      expect(result).toHaveProperty('timestamp');
    });
  });

  describe('performOCR', () => {
    it('should extract text using OCR', async () => {
      const imageBuffer = Buffer.from('mock-image-data');

      const result = await visionService.performOCR(imageBuffer);

      expect(result).toHaveProperty('text');
      expect(result).toHaveProperty('confidence');
      expect(result).toHaveProperty('wordCount');
      expect(result).toHaveProperty('timestamp');
    });
  });

  describe('detectObjects', () => {
    it('should detect objects in image', async () => {
      const imageBuffer = Buffer.from('mock-image-data');

      const result = await visionService.detectObjects(imageBuffer);

      expect(result).toHaveProperty('objects');
      expect(result).toHaveProperty('timestamp');
      expect(Array.isArray(result.objects)).toBe(true);
    });
  });

  describe('extractScreenshotInsights', () => {
    it('should extract actionable insights from screenshot analysis', async () => {
      const analysis = {
        visionAnalysis: { description: 'A web page with navigation and content' },
        ocrResults: { text: 'Welcome to our website' }
      };

      const result = await visionService.extractScreenshotInsights(analysis);

      expect(result).toHaveProperty('uiIssues');
      expect(result).toHaveProperty('suggestions');
      expect(result).toHaveProperty('actionableItems');
      expect(result).toHaveProperty('accessibilityIssues');
      expect(result).toHaveProperty('performanceIndicators');
      expect(Array.isArray(result.uiIssues)).toBe(true);
      expect(Array.isArray(result.suggestions)).toBe(true);
    });
  });

  describe('generateScreenshotRecommendations', () => {
    it('should generate recommendations based on insights', async () => {
      const insights = {
        uiIssues: ['Poor contrast'],
        suggestions: ['Improve color scheme'],
        actionableItems: ['Update CSS'],
        accessibilityIssues: ['Missing alt text'],
        performanceIndicators: ['Slow loading']
      };

      const result = await visionService.generateScreenshotRecommendations(insights);

      expect(result).toHaveProperty('immediate');
      expect(result).toHaveProperty('shortTerm');
      expect(result).toHaveProperty('longTerm');
      expect(result).toHaveProperty('priority');
      expect(Array.isArray(result.immediate)).toBe(true);
    });
  });

  describe('extractDocumentStructure', () => {
    it('should extract document structure from OCR results', async () => {
      const analysis = {
        ocrResults: { text: 'Title\n\nSection 1\nContent here\n\nSection 2\nMore content' }
      };

      const result = await visionService.extractDocumentStructure(analysis);

      expect(result).toHaveProperty('sections');
      expect(result).toHaveProperty('headings');
      expect(result).toHaveProperty('lists');
      expect(result).toHaveProperty('tables');
      expect(result).toHaveProperty('keyPoints');
      expect(Array.isArray(result.sections)).toBe(true);
    });
  });

  describe('generateDocumentSummary', () => {
    it('should generate summary from document text', async () => {
      const text = 'This is a long document with multiple paragraphs and sections. It contains important information about various topics.';

      const result = await visionService.generateDocumentSummary(text);

      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle short text', async () => {
      const text = 'Short text';

      const result = await visionService.generateDocumentSummary(text);

      expect(result).toBe('Document too short for meaningful summary');
    });
  });

  describe('parseObjectDetection', () => {
    it('should parse object detection results', () => {
      const text = '1. Car: 0.9, center\n2. Person: 0.8, left\n3. Building: 0.7, right';

      const result = visionService.parseObjectDetection(text);

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(3);
      expect(result[0]).toHaveProperty('name');
      expect(result[0]).toHaveProperty('confidence');
      expect(result[0]).toHaveProperty('location');
    });

    it('should handle empty or invalid text', () => {
      const text = '';

      const result = visionService.parseObjectDetection(text);

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(0);
    });
  });

  describe('storeImageAnalysis', () => {
    it('should store image analysis results', async () => {
      const userId = 'test-user-123';
      const imageBuffer = Buffer.from('mock-image-data');
      const analysis = {
        analysisType: 'general',
        visionAnalysis: { description: 'Test image' },
        ocrResults: { text: 'Test text' },
        objectDetection: { objects: [] }
      };

      await expect(visionService.storeImageAnalysis(userId, imageBuffer, analysis))
        .resolves.not.toThrow();
    });
  });
});
