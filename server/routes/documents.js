const express = require('express');
const router = express.Router();
const { documentService } = require('../services/documentService');
const auth = require('../middleware/auth');
const multer = require('multer');
const logger = require('../utils/logger');

// Configure multer for document uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'text/markdown'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type'), false);
    }
  }
});

// Process document
router.post('/process', auth, upload.single('document'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { 
      generateSummary = 'true',
      generateQuiz = 'false',
      extractKeyPoints = 'true',
      analyzeSentiment = 'false',
      generateQnA = 'false'
    } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'Document file is required' });
    }

    const options = {
      generateSummary: generateSummary === 'true',
      generateQuiz: generateQuiz === 'true',
      extractKeyPoints: extractKeyPoints === 'true',
      analyzeSentiment: analyzeSentiment === 'true',
      generateQnA: generateQnA === 'true'
    };

    const result = await documentService.processDocument(
      req.file.buffer,
      req.file.originalname,
      userId,
      options
    );

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Document processing error:', error);
    res.status(500).json({ 
      error: 'Failed to process document',
      message: error.message || 'I apologize, but I had trouble processing the document. Please try again.'
    });
  }
});

// Get document by ID
router.get('/:documentId', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { documentId } = req.params;

    const document = await documentService.getDocument(documentId, userId);

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.json({
      success: true,
      document,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Get document error:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve document',
      message: 'I apologize, but I had trouble retrieving the document. Please try again.'
    });
  }
});

// List user documents
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0, fileType } = req.query;

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset),
      fileType: fileType || null
    };

    const result = await documentService.listUserDocuments(userId, options);

    res.json({
      success: true,
      ...result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('List documents error:', error);
    res.status(500).json({ 
      error: 'Failed to list documents',
      message: 'I apologize, but I had trouble retrieving your documents. Please try again.'
    });
  }
});

// Delete document
router.delete('/:documentId', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { documentId } = req.params;

    const result = await documentService.deleteDocument(documentId, userId);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Delete document error:', error);
    res.status(500).json({ 
      error: 'Failed to delete document',
      message: 'I apologize, but I had trouble deleting the document. Please try again.'
    });
  }
});

// Compare documents
router.post('/compare', auth, async (req, res) => {
  try {
    const { doc1Text, doc2Text } = req.body;

    if (!doc1Text || !doc2Text) {
      return res.status(400).json({ error: 'Both document texts are required' });
    }

    const result = await documentService.compareDocuments(doc1Text, doc2Text);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Document comparison error:', error);
    res.status(500).json({ 
      error: 'Failed to compare documents',
      message: 'I apologize, but I had trouble comparing the documents. Please try again.'
    });
  }
});

// Search in document
router.post('/search', auth, async (req, res) => {
  try {
    const { text, query } = req.body;

    if (!text || !query) {
      return res.status(400).json({ error: 'Document text and search query are required' });
    }

    const result = await documentService.searchInDocument(text, query);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Document search error:', error);
    res.status(500).json({ 
      error: 'Failed to search document',
      message: 'I apologize, but I had trouble searching the document. Please try again.'
    });
  }
});

// Summarize text
router.post('/summarize', auth, async (req, res) => {
  try {
    const { text, context } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }

    // Use document service to generate summary
    const result = await documentService.generateSummary(text);

    res.json({
      success: true,
      summary: result.summary,
      confidence: result.confidence,
      wordCount: result.wordCount,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Text summarization error:', error);
    res.status(500).json({ 
      error: 'Failed to summarize text',
      message: 'I apologize, but I had trouble summarizing the text. Please try again.'
    });
  }
});

module.exports = router;
