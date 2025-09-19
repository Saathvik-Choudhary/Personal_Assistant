const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const logger = require('../utils/logger');

// Get user profile
router.get('/profile', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // This would typically fetch from database
    const userProfile = {
      id: userId,
      name: 'User',
      email: req.user.email,
      preferences: {},
      createdAt: new Date(),
      lastActive: new Date()
    };

    res.json({
      success: true,
      user: userProfile,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Get user profile error:', error);
    res.status(500).json({ error: 'Failed to get user profile' });
  }
});

// Update user profile
router.put('/profile', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, preferences } = req.body;

    // This would typically update in database
    const updatedProfile = {
      id: userId,
      name: name || 'User',
      email: req.user.email,
      preferences: preferences || {},
      updatedAt: new Date()
    };

    res.json({
      success: true,
      user: updatedProfile,
      message: 'Profile updated successfully',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Update user profile error:', error);
    res.status(500).json({ error: 'Failed to update user profile' });
  }
});

module.exports = router;
