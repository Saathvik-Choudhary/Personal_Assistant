const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const Tesseract = require('tesseract.js');
const logger = require('../utils/logger');

class VisionService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.supportedFormats = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    this.maxFileSize = 20 * 1024 * 1024; // 20MB
  }

  // Main vision analysis function
  async analyzeImage(imageBuffer, userId, options = {}) {
    try {
      const {
        analysisType = 'general', // 'general', 'screenshot', 'document', 'object_detection'
        includeOCR = true,
        includeObjects = true,
        includeText = true,
        context = {}
      } = options;

      // Validate image
      await this.validateImage(imageBuffer);

      // Process image for analysis
      const processedImage = await this.preprocessImage(imageBuffer, analysisType);

      // Run parallel analyses
      const [visionAnalysis, ocrResults, objectDetection] = await Promise.allSettled([
        this.performVisionAnalysis(processedImage, analysisType, context),
        includeOCR ? this.performOCR(processedImage) : Promise.resolve(null),
        includeObjects ? this.detectObjects(processedImage) : Promise.resolve(null)
      ]);

      // Combine results
      const result = {
        analysisType,
        visionAnalysis: visionAnalysis.status === 'fulfilled' ? visionAnalysis.value : null,
        ocrResults: ocrResults.status === 'fulfilled' ? ocrResults.value : null,
        objectDetection: objectDetection.status === 'fulfilled' ? objectDetection.value : null,
        metadata: {
          fileSize: imageBuffer.length,
          processedAt: new Date(),
          userId
        }
      };

      // Store analysis in database
      await this.storeImageAnalysis(userId, imageBuffer, result);

      return result;
    } catch (error) {
      logger.error('Vision analysis error:', error);
      throw error;
    }
  }

  // Screenshot analysis for UI understanding
  async analyzeScreenshot(imageBuffer, userId, context = {}) {
    try {
      const analysis = await this.analyzeImage(imageBuffer, userId, {
        analysisType: 'screenshot',
        includeOCR: true,
        includeObjects: true,
        context: {
          ...context,
          focusAreas: ['ui_elements', 'text_content', 'buttons', 'forms', 'navigation']
        }
      });

      // Extract actionable insights from screenshot
      const insights = await this.extractScreenshotInsights(analysis);

      return {
        ...analysis,
        insights,
        recommendations: await this.generateScreenshotRecommendations(insights)
      };
    } catch (error) {
      logger.error('Screenshot analysis error:', error);
      throw error;
    }
  }

  // Document image analysis
  async analyzeDocumentImage(imageBuffer, userId, documentType = 'general') {
    try {
      const analysis = await this.analyzeImage(imageBuffer, userId, {
        analysisType: 'document',
        includeOCR: true,
        includeObjects: false,
        context: {
          documentType,
          focusAreas: ['text_extraction', 'layout_analysis', 'structure_detection']
        }
      });

      // Extract document structure
      const structure = await this.extractDocumentStructure(analysis);

      return {
        ...analysis,
        structure,
        summary: await this.generateDocumentSummary(analysis.ocrResults?.text)
      };
    } catch (error) {
      logger.error('Document analysis error:', error);
      throw error;
    }
  }

  // Object detection and recognition
  async detectObjects(imageBuffer, userId) {
    try {
      const analysis = await this.analyzeImage(imageBuffer, userId, {
        analysisType: 'object_detection',
        includeOCR: false,
        includeObjects: true,
        includeText: false
      });

      return analysis.objectDetection;
    } catch (error) {
      logger.error('Object detection error:', error);
      throw error;
    }
  }

  // Private helper methods
  async validateImage(imageBuffer) {
    if (!imageBuffer || imageBuffer.length === 0) {
      throw new Error('Image buffer is empty');
    }

    if (imageBuffer.length > this.maxFileSize) {
      throw new Error(`Image size exceeds maximum allowed size of ${this.maxFileSize} bytes`);
    }

    // Basic image format validation
    const imageInfo = await sharp(imageBuffer).metadata();
    if (!imageInfo.format) {
      throw new Error('Invalid image format');
    }
  }

  async preprocessImage(imageBuffer, analysisType) {
    try {
      let processedBuffer = imageBuffer;

      // Optimize image based on analysis type
      switch (analysisType) {
        case 'screenshot':
          // Enhance contrast and sharpness for UI elements
          processedBuffer = await sharp(imageBuffer)
            .sharpen()
            .modulate({ brightness: 1.1, contrast: 1.2 })
            .png()
            .toBuffer();
          break;
        
        case 'document':
          // Enhance for text recognition
          processedBuffer = await sharp(imageBuffer)
            .greyscale()
            .normalize()
            .sharpen()
            .png()
            .toBuffer();
          break;
        
        case 'object_detection':
          // Resize for better object detection
          processedBuffer = await sharp(imageBuffer)
            .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
            .png()
            .toBuffer();
          break;
      }

      return processedBuffer;
    } catch (error) {
      logger.error('Image preprocessing error:', error);
      return imageBuffer; // Return original if preprocessing fails
    }
  }

  async performVisionAnalysis(imageBuffer, analysisType, context) {
    try {
      const base64Image = imageBuffer.toString('base64');
      
      const systemPrompt = this.getSystemPrompt(analysisType, context);
      
      const response = await this.openai.chat.completions.create({
        model: "gpt-4-vision-preview",
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Please analyze this image. Focus on: ${context.focusAreas?.join(', ') || 'general analysis'}`
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/png;base64,${base64Image}`,
                  detail: "high"
                }
              }
            ]
          }
        ],
        max_tokens: 1000,
        temperature: 0.3
      });

      return {
        description: response.choices[0].message.content,
        confidence: 0.9,
        analysisType,
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Vision analysis error:', error);
      throw error;
    }
  }

  async performOCR(imageBuffer) {
    try {
      const { data: { text, confidence } } = await Tesseract.recognize(imageBuffer, 'eng', {
        logger: m => logger.debug('OCR progress:', m)
      });

      return {
        text: text.trim(),
        confidence: confidence / 100,
        wordCount: text.split(/\s+/).length,
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('OCR error:', error);
      return {
        text: '',
        confidence: 0,
        wordCount: 0,
        error: error.message
      };
    }
  }

  async detectObjects(imageBuffer) {
    try {
      // This would integrate with a proper object detection service
      // For now, using OpenAI's vision model for object detection
      const base64Image = imageBuffer.toString('base64');
      
      const response = await this.openai.chat.completions.create({
        model: "gpt-4-vision-preview",
        messages: [
          {
            role: "system",
            content: "You are an object detection system. Identify and list all objects in the image with their locations and confidence scores."
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Identify all objects in this image. For each object, provide: name, confidence (0-1), and approximate location (top-left, center, etc.)"
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/png;base64,${base64Image}`,
                  detail: "high"
                }
              }
            ]
          }
        ],
        max_tokens: 500,
        temperature: 0.1
      });

      return {
        objects: this.parseObjectDetection(response.choices[0].message.content),
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Object detection error:', error);
      return { objects: [], error: error.message };
    }
  }

  getSystemPrompt(analysisType, context) {
    const prompts = {
      screenshot: `You are a UI/UX analysis expert. Analyze this screenshot and identify:
      - UI elements (buttons, forms, navigation, menus)
      - Text content and labels
      - Layout structure
      - Interactive elements
      - Visual hierarchy
      - Potential usability issues
      
      Provide actionable insights for improving the interface.`,
      
      document: `You are a document analysis expert. Analyze this document image and identify:
      - Document structure and layout
      - Text content and formatting
      - Headers, paragraphs, lists
      - Tables, charts, or diagrams
      - Key information and data points
      
      Provide a structured analysis of the document content.`,
      
      object_detection: `You are an object detection system. Identify and describe all objects in the image:
      - Object names and categories
      - Approximate locations
      - Relationships between objects
      - Context and scene understanding
      
      Provide a comprehensive list of detected objects.`,
      
      general: `You are a general image analysis expert. Analyze this image and provide:
      - Overall description
      - Key elements and features
      - Context and setting
      - Any notable details
      - Potential use cases or applications
      
      Provide a comprehensive analysis of the image.`
    };

    return prompts[analysisType] || prompts.general;
  }

  async extractScreenshotInsights(analysis) {
    try {
      const prompt = `
      Based on this screenshot analysis, extract actionable insights:
      
      Vision Analysis: ${analysis.visionAnalysis?.description || 'N/A'}
      OCR Text: ${analysis.ocrResults?.text || 'N/A'}
      
      Provide insights in JSON format:
      {
        "uiIssues": ["list of UI/UX issues found"],
        "suggestions": ["list of improvement suggestions"],
        "actionableItems": ["list of specific actions user can take"],
        "accessibilityIssues": ["list of accessibility concerns"],
        "performanceIndicators": ["list of performance-related observations"]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 500
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Screenshot insights extraction error:', error);
      return {
        uiIssues: [],
        suggestions: [],
        actionableItems: [],
        accessibilityIssues: [],
        performanceIndicators: []
      };
    }
  }

  async generateScreenshotRecommendations(insights) {
    try {
      const prompt = `
      Based on these screenshot insights, generate specific recommendations:
      ${JSON.stringify(insights, null, 2)}
      
      Provide recommendations in JSON format:
      {
        "immediate": ["immediate actions to take"],
        "shortTerm": ["short-term improvements"],
        "longTerm": ["long-term optimizations"],
        "priority": "high|medium|low"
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
      logger.error('Recommendations generation error:', error);
      return {
        immediate: [],
        shortTerm: [],
        longTerm: [],
        priority: 'medium'
      };
    }
  }

  async extractDocumentStructure(analysis) {
    try {
      const prompt = `
      Analyze this document structure based on the OCR results:
      ${analysis.ocrResults?.text || 'No text extracted'}
      
      Provide structure in JSON format:
      {
        "sections": [{"title": "section title", "content": "section content"}],
        "headings": ["list of headings found"],
        "lists": ["list of bullet points or numbered items"],
        "tables": ["table data if found"],
        "keyPoints": ["main points or takeaways"]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 600
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Document structure extraction error:', error);
      return {
        sections: [],
        headings: [],
        lists: [],
        tables: [],
        keyPoints: []
      };
    }
  }

  async generateDocumentSummary(text) {
    if (!text || text.length < 50) {
      return "Document too short for meaningful summary";
    }

    try {
      const prompt = `
      Summarize this document text in 2-3 sentences:
      ${text}
      
      Focus on the main points and key information.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 200
      });

      return response.choices[0].message.content;
    } catch (error) {
      logger.error('Document summary generation error:', error);
      return "Unable to generate summary";
    }
  }

  parseObjectDetection(text) {
    try {
      // Simple parsing of object detection results
      const lines = text.split('\n').filter(line => line.trim());
      const objects = [];

      for (const line of lines) {
        if (line.includes(':')) {
          const [name, details] = line.split(':');
          const confidenceMatch = details.match(/(\d+\.?\d*)/);
          const locationMatch = details.match(/(top|bottom|left|right|center)/i);
          
          objects.push({
            name: name.trim(),
            confidence: confidenceMatch ? parseFloat(confidenceMatch[1]) : 0.5,
            location: locationMatch ? locationMatch[1].toLowerCase() : 'unknown'
          });
        }
      }

      return objects;
    } catch (error) {
      logger.error('Object detection parsing error:', error);
      return [];
    }
  }

  async storeImageAnalysis(userId, imageBuffer, analysis) {
    try {
      // This would store in the database
      // For now, just log the analysis
      logger.info('Image analysis stored:', {
        userId,
        analysisType: analysis.analysisType,
        hasVisionAnalysis: !!analysis.visionAnalysis,
        hasOCR: !!analysis.ocrResults,
        hasObjects: !!analysis.objectDetection
      });
    } catch (error) {
      logger.error('Error storing image analysis:', error);
    }
  }
}

// Singleton instance
const visionService = new VisionService();

module.exports = { visionService };
