const { google } = require('googleapis');
const logger = require('../utils/logger');

class GoogleService {
  constructor() {
    this.oauth2Client = null;
    this.calendar = null;
    this.gmail = null;
    this.drive = null;
    this.people = null;
    this.initializeServices();
  }

  initializeServices() {
    try {
      this.oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback'
      );

      this.calendar = google.calendar({ version: 'v3', auth: this.oauth2Client });
      this.gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });
      this.drive = google.drive({ version: 'v3', auth: this.oauth2Client });
      this.people = google.people({ version: 'v1', auth: this.oauth2Client });

      logger.info('Google services initialized successfully');
    } catch (error) {
      logger.error('Error initializing Google services:', error);
    }
  }

  // Authentication methods
  getAuthUrl(userId) {
    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/contacts.readonly'
    ];

    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      state: userId,
      prompt: 'consent'
    });
  }

  async exchangeCodeForTokens(code) {
    try {
      const { tokens } = await this.oauth2Client.getToken(code);
      this.oauth2Client.setCredentials(tokens);
      return tokens;
    } catch (error) {
      logger.error('Error exchanging code for tokens:', error);
      throw error;
    }
  }

  setCredentials(tokens) {
    this.oauth2Client.setCredentials(tokens);
  }

  // Calendar methods
  async createEvent(userId, eventData) {
    try {
      const {
        summary,
        description,
        start,
        end,
        attendees = [],
        location,
        reminders = { useDefault: true }
      } = eventData;

      const event = {
        summary,
        description,
        start: {
          dateTime: start,
          timeZone: 'UTC'
        },
        end: {
          dateTime: end,
          timeZone: 'UTC'
        },
        attendees: attendees.map(email => ({ email })),
        location,
        reminders
      };

      const response = await this.calendar.events.insert({
        calendarId: 'primary',
        resource: event
      });

      logger.info('Event created:', { eventId: response.data.id, userId });
      return response.data;
    } catch (error) {
      logger.error('Error creating calendar event:', error);
      throw error;
    }
  }

  async updateEvent(userId, eventId, eventData) {
    try {
      const response = await this.calendar.events.update({
        calendarId: 'primary',
        eventId,
        resource: eventData
      });

      logger.info('Event updated:', { eventId, userId });
      return response.data;
    } catch (error) {
      logger.error('Error updating calendar event:', error);
      throw error;
    }
  }

  async deleteEvent(userId, eventId) {
    try {
      await this.calendar.events.delete({
        calendarId: 'primary',
        eventId
      });

      logger.info('Event deleted:', { eventId, userId });
      return { success: true };
    } catch (error) {
      logger.error('Error deleting calendar event:', error);
      throw error;
    }
  }

  async listEvents(userId, options = {}) {
    try {
      const {
        timeMin = new Date().toISOString(),
        timeMax,
        maxResults = 10,
        singleEvents = true,
        orderBy = 'startTime'
      } = options;

      const response = await this.calendar.events.list({
        calendarId: 'primary',
        timeMin,
        timeMax,
        maxResults,
        singleEvents,
        orderBy
      });

      return response.data.items || [];
    } catch (error) {
      logger.error('Error listing calendar events:', error);
      throw error;
    }
  }

  async getEvent(userId, eventId) {
    try {
      const response = await this.calendar.events.get({
        calendarId: 'primary',
        eventId
      });

      return response.data;
    } catch (error) {
      logger.error('Error getting calendar event:', error);
      throw error;
    }
  }

  async getFreeBusy(userId, timeMin, timeMax, calendars = ['primary']) {
    try {
      const response = await this.calendar.freebusy.query({
        resource: {
          timeMin,
          timeMax,
          items: calendars.map(cal => ({ id: cal }))
        }
      });

      return response.data;
    } catch (error) {
      logger.error('Error getting free/busy information:', error);
      throw error;
    }
  }

  // Gmail methods
  async sendEmail(userId, emailData) {
    try {
      const {
        to,
        cc = [],
        bcc = [],
        subject,
        body,
        htmlBody,
        attachments = []
      } = emailData;

      const messageParts = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/html; charset=utf-8',
        '',
        htmlBody || body
      ];

      const message = messageParts.join('\n');
      const encodedMessage = Buffer.from(message).toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const response = await this.gmail.users.messages.send({
        userId: 'me',
        resource: {
          raw: encodedMessage
        }
      });

      logger.info('Email sent:', { messageId: response.data.id, userId });
      return response.data;
    } catch (error) {
      logger.error('Error sending email:', error);
      throw error;
    }
  }

  async getEmails(userId, options = {}) {
    try {
      const {
        query = '',
        maxResults = 10,
        includeSpamTrash = false
      } = options;

      const response = await this.gmail.users.messages.list({
        userId: 'me',
        q: query,
        maxResults,
        includeSpamTrash
      });

      const messages = response.data.messages || [];
      const detailedMessages = await Promise.all(
        messages.map(msg => this.getEmailDetails(userId, msg.id))
      );

      return detailedMessages;
    } catch (error) {
      logger.error('Error getting emails:', error);
      throw error;
    }
  }

  async getEmailDetails(userId, messageId) {
    try {
      const response = await this.gmail.users.messages.get({
        userId: 'me',
        id: messageId,
        format: 'full'
      });

      return this.parseEmailMessage(response.data);
    } catch (error) {
      logger.error('Error getting email details:', error);
      throw error;
    }
  }

  async searchEmails(userId, query, options = {}) {
    try {
      const {
        maxResults = 10,
        includeSpamTrash = false
      } = options;

      const response = await this.gmail.users.messages.list({
        userId: 'me',
        q: query,
        maxResults,
        includeSpamTrash
      });

      return response.data.messages || [];
    } catch (error) {
      logger.error('Error searching emails:', error);
      throw error;
    }
  }

  // Drive methods
  async listFiles(userId, options = {}) {
    try {
      const {
        query = '',
        pageSize = 10,
        fields = 'nextPageToken, files(id, name, mimeType, size, modifiedTime)'
      } = options;

      const response = await this.drive.files.list({
        q: query,
        pageSize,
        fields
      });

      return response.data.files || [];
    } catch (error) {
      logger.error('Error listing Drive files:', error);
      throw error;
    }
  }

  async getFile(userId, fileId) {
    try {
      const response = await this.drive.files.get({
        fileId,
        fields: 'id, name, mimeType, size, modifiedTime, webViewLink, webContentLink'
      });

      return response.data;
    } catch (error) {
      logger.error('Error getting Drive file:', error);
      throw error;
    }
  }

  async downloadFile(userId, fileId) {
    try {
      const response = await this.drive.files.get({
        fileId,
        alt: 'media'
      }, {
        responseType: 'stream'
      });

      return response.data;
    } catch (error) {
      logger.error('Error downloading Drive file:', error);
      throw error;
    }
  }

  async uploadFile(userId, fileData) {
    try {
      const {
        name,
        mimeType,
        body,
        parents = []
      } = fileData;

      const response = await this.drive.files.create({
        resource: {
          name,
          parents
        },
        media: {
          mimeType,
          body
        }
      });

      logger.info('File uploaded:', { fileId: response.data.id, userId });
      return response.data;
    } catch (error) {
      logger.error('Error uploading file to Drive:', error);
      throw error;
    }
  }

  async createFolder(userId, name, parentId = null) {
    try {
      const response = await this.drive.files.create({
        resource: {
          name,
          mimeType: 'application/vnd.google-apps.folder',
          parents: parentId ? [parentId] : []
        }
      });

      logger.info('Folder created:', { folderId: response.data.id, userId });
      return response.data;
    } catch (error) {
      logger.error('Error creating Drive folder:', error);
      throw error;
    }
  }

  async shareFile(userId, fileId, shareData) {
    try {
      const {
        emailAddress,
        role = 'reader',
        type = 'user'
      } = shareData;

      const response = await this.drive.permissions.create({
        fileId,
        resource: {
          role,
          type,
          emailAddress
        }
      });

      logger.info('File shared:', { fileId, userId });
      return response.data;
    } catch (error) {
      logger.error('Error sharing Drive file:', error);
      throw error;
    }
  }

  // People/Contacts methods
  async getContacts(userId, options = {}) {
    try {
      const {
        pageSize = 100,
        personFields = 'names,emailAddresses,phoneNumbers'
      } = options;

      const response = await this.people.people.connections.list({
        resourceName: 'people/me',
        pageSize,
        personFields
      });

      return response.data.connections || [];
    } catch (error) {
      logger.error('Error getting contacts:', error);
      throw error;
    }
  }

  async createContact(userId, contactData) {
    try {
      const {
        names = [],
        emailAddresses = [],
        phoneNumbers = []
      } = contactData;

      const response = await this.people.people.createContact({
        resource: {
          names,
          emailAddresses,
          phoneNumbers
        }
      });

      logger.info('Contact created:', { contactId: response.data.resourceName, userId });
      return response.data;
    } catch (error) {
      logger.error('Error creating contact:', error);
      throw error;
    }
  }

  // Utility methods
  parseEmailMessage(message) {
    try {
      const headers = message.payload.headers;
      const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value;

      return {
        id: message.id,
        threadId: message.threadId,
        subject: getHeader('subject'),
        from: getHeader('from'),
        to: getHeader('to'),
        date: getHeader('date'),
        snippet: message.snippet,
        body: this.extractEmailBody(message.payload)
      };
    } catch (error) {
      logger.error('Error parsing email message:', error);
      return null;
    }
  }

  extractEmailBody(payload) {
    try {
      if (payload.body && payload.body.data) {
        return Buffer.from(payload.body.data, 'base64').toString();
      }

      if (payload.parts) {
        for (const part of payload.parts) {
          if (part.mimeType === 'text/plain' && part.body && part.body.data) {
            return Buffer.from(part.body.data, 'base64').toString();
          }
          if (part.mimeType === 'text/html' && part.body && part.body.data) {
            return Buffer.from(part.body.data, 'base64').toString();
          }
        }
      }

      return '';
    } catch (error) {
      logger.error('Error extracting email body:', error);
      return '';
    }
  }

  // Integration status check
  async checkIntegrationStatus(userId) {
    try {
      const status = {
        calendar: false,
        gmail: false,
        drive: false,
        contacts: false
      };

      // Test calendar access
      try {
        await this.calendar.calendarList.list({ maxResults: 1 });
        status.calendar = true;
      } catch (error) {
        logger.debug('Calendar access test failed:', error.message);
      }

      // Test Gmail access
      try {
        await this.gmail.users.getProfile({ userId: 'me' });
        status.gmail = true;
      } catch (error) {
        logger.debug('Gmail access test failed:', error.message);
      }

      // Test Drive access
      try {
        await this.drive.files.list({ pageSize: 1 });
        status.drive = true;
      } catch (error) {
        logger.debug('Drive access test failed:', error.message);
      }

      // Test Contacts access
      try {
        await this.people.people.connections.list({ 
          resourceName: 'people/me', 
          pageSize: 1 
        });
        status.contacts = true;
      } catch (error) {
        logger.debug('Contacts access test failed:', error.message);
      }

      return status;
    } catch (error) {
      logger.error('Error checking integration status:', error);
      return {
        calendar: false,
        gmail: false,
        drive: false,
        contacts: false
      };
    }
  }

  // Revoke access
  async revokeAccess(userId) {
    try {
      await this.oauth2Client.revokeCredentials();
      logger.info('Google access revoked for user:', userId);
      return { success: true };
    } catch (error) {
      logger.error('Error revoking Google access:', error);
      throw error;
    }
  }
}

// Singleton instance
const googleService = new GoogleService();

module.exports = { googleService };
