const express = require('express');
const router = express.Router();
const { visionService } = require('../services/visionService');
const auth = require('../middleware/auth');
const multer = require('multer');
const logger = require('../utils/logger');

// Configure multer for image uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024 // 20MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Analyze image
router.post('/analyze', auth, upload.single('image'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { analysisType, includeOCR, includeObjects, context } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'Image file is required' });
    }

    const options = {
      analysisType: analysisType || 'general',
      includeOCR: includeOCR !== 'false',
      includeObjects: includeObjects !== 'false',
      context: context ? JSON.parse(context) : {}
    };

    const result = await visionService.analyzeImage(req.file.buffer, userId, options);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Image analysis error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze image',
      message: 'I apologize, but I had trouble analyzing the image. Please try again.'
    });
  }
});

// Analyze screenshot
router.post('/screenshot', auth, upload.single('image'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { context } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'Screenshot file is required' });
    }

    const analysisContext = context ? JSON.parse(context) : {};
    const result = await visionService.analyzeScreenshot(req.file.buffer, userId, analysisContext);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Screenshot analysis error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze screenshot',
      message: 'I apologize, but I had trouble analyzing the screenshot. Please try again.'
    });
  }
});

// Analyze document image
router.post('/document', auth, upload.single('image'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { documentType } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'Document image file is required' });
    }

    const result = await visionService.analyzeDocumentImage(
      req.file.buffer, 
      userId, 
      documentType || 'general'
    );

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Document analysis error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze document',
      message: 'I apologize, but I had trouble analyzing the document. Please try again.'
    });
  }
});

// Detect objects in image
router.post('/objects', auth, upload.single('image'), async (req, res) => {
  try {
    const userId = req.user.id;

    if (!req.file) {
      return res.status(400).json({ error: 'Image file is required' });
    }

    const result = await visionService.detectObjects(req.file.buffer, userId);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Object detection error:', error);
    res.status(500).json({ 
      error: 'Failed to detect objects',
      message: 'I apologize, but I had trouble detecting objects in the image. Please try again.'
    });
  }
});

// Analyze page content (for browser extension)
router.post('/analyze-page', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { url, title, favicon, content } = req.body;

    // This would typically analyze the page content
    // For now, return a mock analysis
    const analysis = {
      keyPoints: [
        'Page contains important information',
        'Multiple sections with different topics',
        'Interactive elements present'
      ],
      summary: `Analysis of ${title || 'web page'}`,
      insights: {
        readability: 'good',
        structure: 'well-organized',
        accessibility: 'needs improvement'
      }
    };

    res.json({
      success: true,
      analysis,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Page analysis error:', error);
    res.status(500).json({ 
      error: 'Failed to analyze page',
      message: 'I apologize, but I had trouble analyzing the page. Please try again.'
    });
  }
});

module.exports = router;
