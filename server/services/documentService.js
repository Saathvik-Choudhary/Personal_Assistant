const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const multer = require('multer');
const logger = require('../utils/logger');

class DocumentService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.supportedFormats = {
      'application/pdf': 'pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
      'application/msword': 'doc',
      'text/plain': 'txt',
      'text/markdown': 'md'
    };
    this.maxFileSize = 50 * 1024 * 1024; // 50MB
  }

  // Main document processing function
  async processDocument(fileBuffer, filename, userId, options = {}) {
    try {
      const {
        generateSummary = true,
        generateQuiz = false,
        extractKeyPoints = true,
        analyzeSentiment = false,
        generateQnA = false
      } = options;

      // Detect file type
      const fileType = this.detectFileType(filename);
      if (!fileType) {
        throw new Error('Unsupported file format');
      }

      // Extract text content
      const extractedText = await this.extractText(fileBuffer, fileType);
      if (!extractedText || extractedText.length < 50) {
        throw new Error('Document too short or no text extracted');
      }

      // Store document in database
      const documentId = await this.storeDocument(userId, filename, fileType, fileBuffer, extractedText);

      // Process document in parallel
      const [summary, keyPoints, quiz, qna, sentiment] = await Promise.allSettled([
        generateSummary ? this.generateSummary(extractedText) : Promise.resolve(null),
        extractKeyPoints ? this.extractKeyPoints(extractedText) : Promise.resolve(null),
        generateQuiz ? this.generateQuiz(extractedText) : Promise.resolve(null),
        generateQnA ? this.generateQnA(extractedText) : Promise.resolve(null),
        analyzeSentiment ? this.analyzeSentiment(extractedText) : Promise.resolve(null)
      ]);

      // Store analysis results
      const analysisResults = {
        summary: summary.status === 'fulfilled' ? summary.value : null,
        keyPoints: keyPoints.status === 'fulfilled' ? keyPoints.value : null,
        quiz: quiz.status === 'fulfilled' ? quiz.value : null,
        qna: qna.status === 'fulfilled' ? qna.value : null,
        sentiment: sentiment.status === 'fulfilled' ? sentiment.value : null
      };

      await this.storeAnalysisResults(documentId, analysisResults);

      return {
        documentId,
        extractedText,
        analysisResults,
        metadata: {
          filename,
          fileType,
          wordCount: extractedText.split(/\s+/).length,
          characterCount: extractedText.length,
          processedAt: new Date()
        }
      };
    } catch (error) {
      logger.error('Document processing error:', error);
      throw error;
    }
  }

  // Extract text from different file formats
  async extractText(fileBuffer, fileType) {
    try {
      switch (fileType) {
        case 'pdf':
          return await this.extractFromPDF(fileBuffer);
        case 'docx':
          return await this.extractFromDOCX(fileBuffer);
        case 'doc':
          return await this.extractFromDOC(fileBuffer);
        case 'txt':
        case 'md':
          return fileBuffer.toString('utf-8');
        default:
          throw new Error(`Unsupported file type: ${fileType}`);
      }
    } catch (error) {
      logger.error('Text extraction error:', error);
      throw error;
    }
  }

  async extractFromPDF(fileBuffer) {
    try {
      const data = await pdf(fileBuffer);
      return data.text;
    } catch (error) {
      logger.error('PDF extraction error:', error);
      throw new Error('Failed to extract text from PDF');
    }
  }

  async extractFromDOCX(fileBuffer) {
    try {
      const result = await mammoth.extractRawText({ buffer: fileBuffer });
      return result.value;
    } catch (error) {
      logger.error('DOCX extraction error:', error);
      throw new Error('Failed to extract text from DOCX');
    }
  }

  async extractFromDOC(fileBuffer) {
    try {
      // For .doc files, we'll use mammoth as well
      const result = await mammoth.extractRawText({ buffer: fileBuffer });
      return result.value;
    } catch (error) {
      logger.error('DOC extraction error:', error);
      throw new Error('Failed to extract text from DOC');
    }
  }

  // Generate document summary
  async generateSummary(text) {
    try {
      const prompt = `
      Summarize this document in 2-3 paragraphs. Focus on:
      - Main topic and purpose
      - Key findings or conclusions
      - Important details and data points
      
      Document text:
      ${text.substring(0, 4000)} ${text.length > 4000 ? '...' : ''}
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 500
      });

      return {
        summary: response.choices[0].message.content,
        confidence: 0.9,
        wordCount: response.choices[0].message.content.split(/\s+/).length
      };
    } catch (error) {
      logger.error('Summary generation error:', error);
      return {
        summary: "Unable to generate summary",
        confidence: 0,
        wordCount: 0,
        error: error.message
      };
    }
  }

  // Extract key points from document
  async extractKeyPoints(text) {
    try {
      const prompt = `
      Extract the key points from this document. Provide them as a numbered list:
      
      Document text:
      ${text.substring(0, 4000)} ${text.length > 4000 ? '...' : ''}
      
      Return only the key points, one per line, numbered.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 600
      });

      const keyPoints = response.choices[0].message.content
        .split('\n')
        .filter(line => line.trim())
        .map(line => line.replace(/^\d+\.\s*/, '').trim());

      return {
        keyPoints,
        count: keyPoints.length,
        confidence: 0.9
      };
    } catch (error) {
      logger.error('Key points extraction error:', error);
      return {
        keyPoints: [],
        count: 0,
        confidence: 0,
        error: error.message
      };
    }
  }

  // Generate quiz from document
  async generateQuiz(text) {
    try {
      const prompt = `
      Create a quiz based on this document. Generate 5 questions with multiple choice answers.
      
      Document text:
      ${text.substring(0, 4000)} ${text.length > 4000 ? '...' : ''}
      
      Return in JSON format:
      {
        "questions": [
          {
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct": "A",
            "explanation": "Why this is correct"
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

      const quizData = JSON.parse(response.choices[0].message.content);
      return {
        questions: quizData.questions,
        totalQuestions: quizData.questions.length,
        difficulty: 'medium',
        estimatedTime: quizData.questions.length * 2 // 2 minutes per question
      };
    } catch (error) {
      logger.error('Quiz generation error:', error);
      return {
        questions: [],
        totalQuestions: 0,
        difficulty: 'medium',
        estimatedTime: 0,
        error: error.message
      };
    }
  }

  // Generate Q&A from document
  async generateQnA(text) {
    try {
      const prompt = `
      Generate 5 common questions and answers based on this document:
      
      Document text:
      ${text.substring(0, 4000)} ${text.length > 4000 ? '...' : ''}
      
      Return in JSON format:
      {
        "qa": [
          {
            "question": "Question text",
            "answer": "Detailed answer",
            "category": "topic category"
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

      const qaData = JSON.parse(response.choices[0].message.content);
      return {
        qa: qaData.qa,
        totalQuestions: qaData.qa.length,
        categories: [...new Set(qaData.qa.map(item => item.category))]
      };
    } catch (error) {
      logger.error('Q&A generation error:', error);
      return {
        qa: [],
        totalQuestions: 0,
        categories: [],
        error: error.message
      };
    }
  }

  // Analyze document sentiment
  async analyzeSentiment(text) {
    try {
      const prompt = `
      Analyze the sentiment and tone of this document:
      
      Document text:
      ${text.substring(0, 2000)} ${text.length > 2000 ? '...' : ''}
      
      Return in JSON format:
      {
        "overallSentiment": "positive|negative|neutral",
        "confidence": 0.0-1.0,
        "tone": "professional|casual|academic|technical",
        "emotions": ["emotion1", "emotion2"],
        "summary": "Brief description of sentiment"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 300
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Sentiment analysis error:', error);
      return {
        overallSentiment: 'neutral',
        confidence: 0,
        tone: 'unknown',
        emotions: [],
        summary: 'Unable to analyze sentiment',
        error: error.message
      };
    }
  }

  // Document comparison
  async compareDocuments(doc1Text, doc2Text) {
    try {
      const prompt = `
      Compare these two documents and provide a detailed comparison:
      
      Document 1:
      ${doc1Text.substring(0, 2000)} ${doc1Text.length > 2000 ? '...' : ''}
      
      Document 2:
      ${doc2Text.substring(0, 2000)} ${doc2Text.length > 2000 ? '...' : ''}
      
      Return in JSON format:
      {
        "similarities": ["similarity1", "similarity2"],
        "differences": ["difference1", "difference2"],
        "keyInsights": ["insight1", "insight2"],
        "recommendations": ["recommendation1", "recommendation2"]
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 600
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Document comparison error:', error);
      return {
        similarities: [],
        differences: [],
        keyInsights: [],
        recommendations: [],
        error: error.message
      };
    }
  }

  // Document search within text
  async searchInDocument(text, query) {
    try {
      const prompt = `
      Search for information related to "${query}" in this document:
      
      Document text:
      ${text}
      
      Return in JSON format:
      {
        "matches": [
          {
            "text": "relevant text excerpt",
            "context": "surrounding context",
            "relevance": 0.0-1.0
          }
        ],
        "summary": "Summary of findings"
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: 500
      });

      return JSON.parse(response.choices[0].message.content);
    } catch (error) {
      logger.error('Document search error:', error);
      return {
        matches: [],
        summary: 'Search failed',
        error: error.message
      };
    }
  }

  // Helper methods
  detectFileType(filename) {
    const extension = path.extname(filename).toLowerCase();
    const mimeTypes = {
      '.pdf': 'pdf',
      '.docx': 'docx',
      '.doc': 'doc',
      '.txt': 'txt',
      '.md': 'md'
    };
    return mimeTypes[extension] || null;
  }

  async storeDocument(userId, filename, fileType, fileBuffer, extractedText) {
    try {
      // This would store in the database
      // For now, just return a mock ID
      const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      logger.info('Document stored:', {
        documentId,
        userId,
        filename,
        fileType,
        textLength: extractedText.length
      });

      return documentId;
    } catch (error) {
      logger.error('Error storing document:', error);
      throw error;
    }
  }

  async storeAnalysisResults(documentId, analysisResults) {
    try {
      // This would store analysis results in the database
      logger.info('Analysis results stored:', {
        documentId,
        hasSummary: !!analysisResults.summary,
        hasKeyPoints: !!analysisResults.keyPoints,
        hasQuiz: !!analysisResults.quiz,
        hasQnA: !!analysisResults.qna,
        hasSentiment: !!analysisResults.sentiment
      });
    } catch (error) {
      logger.error('Error storing analysis results:', error);
    }
  }

  // Get document by ID
  async getDocument(documentId, userId) {
    try {
      // This would fetch from database
      // For now, return mock data
      return {
        id: documentId,
        userId,
        filename: 'sample.pdf',
        fileType: 'pdf',
        extractedText: 'Sample document text...',
        analysisResults: {},
        createdAt: new Date()
      };
    } catch (error) {
      logger.error('Error fetching document:', error);
      throw error;
    }
  }

  // List user documents
  async listUserDocuments(userId, options = {}) {
    try {
      const { limit = 20, offset = 0, fileType = null } = options;
      
      // This would fetch from database
      // For now, return mock data
      return {
        documents: [],
        total: 0,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error listing documents:', error);
      throw error;
    }
  }

  // Delete document
  async deleteDocument(documentId, userId) {
    try {
      // This would delete from database and storage
      logger.info('Document deleted:', { documentId, userId });
      return { success: true };
    } catch (error) {
      logger.error('Error deleting document:', error);
      throw error;
    }
  }
}

// Singleton instance
const documentService = new DocumentService();

module.exports = { documentService };
