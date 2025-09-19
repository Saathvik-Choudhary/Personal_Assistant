const express = require('express');
const router = express.Router();
const { proactiveService } = require('../services/proactiveService');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');

// Get proactive suggestions
router.get('/suggestions', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { context } = req.query;

    const contextData = context ? JSON.parse(context) : {};
    const suggestions = await proactiveService.generateProactiveSuggestions(userId, contextData);

    res.json({
      success: true,
      suggestions,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Proactive suggestions error:', error);
    res.status(500).json({ 
      error: 'Failed to generate proactive suggestions',
      message: 'I apologize, but I had trouble generating suggestions. Please try again.'
    });
  }
});

// Learn from user feedback
router.post('/feedback', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { suggestionId, feedback } = req.body;

    if (!suggestionId || !feedback) {
      return res.status(400).json({ error: 'Suggestion ID and feedback are required' });
    }

    await proactiveService.learnFromFeedback(userId, suggestionId, feedback);

    res.json({
      success: true,
      message: 'Feedback recorded successfully',
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Feedback learning error:', error);
    res.status(500).json({ 
      error: 'Failed to process feedback',
      message: 'I apologize, but I had trouble processing your feedback. Please try again.'
    });
  }
});

// Predict user needs
router.post('/predict', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { timeHorizon = '24h' } = req.body;

    const predictions = await proactiveService.predictUserNeeds(userId, timeHorizon);

    res.json({
      success: true,
      predictions,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('User needs prediction error:', error);
    res.status(500).json({ 
      error: 'Failed to predict user needs',
      message: 'I apologize, but I had trouble predicting your needs. Please try again.'
    });
  }
});

// Get daily insights
router.get('/insights/daily', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { date } = req.query;

    // This would generate daily insights based on user activity
    const insights = {
      productivity: {
        tasksCompleted: 5,
        timeSpent: '3h 45m',
        efficiency: 0.85
      },
      patterns: [
        'Most productive between 9-11 AM',
        'Prefers to schedule meetings in the afternoon',
        'Tends to create tasks on Monday mornings'
      ],
      recommendations: [
        'Consider scheduling important tasks during your peak hours (9-11 AM)',
        'You might benefit from a 15-minute break every 2 hours',
        'Your email response time has improved by 20% this week'
      ],
      trends: {
        taskCompletion: '+15%',
        meetingEfficiency: '+8%',
        communicationResponse: '+20%'
      }
    };

    res.json({
      success: true,
      insights,
      date: date || new Date().toISOString().split('T')[0],
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Daily insights error:', error);
    res.status(500).json({ 
      error: 'Failed to generate daily insights',
      message: 'I apologize, but I had trouble generating daily insights. Please try again.'
    });
  }
});

// Get weekly insights
router.get('/insights/weekly', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { week } = req.query;

    // This would generate weekly insights based on user activity
    const insights = {
      summary: 'Productive week with good task completion rates',
      productivity: {
        tasksCompleted: 28,
        totalTimeSpent: '18h 30m',
        averageEfficiency: 0.82
      },
      patterns: [
        'Most productive on Tuesdays and Wednesdays',
        'Prefers to handle emails in the morning',
        'Creates most tasks on Monday mornings'
      ],
      achievements: [
        'Completed 5 more tasks than last week',
        'Improved meeting efficiency by 12%',
        'Reduced email response time by 25%'
      ],
      recommendations: [
        'Consider scheduling complex tasks on Tuesdays and Wednesdays',
        'Your morning email routine is working well - keep it up',
        'Try to batch similar tasks together for better efficiency'
      ],
      trends: {
        taskCompletion: '+18%',
        meetingEfficiency: '+12%',
        communicationResponse: '+25%',
        overallProductivity: '+15%'
      }
    };

    res.json({
      success: true,
      insights,
      week: week || new Date().toISOString().split('T')[0],
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Weekly insights error:', error);
    res.status(500).json({ 
      error: 'Failed to generate weekly insights',
      message: 'I apologize, but I had trouble generating weekly insights. Please try again.'
    });
  }
});

// Get monthly insights
router.get('/insights/monthly', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { month } = req.query;

    // This would generate monthly insights based on user activity
    const insights = {
      summary: 'Excellent month with significant productivity improvements',
      productivity: {
        tasksCompleted: 120,
        totalTimeSpent: '78h 15m',
        averageEfficiency: 0.85
      },
      patterns: [
        'Most productive during the second and third weeks of the month',
        'Prefers to schedule important meetings on Tuesdays',
        'Creates most tasks on Monday mornings'
      ],
      achievements: [
        'Completed 25% more tasks than last month',
        'Improved meeting efficiency by 20%',
        'Reduced email response time by 30%',
        'Maintained consistent productivity throughout the month'
      ],
      recommendations: [
        'Your Tuesday meeting schedule is optimal - continue this pattern',
        'Consider implementing a weekly review process',
        'Your morning task creation habit is very effective'
      ],
      trends: {
        taskCompletion: '+25%',
        meetingEfficiency: '+20%',
        communicationResponse: '+30%',
        overallProductivity: '+22%'
      },
      goals: {
        nextMonth: [
          'Maintain current productivity levels',
          'Focus on improving task prioritization',
          'Continue optimizing meeting efficiency'
        ]
      }
    };

    res.json({
      success: true,
      insights,
      month: month || new Date().toISOString().split('T')[0],
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Monthly insights error:', error);
    res.status(500).json({ 
      error: 'Failed to generate monthly insights',
      message: 'I apologize, but I had trouble generating monthly insights. Please try again.'
    });
  }
});

// Get contextual suggestions based on current activity
router.post('/contextual', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { 
      currentActivity,
      location,
      timeOfDay,
      device,
      context
    } = req.body;

    const contextualData = {
      currentActivity,
      location,
      timeOfDay,
      device,
      ...context
    };

    const suggestions = await proactiveService.generateProactiveSuggestions(userId, contextualData);

    res.json({
      success: true,
      suggestions,
      context: contextualData,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Contextual suggestions error:', error);
    res.status(500).json({ 
      error: 'Failed to generate contextual suggestions',
      message: 'I apologize, but I had trouble generating contextual suggestions. Please try again.'
    });
  }
});

// Get productivity recommendations
router.get('/productivity', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { timeframe = 'week' } = req.query;

    // This would analyze user productivity patterns and provide recommendations
    const recommendations = {
      timeframe,
      currentScore: 0.82,
      recommendations: [
        {
          category: 'Time Management',
          suggestion: 'Consider using the Pomodoro Technique for focused work sessions',
          impact: 'high',
          effort: 'low'
        },
        {
          category: 'Task Organization',
          suggestion: 'Group similar tasks together to reduce context switching',
          impact: 'medium',
          effort: 'low'
        },
        {
          category: 'Communication',
          suggestion: 'Set specific times for checking and responding to emails',
          impact: 'medium',
          effort: 'medium'
        }
      ],
      trends: {
        productivity: '+15%',
        efficiency: '+12%',
        satisfaction: '+8%'
      }
    };

    res.json({
      success: true,
      recommendations,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Productivity recommendations error:', error);
    res.status(500).json({ 
      error: 'Failed to generate productivity recommendations',
      message: 'I apologize, but I had trouble generating productivity recommendations. Please try again.'
    });
  }
});

module.exports = router;
