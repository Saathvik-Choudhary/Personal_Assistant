const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const logger = require('../utils/logger');

// Get all tasks
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // This would typically fetch from database
    const tasks = [
      {
        id: '1',
        title: 'Review quarterly report',
        description: 'Review and provide feedback on Q4 report',
        status: 'pending',
        priority: 'high',
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    res.json({
      success: true,
      tasks,
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Get tasks error:', error);
    res.status(500).json({ error: 'Failed to get tasks' });
  }
});

// Create new task
router.post('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { title, description, priority = 'medium', dueDate } = req.body;

    if (!title || title.trim().length === 0) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    // This would typically save to database
    const newTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      title,
      description: description || '',
      status: 'pending',
      priority,
      dueDate: dueDate ? new Date(dueDate) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    res.json({
      success: true,
      task: newTask,
      message: 'Task created successfully',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Create task error:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// Update task
router.put('/:id', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const taskId = req.params.id;
    const { title, description, status, priority, dueDate } = req.body;

    // This would typically update in database
    const updatedTask = {
      id: taskId,
      title: title || 'Updated Task',
      description: description || '',
      status: status || 'pending',
      priority: priority || 'medium',
      dueDate: dueDate ? new Date(dueDate) : null,
      updatedAt: new Date()
    };

    res.json({
      success: true,
      task: updatedTask,
      message: 'Task updated successfully',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Update task error:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// Delete task
router.delete('/:id', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const taskId = req.params.id;

    // This would typically delete from database
    res.json({
      success: true,
      message: 'Task deleted successfully',
      timestamp: new Date()
    });

  } catch (error) {
    logger.error('Delete task error:', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

module.exports = router;
