const { workflowService } = require('../services/workflowService');

// Mock OpenAI
jest.mock('openai', () => {
  return {
    OpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: JSON.stringify({
                  name: 'Test Workflow',
                  triggerConfig: {
                    type: 'manual',
                    conditions: [],
                    schedule: null,
                    eventType: null
                  },
                  steps: [
                    {
                      id: 'step1',
                      type: 'send_email',
                      name: 'Send Email',
                      description: 'Send notification email',
                      config: {
                        parameters: { to: 'user@example.com', subject: 'Test' },
                        conditions: [],
                        retryPolicy: { maxRetries: 3, delay: 1000 }
                      },
                      nextStep: 'end'
                    }
                  ],
                  errorHandling: {
                    onFailure: 'stop',
                    notifications: ['email']
                  }
                })
              }
            }]
          })
        }
      }
    }))
  };
});

describe('WorkflowService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createWorkflow', () => {
    it('should create workflow from natural language description', async () => {
      const userId = 'test-user-123';
      const description = 'Send an email notification when a task is completed';
      const options = {
        name: 'Email Notification Workflow',
        triggerType: 'event',
        isActive: true
      };

      const result = await workflowService.createWorkflow(userId, description, options);

      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('userId');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('description');
      expect(result).toHaveProperty('triggerType');
      expect(result).toHaveProperty('triggerConfig');
      expect(result).toHaveProperty('steps');
      expect(result).toHaveProperty('isActive');
      expect(result).toHaveProperty('executionCount');
      expect(result).toHaveProperty('createdAt');
      expect(result).toHaveProperty('updatedAt');
    });

    it('should handle workflow creation errors', async () => {
      const userId = 'test-user-123';
      const description = '';
      const options = {};

      await expect(workflowService.createWorkflow(userId, description, options))
        .rejects.toThrow();
    });
  });

  describe('executeWorkflow', () => {
    it('should execute workflow successfully', async () => {
      const workflowId = 'test-workflow-123';
      const userId = 'test-user-123';
      const inputData = { message: 'Test execution' };

      // Mock getWorkflow to return a valid workflow
      workflowService.getWorkflow = jest.fn().mockResolvedValue({
        id: workflowId,
        userId,
        isActive: true,
        steps: [
          {
            id: 'step1',
            type: 'send_email',
            name: 'Send Email',
            config: {
              parameters: { to: 'test@example.com', subject: 'Test' },
              retryPolicy: { maxRetries: 3, delay: 1000 }
            },
            nextStep: 'end'
          }
        ],
        errorHandling: { onFailure: 'stop' }
      });

      const result = await workflowService.executeWorkflow(workflowId, userId, inputData);

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('outputData');
      expect(result).toHaveProperty('executedSteps');
      expect(result).toHaveProperty('executionTime');
      expect(result.success).toBe(true);
    });

    it('should handle workflow not found', async () => {
      const workflowId = 'non-existent-workflow';
      const userId = 'test-user-123';
      const inputData = {};

      workflowService.getWorkflow = jest.fn().mockResolvedValue(null);

      await expect(workflowService.executeWorkflow(workflowId, userId, inputData))
        .rejects.toThrow('Workflow not found');
    });

    it('should handle inactive workflow', async () => {
      const workflowId = 'test-workflow-123';
      const userId = 'test-user-123';
      const inputData = {};

      workflowService.getWorkflow = jest.fn().mockResolvedValue({
        id: workflowId,
        userId,
        isActive: false
      });

      await expect(workflowService.executeWorkflow(workflowId, userId, inputData))
        .rejects.toThrow('Workflow is not active');
    });
  });

  describe('parseWorkflowDescription', () => {
    it('should parse natural language workflow description', async () => {
      const description = 'When I receive an email, forward it to my assistant and create a task';
      const userId = 'test-user-123';

      const result = await workflowService.parseWorkflowDescription(description, userId);

      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('triggerConfig');
      expect(result).toHaveProperty('steps');
      expect(result).toHaveProperty('errorHandling');
      expect(Array.isArray(result.steps)).toBe(true);
    });
  });

  describe('executeWorkflowSteps', () => {
    it('should execute workflow steps in sequence', async () => {
      const workflow = {
        steps: [
          {
            id: 'step1',
            type: 'send_email',
            name: 'Send Email',
            config: {
              parameters: { to: 'test@example.com', subject: 'Test' },
              retryPolicy: { maxRetries: 3, delay: 1000 }
            },
            nextStep: 'end'
          }
        ],
        errorHandling: { onFailure: 'stop' }
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123',
        status: 'running',
        inputData: {},
        outputData: {},
        startedAt: new Date(),
        steps: []
      };

      const inputData = { message: 'Test' };

      const result = await workflowService.executeWorkflowSteps(workflow, execution, inputData);

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('outputData');
      expect(result).toHaveProperty('executedSteps');
      expect(result).toHaveProperty('executionTime');
      expect(result.success).toBe(true);
    });
  });

  describe('executeStep', () => {
    it('should execute send_email step', async () => {
      const step = {
        id: 'step1',
        type: 'send_email',
        name: 'Send Email',
        config: {
          parameters: {
            to: 'test@example.com',
            subject: 'Test Subject',
            body: 'Test Body'
          }
        }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      const result = await workflowService.executeStep(step, context, execution);

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('messageId');
      expect(result).toHaveProperty('variables');
      expect(result.success).toBe(true);
    });

    it('should execute create_task step', async () => {
      const step = {
        id: 'step1',
        type: 'create_task',
        name: 'Create Task',
        config: {
          parameters: {
            title: 'Test Task',
            description: 'Test Description',
            priority: 'high'
          }
        }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      const result = await workflowService.executeStep(step, context, execution);

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('taskId');
      expect(result).toHaveProperty('variables');
      expect(result.success).toBe(true);
    });

    it('should execute schedule_event step', async () => {
      const step = {
        id: 'step1',
        type: 'schedule_event',
        name: 'Schedule Event',
        config: {
          parameters: {
            title: 'Test Event',
            startTime: '2024-01-15T10:00:00Z',
            endTime: '2024-01-15T11:00:00Z'
          }
        }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      const result = await workflowService.executeStep(step, context, execution);

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('eventId');
      expect(result).toHaveProperty('variables');
      expect(result.success).toBe(true);
    });

    it('should handle unknown step type', async () => {
      const step = {
        id: 'step1',
        type: 'unknown_type',
        name: 'Unknown Step',
        config: { parameters: {} }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      await expect(workflowService.executeStep(step, context, execution))
        .rejects.toThrow('Unknown step type: unknown_type');
    });
  });

  describe('processTemplate', () => {
    it('should process template variables', () => {
      const template = 'Hello {{name}}, your task {{taskName}} is due on {{dueDate}}';
      const context = {
        variables: { name: 'John', taskName: 'Review Report', dueDate: '2024-01-15' },
        inputData: {}
      };

      const result = workflowService.processTemplate(template, context);

      expect(result).toBe('Hello John, your task Review Report is due on 2024-01-15');
    });

    it('should handle missing variables', () => {
      const template = 'Hello {{name}}, your task {{taskName}} is due on {{dueDate}}';
      const context = {
        variables: { name: 'John' },
        inputData: {}
      };

      const result = workflowService.processTemplate(template, context);

      expect(result).toBe('Hello John, your task {{taskName}} is due on {{dueDate}}');
    });

    it('should handle empty template', () => {
      const template = '';
      const context = { variables: {}, inputData: {} };

      const result = workflowService.processTemplate(template, context);

      expect(result).toBe('');
    });
  });

  describe('getNextStep', () => {
    it('should return next step when specified', () => {
      const steps = [
        { id: 'step1', nextStep: 'step2' },
        { id: 'step2', nextStep: 'end' }
      ];
      const currentStep = steps[0];
      const stepResult = { success: true };

      const result = workflowService.getNextStep(steps, currentStep, stepResult);

      expect(result).toEqual(steps[1]);
    });

    it('should return null when nextStep is end', () => {
      const steps = [
        { id: 'step1', nextStep: 'end' }
      ];
      const currentStep = steps[0];
      const stepResult = { success: true };

      const result = workflowService.getNextStep(steps, currentStep, stepResult);

      expect(result).toBeNull();
    });

    it('should return null when nextStep is not specified', () => {
      const steps = [
        { id: 'step1' }
      ];
      const currentStep = steps[0];
      const stepResult = { success: true };

      const result = workflowService.getNextStep(steps, currentStep, stepResult);

      expect(result).toBeNull();
    });
  });

  describe('retryStep', () => {
    it('should retry step on failure', async () => {
      const step = {
        id: 'step1',
        type: 'send_email',
        name: 'Send Email',
        config: {
          parameters: { to: 'test@example.com', subject: 'Test' },
          retryPolicy: { maxRetries: 2, delay: 100 }
        }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      // Mock executeStep to fail first time, succeed second time
      let callCount = 0;
      workflowService.executeStep = jest.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          throw new Error('Network error');
        }
        return { success: true, messageId: 'msg-123' };
      });

      const result = await workflowService.retryStep(step, context, execution);

      expect(result).toHaveProperty('success');
      expect(result.success).toBe(true);
      expect(callCount).toBe(2);
    });

    it('should fail after max retries', async () => {
      const step = {
        id: 'step1',
        type: 'send_email',
        name: 'Send Email',
        config: {
          parameters: { to: 'test@example.com', subject: 'Test' },
          retryPolicy: { maxRetries: 2, delay: 100 }
        }
      };

      const context = {
        inputData: {},
        variables: {},
        results: {}
      };

      const execution = {
        id: 'exec-123',
        workflowId: 'wf-123'
      };

      // Mock executeStep to always fail
      workflowService.executeStep = jest.fn().mockRejectedValue(new Error('Network error'));

      const result = await workflowService.retryStep(step, context, execution);

      expect(result).toHaveProperty('success');
      expect(result.success).toBe(false);
      expect(result).toHaveProperty('error');
    });
  });

  describe('validateWorkflow', () => {
    it('should validate workflow structure', async () => {
      const workflowStructure = {
        steps: [
          {
            id: 'step1',
            type: 'send_email',
            name: 'Send Email',
            config: { parameters: {} }
          }
        ]
      };

      await expect(workflowService.validateWorkflow(workflowStructure))
        .resolves.not.toThrow();
    });

    it('should reject workflow without steps', async () => {
      const workflowStructure = {
        steps: []
      };

      await expect(workflowService.validateWorkflow(workflowStructure))
        .rejects.toThrow('Workflow must have at least one step');
    });

    it('should reject workflow with invalid step type', async () => {
      const workflowStructure = {
        steps: [
          {
            id: 'step1',
            type: 'invalid_type',
            name: 'Invalid Step',
            config: { parameters: {} }
          }
        ]
      };

      await expect(workflowService.validateWorkflow(workflowStructure))
        .rejects.toThrow('Invalid step type: invalid_type');
    });
  });

  describe('getUserWorkflows', () => {
    it('should get user workflows', async () => {
      const userId = 'test-user-123';
      const options = { limit: 10, offset: 0 };

      const result = await workflowService.getUserWorkflows(userId, options);

      expect(result).toHaveProperty('workflows');
      expect(result).toHaveProperty('total');
      expect(result).toHaveProperty('limit');
      expect(result).toHaveProperty('offset');
      expect(Array.isArray(result.workflows)).toBe(true);
    });
  });

  describe('deleteWorkflow', () => {
    it('should delete workflow', async () => {
      const workflowId = 'test-workflow-123';
      const userId = 'test-user-123';

      const result = await workflowService.deleteWorkflow(workflowId, userId);

      expect(result).toHaveProperty('success');
      expect(result.success).toBe(true);
    });
  });

  describe('getWorkflowExecutions', () => {
    it('should get workflow executions', async () => {
      const workflowId = 'test-workflow-123';
      const userId = 'test-user-123';
      const options = { limit: 10, offset: 0 };

      const result = await workflowService.getWorkflowExecutions(workflowId, userId, options);

      expect(result).toHaveProperty('executions');
      expect(result).toHaveProperty('total');
      expect(result).toHaveProperty('limit');
      expect(result).toHaveProperty('offset');
      expect(Array.isArray(result.executions)).toBe(true);
    });
  });
});
