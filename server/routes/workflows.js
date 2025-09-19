const express = require('express');
const router = express.Router();
const { workflowService } = require('../services/workflowService');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');

// Create workflow
router.post('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { description, name, triggerType, isActive } = req.body;

    if (!description) {
      return res.status(400).json({ error: 'Workflow description is required' });
    }

    const options = {
      name,
      triggerType: triggerType || 'manual',
      isActive: isActive !== false
    };

    const workflow = await workflowService.createWorkflow(userId, description, options);

    res.json({
      success: true,
      workflow,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Workflow creation error:', error);
    res.status(500).json({ 
      error: 'Failed to create workflow',
      message: error.message || 'I apologize, but I had trouble creating the workflow. Please try again.'
    });
  }
});

// Get user workflows
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0, isActive } = req.query;

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset),
      isActive: isActive ? isActive === 'true' : null
    };

    const result = await workflowService.getUserWorkflows(userId, options);

    res.json({
      success: true,
      ...result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Get workflows error:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve workflows',
      message: 'I apologize, but I had trouble retrieving your workflows. Please try again.'
    });
  }
});

// Get workflow by ID
router.get('/:workflowId', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { workflowId } = req.params;

    const workflow = await workflowService.getWorkflow(workflowId, userId);

    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    res.json({
      success: true,
      workflow,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Get workflow error:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve workflow',
      message: 'I apologize, but I had trouble retrieving the workflow. Please try again.'
    });
  }
});

// Execute workflow
router.post('/:workflowId/execute', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { workflowId } = req.params;
    const inputData = req.body;

    const result = await workflowService.executeWorkflow(workflowId, userId, inputData);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Workflow execution error:', error);
    res.status(500).json({ 
      error: 'Failed to execute workflow',
      message: error.message || 'I apologize, but I had trouble executing the workflow. Please try again.'
    });
  }
});

// Get workflow executions
router.get('/:workflowId/executions', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { workflowId } = req.params;
    const { limit = 20, offset = 0 } = req.query;

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset)
    };

    const result = await workflowService.getWorkflowExecutions(workflowId, userId, options);

    res.json({
      success: true,
      ...result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Get workflow executions error:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve workflow executions',
      message: 'I apologize, but I had trouble retrieving the workflow executions. Please try again.'
    });
  }
});

// Delete workflow
router.delete('/:workflowId', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { workflowId } = req.params;

    const result = await workflowService.deleteWorkflow(workflowId, userId);

    res.json({
      success: true,
      result,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Delete workflow error:', error);
    res.status(500).json({ 
      error: 'Failed to delete workflow',
      message: error.message || 'I apologize, but I had trouble deleting the workflow. Please try again.'
    });
  }
});

// Update workflow
router.put('/:workflowId', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { workflowId } = req.params;
    const { name, description, isActive, steps, triggerConfig } = req.body;

    // Get existing workflow
    const existingWorkflow = await workflowService.getWorkflow(workflowId, userId);
    
    if (!existingWorkflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }

    // Update workflow properties
    const updatedWorkflow = {
      ...existingWorkflow,
      name: name || existingWorkflow.name,
      description: description || existingWorkflow.description,
      isActive: isActive !== undefined ? isActive : existingWorkflow.isActive,
      steps: steps || existingWorkflow.steps,
      triggerConfig: triggerConfig || existingWorkflow.triggerConfig,
      updatedAt: new Date()
    };

    // Store updated workflow (mock implementation)
    logger.info('Workflow updated:', { workflowId, userId, updates: req.body });

    res.json({
      success: true,
      workflow: updatedWorkflow,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Update workflow error:', error);
    res.status(500).json({ 
      error: 'Failed to update workflow',
      message: error.message || 'I apologize, but I had trouble updating the workflow. Please try again.'
    });
  }
});

// Parse workflow description (utility endpoint)
router.post('/parse', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { description } = req.body;

    if (!description) {
      return res.status(400).json({ error: 'Workflow description is required' });
    }

    const workflowStructure = await workflowService.parseWorkflowDescription(description, userId);

    res.json({
      success: true,
      workflowStructure,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Parse workflow error:', error);
    res.status(500).json({ 
      error: 'Failed to parse workflow description',
      message: error.message || 'I apologize, but I had trouble parsing the workflow description. Please try again.'
    });
  }
});

module.exports = router;
