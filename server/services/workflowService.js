const OpenAI = require('openai');
const logger = require('../utils/logger');

class WorkflowService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.triggerTypes = {
      MANUAL: 'manual',
      SCHEDULED: 'scheduled',
      EVENT: 'event',
      VOICE: 'voice',
      EMAIL: 'email',
      CALENDAR: 'calendar',
      FILE: 'file'
    };
    this.actionTypes = {
      SEND_EMAIL: 'send_email',
      CREATE_TASK: 'create_task',
      SCHEDULE_EVENT: 'schedule_event',
      SEND_MESSAGE: 'send_message',
      PROCESS_FILE: 'process_file',
      GENERATE_REPORT: 'generate_report',
      UPDATE_STATUS: 'update_status',
      NOTIFY: 'notify',
      AI_ANALYSIS: 'ai_analysis',
      INTEGRATION: 'integration'
    };
    this.runningWorkflows = new Map();
  }

  // Create a new workflow from natural language
  async createWorkflow(userId, description, options = {}) {
    try {
      const {
        name,
        triggerType = this.triggerTypes.MANUAL,
        isActive = true
      } = options;

      // Parse the workflow description using AI
      const workflowStructure = await this.parseWorkflowDescription(description, userId);
      
      // Validate the workflow structure
      await this.validateWorkflow(workflowStructure);
      
      // Create the workflow
      const workflow = {
        id: this.generateWorkflowId(),
        userId,
        name: name || workflowStructure.name,
        description,
        triggerType,
        triggerConfig: workflowStructure.triggerConfig,
        steps: workflowStructure.steps,
        isActive,
        executionCount: 0,
        lastExecuted: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Store in database
      await this.storeWorkflow(workflow);
      
      // Set up triggers if needed
      if (isActive && triggerType !== this.triggerTypes.MANUAL) {
        await this.setupWorkflowTriggers(workflow);
      }

      return workflow;
    } catch (error) {
      logger.error('Error creating workflow:', error);
      throw error;
    }
  }

  // Execute a workflow
  async executeWorkflow(workflowId, userId, inputData = {}) {
    try {
      const workflow = await this.getWorkflow(workflowId, userId);
      if (!workflow) {
        throw new Error('Workflow not found');
      }

      if (!workflow.isActive) {
        throw new Error('Workflow is not active');
      }

      // Create execution record
      const executionId = this.generateExecutionId();
      const execution = {
        id: executionId,
        workflowId,
        status: 'running',
        inputData,
        outputData: {},
        startedAt: new Date(),
        steps: []
      };

      // Store execution
      await this.storeExecution(execution);
      this.runningWorkflows.set(executionId, execution);

      try {
        // Execute workflow steps
        const result = await this.executeWorkflowSteps(workflow, execution, inputData);
        
        // Update execution status
        execution.status = 'completed';
        execution.completedAt = new Date();
        execution.outputData = result.outputData;
        execution.executionTimeMs = Date.now() - execution.startedAt.getTime();

        // Update workflow stats
        await this.updateWorkflowStats(workflowId, true);

        return result;
      } catch (error) {
        // Handle execution error
        execution.status = 'failed';
        execution.errorMessage = error.message;
        execution.completedAt = new Date();
        execution.executionTimeMs = Date.now() - execution.startedAt.getTime();

        await this.updateWorkflowStats(workflowId, false);
        throw error;
      } finally {
        // Clean up
        this.runningWorkflows.delete(executionId);
        await this.updateExecution(execution);
      }
    } catch (error) {
      logger.error('Error executing workflow:', error);
      throw error;
    }
  }

  // Parse natural language workflow description
  async parseWorkflowDescription(description, userId) {
    try {
      const prompt = `
      Parse this workflow description into a structured workflow:
      
      Description: "${description}"
      
      Return in JSON format:
      {
        "name": "Workflow name",
        "triggerConfig": {
          "type": "manual|scheduled|event|voice|email|calendar|file",
          "conditions": ["condition1", "condition2"],
          "schedule": "cron expression if scheduled",
          "eventType": "event type if event-based"
        },
        "steps": [
          {
            "id": "step1",
            "type": "send_email|create_task|schedule_event|send_message|process_file|generate_report|update_status|notify|ai_analysis|integration",
            "name": "Step name",
            "description": "What this step does",
            "config": {
              "parameters": {},
              "conditions": [],
              "retryPolicy": {"maxRetries": 3, "delay": 1000}
            },
            "nextStep": "step2|end|conditional"
          }
        ],
        "errorHandling": {
          "onFailure": "stop|continue|retry",
          "notifications": ["email", "slack"]
        }
      }
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 1000
      });

      const workflowStructure = JSON.parse(response.choices[0].message.content);
      
      // Enhance with user context
      const enhancedStructure = await this.enhanceWorkflowWithUserContext(workflowStructure, userId);
      
      return enhancedStructure;
    } catch (error) {
      logger.error('Error parsing workflow description:', error);
      throw error;
    }
  }

  // Execute workflow steps
  async executeWorkflowSteps(workflow, execution, inputData) {
    const context = {
      inputData,
      variables: {},
      results: {}
    };

    let currentStep = workflow.steps[0];
    const executedSteps = [];

    while (currentStep) {
      try {
        logger.info(`Executing step: ${currentStep.name} (${currentStep.type})`);
        
        const stepResult = await this.executeStep(currentStep, context, execution);
        
        executedSteps.push({
          stepId: currentStep.id,
          stepName: currentStep.name,
          stepType: currentStep.type,
          status: 'completed',
          result: stepResult,
          executedAt: new Date()
        });

        // Update context with step result
        context.results[currentStep.id] = stepResult;
        context.variables = { ...context.variables, ...stepResult.variables };

        // Determine next step
        currentStep = this.getNextStep(workflow.steps, currentStep, stepResult);
        
      } catch (error) {
        logger.error(`Error executing step ${currentStep.name}:`, error);
        
        executedSteps.push({
          stepId: currentStep.id,
          stepName: currentStep.name,
          stepType: currentStep.type,
          status: 'failed',
          error: error.message,
          executedAt: new Date()
        });

        // Handle step failure
        if (workflow.errorHandling?.onFailure === 'stop') {
          throw error;
        } else if (workflow.errorHandling?.onFailure === 'continue') {
          currentStep = this.getNextStep(workflow.steps, currentStep, { success: false });
        } else {
          // Retry logic
          const retryResult = await this.retryStep(currentStep, context, execution);
          if (retryResult.success) {
            currentStep = this.getNextStep(workflow.steps, currentStep, retryResult);
          } else {
            throw error;
          }
        }
      }
    }

    execution.steps = executedSteps;
    
    return {
      success: true,
      outputData: context.results,
      executedSteps,
      executionTime: Date.now() - execution.startedAt.getTime()
    };
  }

  // Execute individual workflow step
  async executeStep(step, context, execution) {
    const stepExecutors = {
      [this.actionTypes.SEND_EMAIL]: this.executeSendEmail,
      [this.actionTypes.CREATE_TASK]: this.executeCreateTask,
      [this.actionTypes.SCHEDULE_EVENT]: this.executeScheduleEvent,
      [this.actionTypes.SEND_MESSAGE]: this.executeSendMessage,
      [this.actionTypes.PROCESS_FILE]: this.executeProcessFile,
      [this.actionTypes.GENERATE_REPORT]: this.executeGenerateReport,
      [this.actionTypes.UPDATE_STATUS]: this.executeUpdateStatus,
      [this.actionTypes.NOTIFY]: this.executeNotify,
      [this.actionTypes.AI_ANALYSIS]: this.executeAIAnalysis,
      [this.actionTypes.INTEGRATION]: this.executeIntegration
    };

    const executor = stepExecutors[step.type];
    if (!executor) {
      throw new Error(`Unknown step type: ${step.type}`);
    }

    return await executor.call(this, step, context, execution);
  }

  // Step executors
  async executeSendEmail(step, context, execution) {
    try {
      const { to, subject, body, template } = step.config.parameters;
      
      // Process template variables
      const processedSubject = this.processTemplate(subject, context);
      const processedBody = this.processTemplate(body, context);
      
      // Send email (mock implementation)
      logger.info('Sending email:', { to, subject: processedSubject });
      
      return {
        success: true,
        messageId: `email_${Date.now()}`,
        variables: {
          emailSent: true,
          emailRecipient: to
        }
      };
    } catch (error) {
      logger.error('Error sending email:', error);
      throw error;
    }
  }

  async executeCreateTask(step, context, execution) {
    try {
      const { title, description, priority, dueDate, assignee } = step.config.parameters;
      
      // Process template variables
      const processedTitle = this.processTemplate(title, context);
      const processedDescription = this.processTemplate(description, context);
      
      // Create task (mock implementation)
      logger.info('Creating task:', { title: processedTitle, priority });
      
      return {
        success: true,
        taskId: `task_${Date.now()}`,
        variables: {
          taskCreated: true,
          taskTitle: processedTitle
        }
      };
    } catch (error) {
      logger.error('Error creating task:', error);
      throw error;
    }
  }

  async executeScheduleEvent(step, context, execution) {
    try {
      const { title, startTime, endTime, attendees, location } = step.config.parameters;
      
      // Process template variables
      const processedTitle = this.processTemplate(title, context);
      
      // Schedule event (mock implementation)
      logger.info('Scheduling event:', { title: processedTitle, startTime });
      
      return {
        success: true,
        eventId: `event_${Date.now()}`,
        variables: {
          eventScheduled: true,
          eventTitle: processedTitle
        }
      };
    } catch (error) {
      logger.error('Error scheduling event:', error);
      throw error;
    }
  }

  async executeSendMessage(step, context, execution) {
    try {
      const { platform, recipient, message, channel } = step.config.parameters;
      
      // Process template variables
      const processedMessage = this.processTemplate(message, context);
      
      // Send message (mock implementation)
      logger.info('Sending message:', { platform, recipient, message: processedMessage });
      
      return {
        success: true,
        messageId: `msg_${Date.now()}`,
        variables: {
          messageSent: true,
          messagePlatform: platform
        }
      };
    } catch (error) {
      logger.error('Error sending message:', error);
      throw error;
    }
  }

  async executeProcessFile(step, context, execution) {
    try {
      const { filePath, operation, outputFormat } = step.config.parameters;
      
      // Process file (mock implementation)
      logger.info('Processing file:', { filePath, operation });
      
      return {
        success: true,
        processedFile: `processed_${filePath}`,
        variables: {
          fileProcessed: true,
          operation: operation
        }
      };
    } catch (error) {
      logger.error('Error processing file:', error);
      throw error;
    }
  }

  async executeGenerateReport(step, context, execution) {
    try {
      const { reportType, dataSource, format, recipients } = step.config.parameters;
      
      // Generate report (mock implementation)
      logger.info('Generating report:', { reportType, format });
      
      return {
        success: true,
        reportId: `report_${Date.now()}`,
        reportUrl: `https://reports.example.com/${Date.now()}`,
        variables: {
          reportGenerated: true,
          reportType: reportType
        }
      };
    } catch (error) {
      logger.error('Error generating report:', error);
      throw error;
    }
  }

  async executeUpdateStatus(step, context, execution) {
    try {
      const { status, message, platform } = step.config.parameters;
      
      // Update status (mock implementation)
      logger.info('Updating status:', { status, platform });
      
      return {
        success: true,
        statusId: `status_${Date.now()}`,
        variables: {
          statusUpdated: true,
          newStatus: status
        }
      };
    } catch (error) {
      logger.error('Error updating status:', error);
      throw error;
    }
  }

  async executeNotify(step, context, execution) {
    try {
      const { type, message, recipients, priority } = step.config.parameters;
      
      // Process template variables
      const processedMessage = this.processTemplate(message, context);
      
      // Send notification (mock implementation)
      logger.info('Sending notification:', { type, message: processedMessage, priority });
      
      return {
        success: true,
        notificationId: `notif_${Date.now()}`,
        variables: {
          notificationSent: true,
          notificationType: type
        }
      };
    } catch (error) {
      logger.error('Error sending notification:', error);
      throw error;
    }
  }

  async executeAIAnalysis(step, context, execution) {
    try {
      const { analysisType, inputData, parameters } = step.config.parameters;
      
      // Perform AI analysis (mock implementation)
      logger.info('Performing AI analysis:', { analysisType });
      
      return {
        success: true,
        analysisId: `analysis_${Date.now()}`,
        results: { analysisType, confidence: 0.9 },
        variables: {
          analysisCompleted: true,
          analysisType: analysisType
        }
      };
    } catch (error) {
      logger.error('Error performing AI analysis:', error);
      throw error;
    }
  }

  async executeIntegration(step, context, execution) {
    try {
      const { service, action, parameters } = step.config.parameters;
      
      // Execute integration (mock implementation)
      logger.info('Executing integration:', { service, action });
      
      return {
        success: true,
        integrationId: `integration_${Date.now()}`,
        variables: {
          integrationExecuted: true,
          service: service
        }
      };
    } catch (error) {
      logger.error('Error executing integration:', error);
      throw error;
    }
  }

  // Helper methods
  processTemplate(template, context) {
    if (!template) return '';
    
    return template.replace(/\{\{(\w+)\}\}/g, (match, variable) => {
      return context.variables[variable] || context.inputData[variable] || match;
    });
  }

  getNextStep(steps, currentStep, stepResult) {
    if (!currentStep.nextStep || currentStep.nextStep === 'end') {
      return null;
    }

    if (currentStep.nextStep === 'conditional') {
      // Evaluate conditions to determine next step
      return this.evaluateConditionalStep(steps, currentStep, stepResult);
    }

    return steps.find(step => step.id === currentStep.nextStep);
  }

  evaluateConditionalStep(steps, currentStep, stepResult) {
    // Mock implementation for conditional logic
    return null;
  }

  async retryStep(step, context, execution) {
    const maxRetries = step.config.retryPolicy?.maxRetries || 3;
    const delay = step.config.retryPolicy?.delay || 1000;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await new Promise(resolve => setTimeout(resolve, delay * attempt));
        const result = await this.executeStep(step, context, execution);
        return { success: true, result };
      } catch (error) {
        if (attempt === maxRetries) {
          return { success: false, error };
        }
      }
    }
  }

  async validateWorkflow(workflowStructure) {
    // Validate workflow structure
    if (!workflowStructure.steps || workflowStructure.steps.length === 0) {
      throw new Error('Workflow must have at least one step');
    }

    // Validate each step
    for (const step of workflowStructure.steps) {
      if (!step.type || !this.actionTypes[step.type.toUpperCase()]) {
        throw new Error(`Invalid step type: ${step.type}`);
      }
    }
  }

  async enhanceWorkflowWithUserContext(workflowStructure, userId) {
    // Enhance workflow with user-specific context
    // This would integrate with user preferences, integrations, etc.
    return workflowStructure;
  }

  async setupWorkflowTriggers(workflow) {
    // Set up triggers for scheduled or event-based workflows
    logger.info('Setting up workflow triggers:', { workflowId: workflow.id, triggerType: workflow.triggerType });
  }

  // Database interaction methods (mock implementations)
  async storeWorkflow(workflow) {
    logger.info('Workflow stored:', { workflowId: workflow.id, name: workflow.name });
  }

  async getWorkflow(workflowId, userId) {
    // Mock implementation - would fetch from database
    return null;
  }

  async storeExecution(execution) {
    logger.info('Execution stored:', { executionId: execution.id, workflowId: execution.workflowId });
  }

  async updateExecution(execution) {
    logger.info('Execution updated:', { executionId: execution.id, status: execution.status });
  }

  async updateWorkflowStats(workflowId, success) {
    logger.info('Workflow stats updated:', { workflowId, success });
  }

  generateWorkflowId() {
    return `wf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  generateExecutionId() {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Get user workflows
  async getUserWorkflows(userId, options = {}) {
    try {
      const { limit = 20, offset = 0, isActive = null } = options;
      
      // Mock implementation - would fetch from database
      return {
        workflows: [],
        total: 0,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching user workflows:', error);
      return { workflows: [], total: 0 };
    }
  }

  // Delete workflow
  async deleteWorkflow(workflowId, userId) {
    try {
      // Mock implementation
      logger.info('Workflow deleted:', { workflowId, userId });
      return { success: true };
    } catch (error) {
      logger.error('Error deleting workflow:', error);
      throw error;
    }
  }

  // Get workflow executions
  async getWorkflowExecutions(workflowId, userId, options = {}) {
    try {
      const { limit = 20, offset = 0 } = options;
      
      // Mock implementation
      return {
        executions: [],
        total: 0,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching workflow executions:', error);
      return { executions: [], total: 0 };
    }
  }
}

// Singleton instance
const workflowService = new WorkflowService();

module.exports = { workflowService };
