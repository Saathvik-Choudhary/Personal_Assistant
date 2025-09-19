// Background service worker for Alex AI Assistant extension

class AlexBackgroundService {
  constructor() {
    this.apiBaseUrl = 'http://localhost:3000/api';
    this.isListening = false;
    this.assistantWidget = null;
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.setupContextMenus();
    this.setupAlarms();
    this.setupNotifications();
  }

  setupEventListeners() {
    // Extension installation/update
    chrome.runtime.onInstalled.addListener((details) => {
      this.handleInstallation(details);
    });

    // Tab updates
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      this.handleTabUpdate(tabId, changeInfo, tab);
    });

    // Tab activation
    chrome.tabs.onActivated.addListener((activeInfo) => {
      this.handleTabActivation(activeInfo);
    });

    // Keyboard shortcuts
    chrome.commands.onCommand.addListener((command) => {
      this.handleCommand(command);
    });

    // Context menu clicks
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      this.handleContextMenuClick(info, tab);
    });

    // Messages from content scripts
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });

    // Storage changes
    chrome.storage.onChanged.addListener((changes, namespace) => {
      this.handleStorageChange(changes, namespace);
    });
  }

  setupContextMenus() {
    // Clear existing menus
    chrome.contextMenus.removeAll(() => {
      // Main assistant menu
      chrome.contextMenus.create({
        id: 'alex-assistant',
        title: 'Alex AI Assistant',
        contexts: ['all']
      });

      // Voice command
      chrome.contextMenus.create({
        id: 'voice-command',
        parentId: 'alex-assistant',
        title: 'Voice Command',
        contexts: ['all']
      });

      // Analyze page
      chrome.contextMenus.create({
        id: 'analyze-page',
        parentId: 'alex-assistant',
        title: 'Analyze Page',
        contexts: ['page']
      });

      // Extract text
      chrome.contextMenus.create({
        id: 'extract-text',
        parentId: 'alex-assistant',
        title: 'Extract & Summarize Text',
        contexts: ['selection']
      });

      // Create task
      chrome.contextMenus.create({
        id: 'create-task',
        parentId: 'alex-assistant',
        title: 'Create Task from Selection',
        contexts: ['selection']
      });

      // Schedule reminder
      chrome.contextMenus.create({
        id: 'schedule-reminder',
        parentId: 'alex-assistant',
        title: 'Schedule Reminder',
        contexts: ['selection']
      });

      // Translate text
      chrome.contextMenus.create({
        id: 'translate-text',
        parentId: 'alex-assistant',
        title: 'Translate Text',
        contexts: ['selection']
      });

      // Generate email
      chrome.contextMenus.create({
        id: 'generate-email',
        parentId: 'alex-assistant',
        title: 'Generate Email',
        contexts: ['selection']
      });
    });
  }

  setupAlarms() {
    // Proactive reminders
    chrome.alarms.create('proactive-reminders', {
      delayInMinutes: 30,
      periodInMinutes: 30
    });

    // Daily insights
    chrome.alarms.create('daily-insights', {
      delayInMinutes: 60,
      periodInMinutes: 1440 // 24 hours
    });

    chrome.alarms.onAlarm.addListener((alarm) => {
      this.handleAlarm(alarm);
    });
  }

  setupNotifications() {
    // Request notification permission
    chrome.notifications.onClicked.addListener((notificationId) => {
      this.handleNotificationClick(notificationId);
    });
  }

  async handleInstallation(details) {
    if (details.reason === 'install') {
      // First time installation
      await this.setupDefaultSettings();
      this.showWelcomeNotification();
    } else if (details.reason === 'update') {
      // Extension update
      this.showUpdateNotification(details.previousVersion);
    }
  }

  async handleTabUpdate(tabId, changeInfo, tab) {
    if (changeInfo.status === 'complete' && tab.url) {
      // Analyze page content for proactive suggestions
      await this.analyzePageContent(tab);
      
      // Check for relevant tasks or reminders
      await this.checkRelevantTasks(tab);
    }
  }

  async handleTabActivation(activeInfo) {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    await this.updateContextualSuggestions(tab);
  }

  async handleCommand(command) {
    switch (command) {
      case 'toggle-assistant':
        await this.toggleAssistant();
        break;
      case 'voice-command':
        await this.startVoiceCommand();
        break;
      case 'screenshot-analysis':
        await this.analyzeScreenshot();
        break;
    }
  }

  async handleContextMenuClick(info, tab) {
    switch (info.menuItemId) {
      case 'voice-command':
        await this.startVoiceCommand();
        break;
      case 'analyze-page':
        await this.analyzePage(tab);
        break;
      case 'extract-text':
        await this.extractAndSummarizeText(info.selectionText, tab);
        break;
      case 'create-task':
        await this.createTaskFromSelection(info.selectionText, tab);
        break;
      case 'schedule-reminder':
        await this.scheduleReminderFromSelection(info.selectionText, tab);
        break;
      case 'translate-text':
        await this.translateText(info.selectionText);
        break;
      case 'generate-email':
        await this.generateEmailFromSelection(info.selectionText, tab);
        break;
    }
  }

  async handleMessage(request, sender, sendResponse) {
    try {
      switch (request.action) {
        case 'analyzePage':
          const analysis = await this.analyzePageContent(sender.tab);
          sendResponse({ success: true, analysis });
          break;
        
        case 'processScreenshot':
          const screenshotResult = await this.processScreenshot(request.imageData);
          sendResponse({ success: true, result: screenshotResult });
          break;
        
        case 'sendVoiceCommand':
          const voiceResult = await this.processVoiceCommand(request.audioData);
          sendResponse({ success: true, result: voiceResult });
          break;
        
        case 'getProactiveSuggestions':
          const suggestions = await this.getProactiveSuggestions(sender.tab);
          sendResponse({ success: true, suggestions });
          break;
        
        case 'executeWorkflow':
          const workflowResult = await this.executeWorkflow(request.workflowId, request.data);
          sendResponse({ success: true, result: workflowResult });
          break;
        
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      console.error('Error handling message:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  async handleStorageChange(changes, namespace) {
    if (namespace === 'sync') {
      // Handle settings changes
      if (changes.settings) {
        await this.updateSettings(changes.settings.newValue);
      }
    }
  }

  async handleAlarm(alarm) {
    switch (alarm.name) {
      case 'proactive-reminders':
        await this.checkProactiveReminders();
        break;
      case 'daily-insights':
        await this.generateDailyInsights();
        break;
    }
  }

  async handleNotificationClick(notificationId) {
    // Handle notification clicks
    if (notificationId.startsWith('task-')) {
      const taskId = notificationId.replace('task-', '');
      await this.openTaskDetails(taskId);
    } else if (notificationId.startsWith('reminder-')) {
      const reminderId = notificationId.replace('reminder-', '');
      await this.openReminderDetails(reminderId);
    }
  }

  // Core functionality methods
  async toggleAssistant() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (this.assistantWidget) {
      // Hide assistant
      await chrome.tabs.sendMessage(tab.id, { action: 'hideAssistant' });
      this.assistantWidget = null;
    } else {
      // Show assistant
      await chrome.tabs.sendMessage(tab.id, { action: 'showAssistant' });
      this.assistantWidget = tab.id;
    }
  }

  async startVoiceCommand() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id, { action: 'startVoiceCommand' });
  }

  async analyzeScreenshot() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id, { action: 'captureAndAnalyzeScreenshot' });
  }

  async analyzePage(tab) {
    try {
      const analysis = await this.analyzePageContent(tab);
      this.showNotification('Page Analysis Complete', `Found ${analysis.keyPoints?.length || 0} key points`);
    } catch (error) {
      console.error('Error analyzing page:', error);
    }
  }

  async analyzePageContent(tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/analyze-page`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          url: tab.url,
          title: tab.title,
          favicon: tab.favIconUrl
        })
      });

      if (!response.ok) {
        throw new Error('Failed to analyze page');
      }

      return await response.json();
    } catch (error) {
      console.error('Error analyzing page content:', error);
      return null;
    }
  }

  async extractAndSummarizeText(text, tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/summarize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          text,
          context: {
            url: tab.url,
            title: tab.title
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to summarize text');
      }

      const result = await response.json();
      this.showNotification('Text Summarized', result.summary);
      return result;
    } catch (error) {
      console.error('Error summarizing text:', error);
    }
  }

  async createTaskFromSelection(text, tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          title: text.substring(0, 100),
          description: text,
          source: {
            type: 'browser_extension',
            url: tab.url,
            title: tab.title
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create task');
      }

      const result = await response.json();
      this.showNotification('Task Created', `Task "${result.title}" has been created`);
      return result;
    } catch (error) {
      console.error('Error creating task:', error);
    }
  }

  async scheduleReminderFromSelection(text, tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/reminders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          message: text,
          source: {
            type: 'browser_extension',
            url: tab.url,
            title: tab.title
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to schedule reminder');
      }

      const result = await response.json();
      this.showNotification('Reminder Scheduled', `Reminder set for ${result.scheduledTime}`);
      return result;
    } catch (error) {
      console.error('Error scheduling reminder:', error);
    }
  }

  async translateText(text) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({ text })
      });

      if (!response.ok) {
        throw new Error('Failed to translate text');
      }

      const result = await response.json();
      this.showNotification('Translation Complete', result.translation);
      return result;
    } catch (error) {
      console.error('Error translating text:', error);
    }
  }

  async generateEmailFromSelection(text, tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/generate-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          context: text,
          source: {
            url: tab.url,
            title: tab.title
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to generate email');
      }

      const result = await response.json();
      this.showNotification('Email Generated', 'Check the assistant widget for your email draft');
      return result;
    } catch (error) {
      console.error('Error generating email:', error);
    }
  }

  async processScreenshot(imageData) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/analyze-screenshot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({ imageData })
      });

      if (!response.ok) {
        throw new Error('Failed to analyze screenshot');
      }

      return await response.json();
    } catch (error) {
      console.error('Error processing screenshot:', error);
      throw error;
    }
  }

  async processVoiceCommand(audioData) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/voice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({ audioData })
      });

      if (!response.ok) {
        throw new Error('Failed to process voice command');
      }

      return await response.json();
    } catch (error) {
      console.error('Error processing voice command:', error);
      throw error;
    }
  }

  async getProactiveSuggestions(tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/proactive-suggestions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          context: {
            url: tab.url,
            title: tab.title,
            timestamp: new Date().toISOString()
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to get proactive suggestions');
      }

      return await response.json();
    } catch (error) {
      console.error('Error getting proactive suggestions:', error);
      return { suggestions: [] };
    }
  }

  async executeWorkflow(workflowId, data) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/workflows/${workflowId}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        throw new Error('Failed to execute workflow');
      }

      return await response.json();
    } catch (error) {
      console.error('Error executing workflow:', error);
      throw error;
    }
  }

  // Utility methods
  async getAuthToken() {
    const result = await chrome.storage.sync.get(['authToken']);
    return result.authToken;
  }

  async setupDefaultSettings() {
    const defaultSettings = {
      voiceEnabled: true,
      proactiveSuggestions: true,
      notifications: true,
      autoAnalyzePages: false,
      theme: 'light'
    };

    await chrome.storage.sync.set({ settings: defaultSettings });
  }

  async updateSettings(newSettings) {
    // Update extension behavior based on new settings
    if (newSettings.notifications === false) {
      chrome.alarms.clear('proactive-reminders');
    } else {
      chrome.alarms.create('proactive-reminders', {
        delayInMinutes: 30,
        periodInMinutes: 30
      });
    }
  }

  showNotification(title, message, notificationId = null) {
    chrome.notifications.create(notificationId, {
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title,
      message
    });
  }

  showWelcomeNotification() {
    this.showNotification(
      'Welcome to Alex AI Assistant!',
      'Right-click anywhere to access AI features, or use Ctrl+Shift+A to toggle the assistant.'
    );
  }

  showUpdateNotification(previousVersion) {
    this.showNotification(
      'Alex AI Assistant Updated',
      `Updated from version ${previousVersion} to 1.0.0. New features include enhanced voice commands and proactive suggestions.`
    );
  }

  async checkProactiveReminders() {
    try {
      const response = await fetch(`${this.apiBaseUrl}/reminders/proactive`, {
        headers: {
          'Authorization': `Bearer ${await this.getAuthToken()}`
        }
      });

      if (response.ok) {
        const reminders = await response.json();
        for (const reminder of reminders) {
          this.showNotification(
            'Proactive Reminder',
            reminder.message,
            `reminder-${reminder.id}`
          );
        }
      }
    } catch (error) {
      console.error('Error checking proactive reminders:', error);
    }
  }

  async generateDailyInsights() {
    try {
      const response = await fetch(`${this.apiBaseUrl}/ai/daily-insights`, {
        headers: {
          'Authorization': `Bearer ${await this.getAuthToken()}`
        }
      });

      if (response.ok) {
        const insights = await response.json();
        this.showNotification(
          'Daily Insights',
          insights.summary
        );
      }
    } catch (error) {
      console.error('Error generating daily insights:', error);
    }
  }

  async updateContextualSuggestions(tab) {
    try {
      const suggestions = await this.getProactiveSuggestions(tab);
      if (suggestions.suggestions && suggestions.suggestions.length > 0) {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'updateSuggestions',
          suggestions: suggestions.suggestions
        });
      }
    } catch (error) {
      console.error('Error updating contextual suggestions:', error);
    }
  }

  async checkRelevantTasks(tab) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/tasks/relevant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await this.getAuthToken()}`
        },
        body: JSON.stringify({
          url: tab.url,
          title: tab.title
        })
      });

      if (response.ok) {
        const tasks = await response.json();
        if (tasks.length > 0) {
          this.showNotification(
            'Relevant Tasks',
            `You have ${tasks.length} task(s) related to this page`
          );
        }
      }
    } catch (error) {
      console.error('Error checking relevant tasks:', error);
    }
  }

  async openTaskDetails(taskId) {
    // Open task details in new tab
    chrome.tabs.create({
      url: `http://localhost:3000/tasks/${taskId}`
    });
  }

  async openReminderDetails(reminderId) {
    // Open reminder details in new tab
    chrome.tabs.create({
      url: `http://localhost:3000/reminders/${reminderId}`
    });
  }
}

// Initialize the background service
new AlexBackgroundService();
