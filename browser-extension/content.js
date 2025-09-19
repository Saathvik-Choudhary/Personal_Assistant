// Content script for Alex AI Assistant extension

class AlexContentScript {
  constructor() {
    this.assistantWidget = null;
    this.isVisible = false;
    this.voiceRecognition = null;
    this.isListening = false;
    this.init();
  }

  init() {
    this.setupMessageListener();
    this.setupKeyboardShortcuts();
    this.setupPageAnalysis();
    this.injectAssistantWidget();
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });
  }

  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (event) => {
      // Ctrl+Shift+A to toggle assistant
      if (event.ctrlKey && event.shiftKey && event.key === 'A') {
        event.preventDefault();
        this.toggleAssistant();
      }
      
      // Ctrl+Shift+V for voice command
      if (event.ctrlKey && event.shiftKey && event.key === 'V') {
        event.preventDefault();
        this.startVoiceCommand();
      }
      
      // Ctrl+Shift+S for screenshot analysis
      if (event.ctrlKey && event.shiftKey && event.key === 'S') {
        event.preventDefault();
        this.captureAndAnalyzeScreenshot();
      }
    });
  }

  setupPageAnalysis() {
    // Analyze page content when loaded
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        this.analyzePageContent();
      });
    } else {
      this.analyzePageContent();
    }
  }

  injectAssistantWidget() {
    // Create the assistant widget container
    this.assistantWidget = document.createElement('div');
    this.assistantWidget.id = 'alex-assistant-widget';
    this.assistantWidget.className = 'alex-widget-hidden';
    this.assistantWidget.innerHTML = this.getWidgetHTML();
    
    document.body.appendChild(this.assistantWidget);
    
    // Setup widget event listeners
    this.setupWidgetEventListeners();
  }

  getWidgetHTML() {
    return `
      <div class="alex-widget-container">
        <div class="alex-widget-header">
          <div class="alex-widget-title">
            <img src="${chrome.runtime.getURL('icons/icon32.png')}" alt="Alex" class="alex-widget-icon">
            <span>Alex AI Assistant</span>
          </div>
          <div class="alex-widget-controls">
            <button class="alex-widget-btn alex-voice-btn" title="Voice Command">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
                <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
              </svg>
            </button>
            <button class="alex-widget-btn alex-minimize-btn" title="Minimize">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 13H5v-2h14v2z"/>
              </svg>
            </button>
            <button class="alex-widget-btn alex-close-btn" title="Close">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
              </svg>
            </button>
          </div>
        </div>
        
        <div class="alex-widget-content">
          <div class="alex-widget-tabs">
            <button class="alex-tab-btn active" data-tab="chat">Chat</button>
            <button class="alex-tab-btn" data-tab="tasks">Tasks</button>
            <button class="alex-tab-btn" data-tab="insights">Insights</button>
          </div>
          
          <div class="alex-widget-tab-content">
            <div class="alex-tab-panel active" id="chat-panel">
              <div class="alex-chat-messages" id="chat-messages">
                <div class="alex-message alex-assistant-message">
                  <div class="alex-message-content">
                    Hello! I'm Alex, your AI assistant. How can I help you today?
                  </div>
                </div>
              </div>
              <div class="alex-chat-input">
                <input type="text" id="chat-input" placeholder="Type your message...">
                <button class="alex-send-btn" id="send-btn">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                  </svg>
                </button>
              </div>
            </div>
            
            <div class="alex-tab-panel" id="tasks-panel">
              <div class="alex-tasks-list" id="tasks-list">
                <div class="alex-no-tasks">No tasks found</div>
              </div>
              <button class="alex-add-task-btn" id="add-task-btn">Add Task</button>
            </div>
            
            <div class="alex-tab-panel" id="insights-panel">
              <div class="alex-insights-list" id="insights-list">
                <div class="alex-no-insights">No insights available</div>
              </div>
            </div>
          </div>
        </div>
        
        <div class="alex-widget-status">
          <div class="alex-status-indicator" id="status-indicator"></div>
          <span class="alex-status-text" id="status-text">Ready</span>
        </div>
      </div>
    `;
  }

  setupWidgetEventListeners() {
    // Tab switching
    const tabButtons = this.assistantWidget.querySelectorAll('.alex-tab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.dataset.tab);
      });
    });

    // Chat functionality
    const chatInput = this.assistantWidget.querySelector('#chat-input');
    const sendBtn = this.assistantWidget.querySelector('#send-btn');
    
    sendBtn.addEventListener('click', () => {
      this.sendMessage();
    });
    
    chatInput.addEventListener('keypress', (event) => {
      if (event.key === 'Enter') {
        this.sendMessage();
      }
    });

    // Voice button
    const voiceBtn = this.assistantWidget.querySelector('.alex-voice-btn');
    voiceBtn.addEventListener('click', () => {
      this.startVoiceCommand();
    });

    // Control buttons
    const minimizeBtn = this.assistantWidget.querySelector('.alex-minimize-btn');
    const closeBtn = this.assistantWidget.querySelector('.alex-close-btn');
    
    minimizeBtn.addEventListener('click', () => {
      this.minimizeWidget();
    });
    
    closeBtn.addEventListener('click', () => {
      this.hideAssistant();
    });

    // Add task button
    const addTaskBtn = this.assistantWidget.querySelector('#add-task-btn');
    addTaskBtn.addEventListener('click', () => {
      this.showAddTaskDialog();
    });
  }

  async handleMessage(request, sender, sendResponse) {
    try {
      switch (request.action) {
        case 'showAssistant':
          this.showAssistant();
          sendResponse({ success: true });
          break;
        
        case 'hideAssistant':
          this.hideAssistant();
          sendResponse({ success: true });
          break;
        
        case 'startVoiceCommand':
          await this.startVoiceCommand();
          sendResponse({ success: true });
          break;
        
        case 'captureAndAnalyzeScreenshot':
          await this.captureAndAnalyzeScreenshot();
          sendResponse({ success: true });
          break;
        
        case 'updateSuggestions':
          this.updateSuggestions(request.suggestions);
          sendResponse({ success: true });
          break;
        
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      console.error('Error handling message:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  showAssistant() {
    this.assistantWidget.classList.remove('alex-widget-hidden');
    this.assistantWidget.classList.add('alex-widget-visible');
    this.isVisible = true;
    this.updateStatus('Connected', 'success');
  }

  hideAssistant() {
    this.assistantWidget.classList.remove('alex-widget-visible');
    this.assistantWidget.classList.add('alex-widget-hidden');
    this.isVisible = false;
  }

  minimizeWidget() {
    const content = this.assistantWidget.querySelector('.alex-widget-content');
    const status = this.assistantWidget.querySelector('.alex-widget-status');
    
    if (content.style.display === 'none') {
      content.style.display = 'block';
      status.style.display = 'flex';
    } else {
      content.style.display = 'none';
      status.style.display = 'flex';
    }
  }

  toggleAssistant() {
    if (this.isVisible) {
      this.hideAssistant();
    } else {
      this.showAssistant();
    }
  }

  switchTab(tabName) {
    // Update tab buttons
    const tabButtons = this.assistantWidget.querySelectorAll('.alex-tab-btn');
    tabButtons.forEach(btn => {
      btn.classList.remove('active');
      if (btn.dataset.tab === tabName) {
        btn.classList.add('active');
      }
    });

    // Update tab panels
    const tabPanels = this.assistantWidget.querySelectorAll('.alex-tab-panel');
    tabPanels.forEach(panel => {
      panel.classList.remove('active');
      if (panel.id === `${tabName}-panel`) {
        panel.classList.add('active');
      }
    });

    // Load tab content
    this.loadTabContent(tabName);
  }

  async loadTabContent(tabName) {
    switch (tabName) {
      case 'chat':
        // Chat is already loaded
        break;
      case 'tasks':
        await this.loadTasks();
        break;
      case 'insights':
        await this.loadInsights();
        break;
    }
  }

  async sendMessage() {
    const chatInput = this.assistantWidget.querySelector('#chat-input');
    const message = chatInput.value.trim();
    
    if (!message) return;

    // Add user message to chat
    this.addMessageToChat(message, 'user');
    chatInput.value = '';

    // Update status
    this.updateStatus('Thinking...', 'loading');

    try {
      // Send message to background script
      const response = await chrome.runtime.sendMessage({
        action: 'sendMessage',
        message: message,
        context: {
          url: window.location.href,
          title: document.title,
          selection: window.getSelection().toString()
        }
      });

      if (response.success) {
        this.addMessageToChat(response.response, 'assistant');
        this.updateStatus('Ready', 'success');
      } else {
        this.addMessageToChat('Sorry, I encountered an error. Please try again.', 'assistant');
        this.updateStatus('Error', 'error');
      }
    } catch (error) {
      console.error('Error sending message:', error);
      this.addMessageToChat('Sorry, I encountered an error. Please try again.', 'assistant');
      this.updateStatus('Error', 'error');
    }
  }

  addMessageToChat(message, sender) {
    const chatMessages = this.assistantWidget.querySelector('#chat-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `alex-message alex-${sender}-message`;
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'alex-message-content';
    contentDiv.textContent = message;
    
    messageDiv.appendChild(contentDiv);
    chatMessages.appendChild(messageDiv);
    
    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async startVoiceCommand() {
    if (this.isListening) {
      this.stopVoiceCommand();
      return;
    }

    try {
      this.isListening = true;
      this.updateStatus('Listening...', 'loading');
      
      // Update voice button
      const voiceBtn = this.assistantWidget.querySelector('.alex-voice-btn');
      voiceBtn.classList.add('listening');

      // Start voice recognition
      this.voiceRecognition = new webkitSpeechRecognition();
      this.voiceRecognition.continuous = false;
      this.voiceRecognition.interimResults = false;
      this.voiceRecognition.lang = 'en-US';

      this.voiceRecognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        this.processVoiceCommand(transcript);
      };

      this.voiceRecognition.onerror = (event) => {
        console.error('Voice recognition error:', event.error);
        this.stopVoiceCommand();
        this.updateStatus('Voice error', 'error');
      };

      this.voiceRecognition.onend = () => {
        this.stopVoiceCommand();
      };

      this.voiceRecognition.start();
    } catch (error) {
      console.error('Error starting voice command:', error);
      this.updateStatus('Voice not available', 'error');
    }
  }

  stopVoiceCommand() {
    if (this.voiceRecognition) {
      this.voiceRecognition.stop();
      this.voiceRecognition = null;
    }
    
    this.isListening = false;
    
    // Update voice button
    const voiceBtn = this.assistantWidget.querySelector('.alex-voice-btn');
    voiceBtn.classList.remove('listening');
    
    this.updateStatus('Ready', 'success');
  }

  async processVoiceCommand(transcript) {
    this.addMessageToChat(transcript, 'user');
    this.updateStatus('Processing...', 'loading');

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'processVoiceCommand',
        transcript: transcript,
        context: {
          url: window.location.href,
          title: document.title
        }
      });

      if (response.success) {
        this.addMessageToChat(response.response, 'assistant');
        this.updateStatus('Ready', 'success');
      } else {
        this.addMessageToChat('Sorry, I couldn\'t process that voice command.', 'assistant');
        this.updateStatus('Error', 'error');
      }
    } catch (error) {
      console.error('Error processing voice command:', error);
      this.addMessageToChat('Sorry, I encountered an error processing your voice command.', 'assistant');
      this.updateStatus('Error', 'error');
    }
  }

  async captureAndAnalyzeScreenshot() {
    this.updateStatus('Capturing screenshot...', 'loading');

    try {
      // Capture visible area screenshot
      const canvas = await this.captureVisibleTab();
      const imageData = canvas.toDataURL('image/png');

      // Send to background script for analysis
      const response = await chrome.runtime.sendMessage({
        action: 'processScreenshot',
        imageData: imageData
      });

      if (response.success) {
        this.addMessageToChat(`Screenshot analyzed: ${response.result.description}`, 'assistant');
        this.updateStatus('Ready', 'success');
      } else {
        this.addMessageToChat('Sorry, I couldn\'t analyze the screenshot.', 'assistant');
        this.updateStatus('Error', 'error');
      }
    } catch (error) {
      console.error('Error capturing screenshot:', error);
      this.addMessageToChat('Sorry, I couldn\'t capture the screenshot.', 'assistant');
      this.updateStatus('Error', 'error');
    }
  }

  async captureVisibleTab() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'captureVisibleTab' }, (response) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        
        img.onload = () => {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
          resolve(canvas);
        };
        
        img.src = response.dataUrl;
      });
    });
  }

  async analyzePageContent() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'analyzePage'
      });

      if (response.success && response.analysis) {
        this.updatePageInsights(response.analysis);
      }
    } catch (error) {
      console.error('Error analyzing page content:', error);
    }
  }

  updatePageInsights(analysis) {
    const insightsList = this.assistantWidget.querySelector('#insights-list');
    
    if (analysis.keyPoints && analysis.keyPoints.length > 0) {
      insightsList.innerHTML = '';
      
      analysis.keyPoints.forEach(point => {
        const insightDiv = document.createElement('div');
        insightDiv.className = 'alex-insight-item';
        insightDiv.textContent = point;
        insightsList.appendChild(insightDiv);
      });
    }
  }

  updateSuggestions(suggestions) {
    // Update insights panel with proactive suggestions
    const insightsList = this.assistantWidget.querySelector('#insights-list');
    
    if (suggestions && suggestions.length > 0) {
      insightsList.innerHTML = '';
      
      suggestions.forEach(suggestion => {
        const suggestionDiv = document.createElement('div');
        suggestionDiv.className = 'alex-suggestion-item';
        suggestionDiv.innerHTML = `
          <div class="alex-suggestion-title">${suggestion.title}</div>
          <div class="alex-suggestion-description">${suggestion.description}</div>
          <button class="alex-suggestion-action" data-action="${suggestion.action}">
            ${suggestion.action}
          </button>
        `;
        insightsList.appendChild(suggestionDiv);
      });
    }
  }

  async loadTasks() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getTasks'
      });

      const tasksList = this.assistantWidget.querySelector('#tasks-list');
      
      if (response.success && response.tasks && response.tasks.length > 0) {
        tasksList.innerHTML = '';
        
        response.tasks.forEach(task => {
          const taskDiv = document.createElement('div');
          taskDiv.className = 'alex-task-item';
          taskDiv.innerHTML = `
            <div class="alex-task-title">${task.title}</div>
            <div class="alex-task-status">${task.status}</div>
          `;
          tasksList.appendChild(taskDiv);
        });
      } else {
        tasksList.innerHTML = '<div class="alex-no-tasks">No tasks found</div>';
      }
    } catch (error) {
      console.error('Error loading tasks:', error);
    }
  }

  async loadInsights() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getProactiveSuggestions'
      });

      if (response.success) {
        this.updateSuggestions(response.suggestions);
      }
    } catch (error) {
      console.error('Error loading insights:', error);
    }
  }

  showAddTaskDialog() {
    const title = prompt('Enter task title:');
    if (title) {
      this.createTask(title);
    }
  }

  async createTask(title) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'createTask',
        task: {
          title: title,
          description: `Created from ${window.location.href}`,
          source: {
            type: 'browser_extension',
            url: window.location.href,
            title: document.title
          }
        }
      });

      if (response.success) {
        this.addMessageToChat(`Task "${title}" created successfully!`, 'assistant');
        this.loadTasks(); // Refresh tasks list
      } else {
        this.addMessageToChat('Sorry, I couldn\'t create the task.', 'assistant');
      }
    } catch (error) {
      console.error('Error creating task:', error);
      this.addMessageToChat('Sorry, I encountered an error creating the task.', 'assistant');
    }
  }

  updateStatus(text, type) {
    const statusText = this.assistantWidget.querySelector('#status-text');
    const statusIndicator = this.assistantWidget.querySelector('#status-indicator');
    
    statusText.textContent = text;
    statusIndicator.className = `alex-status-indicator alex-status-${type}`;
  }
}

// Initialize the content script
new AlexContentScript();
