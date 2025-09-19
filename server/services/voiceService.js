const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

class VoiceService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.audioQueue = [];
    this.isProcessing = false;
  }

  // Speech-to-Text with context awareness
  async speechToText(audioBuffer, userId, context = {}) {
    try {
      // Save audio buffer to temporary file
      const tempFile = path.join(__dirname, '../temp', `audio_${Date.now()}.webm`);
      fs.writeFileSync(tempFile, audioBuffer);

      // Transcribe using OpenAI Whisper
      const transcription = await this.openai.audio.transcriptions.create({
        file: fs.createReadStream(tempFile),
        model: "whisper-1",
        language: context.language || "en",
        response_format: "verbose_json",
        timestamp_granularities: ["word", "segment"]
      });

      // Clean up temp file
      fs.unlinkSync(tempFile);

      // Enhance transcription with context
      const enhancedTranscription = await this.enhanceTranscription(
        transcription.text, 
        userId, 
        context
      );

      return {
        text: enhancedTranscription.text,
        confidence: enhancedTranscription.confidence,
        timestamps: transcription.words,
        language: transcription.language,
        duration: transcription.duration
      };
    } catch (error) {
      logger.error('Speech-to-text error:', error);
      throw error;
    }
  }

  // Text-to-Speech with personality
  async textToSpeech(text, userId, options = {}) {
    try {
      const voice = options.voice || await this.getUserPreferredVoice(userId);
      const speed = options.speed || 1.0;
      const emotion = options.emotion || 'neutral';

      // Enhance text with emotional context
      const enhancedText = await this.enhanceTextForSpeech(text, emotion);

      const response = await this.openai.audio.speech.create({
        model: "tts-1",
        voice: voice,
        input: enhancedText,
        speed: speed,
        response_format: "mp3"
      });

      return {
        audioBuffer: Buffer.from(await response.arrayBuffer()),
        duration: this.estimateDuration(enhancedText),
        voice: voice,
        emotion: emotion
      };
    } catch (error) {
      logger.error('Text-to-speech error:', error);
      throw error;
    }
  }

  // Voice Activity Detection
  async detectVoiceActivity(audioBuffer) {
    // Simple VAD implementation - in production, use a proper VAD library
    const audioData = new Float32Array(audioBuffer);
    const threshold = 0.01;
    let voiceActivity = false;
    let energy = 0;

    for (let i = 0; i < audioData.length; i++) {
      energy += Math.abs(audioData[i]);
    }
    energy /= audioData.length;

    if (energy > threshold) {
      voiceActivity = true;
    }

    return {
      hasVoice: voiceActivity,
      energy: energy,
      confidence: Math.min(energy / threshold, 1.0)
    };
  }

  // Speaker Diarization (identify different speakers)
  async diarizeSpeakers(audioBuffer, userId) {
    try {
      // This would integrate with a speaker diarization service
      // For now, return a simple implementation
      const vad = await this.detectVoiceActivity(audioBuffer);
      
      if (!vad.hasVoice) {
        return { speakers: [], segments: [] };
      }

      // In a real implementation, you'd use a service like:
      // - Azure Speech Services
      // - Google Cloud Speech-to-Text with speaker diarization
      // - AWS Transcribe with speaker identification
      
      return {
        speakers: [
          { id: 'speaker_1', confidence: 0.9, name: 'User' },
          { id: 'speaker_2', confidence: 0.8, name: 'Assistant' }
        ],
        segments: [
          { start: 0, end: 2.5, speaker: 'speaker_1', text: 'Hello assistant' },
          { start: 2.5, end: 5.0, speaker: 'speaker_2', text: 'Hi! How can I help you today?' }
        ]
      };
    } catch (error) {
      logger.error('Speaker diarization error:', error);
      return { speakers: [], segments: [] };
    }
  }

  // Voice Command Recognition
  async recognizeVoiceCommand(audioBuffer, userId) {
    try {
      const transcription = await this.speechToText(audioBuffer, userId);
      
      // Analyze if it's a command vs regular conversation
      const commandAnalysis = await this.analyzeCommandIntent(transcription.text);
      
      return {
        text: transcription.text,
        isCommand: commandAnalysis.isCommand,
        commandType: commandAnalysis.commandType,
        confidence: commandAnalysis.confidence,
        parameters: commandAnalysis.parameters
      };
    } catch (error) {
      logger.error('Voice command recognition error:', error);
      throw error;
    }
  }

  // Real-time Voice Processing
  async processRealTimeAudio(audioChunk, userId, sessionId) {
    try {
      // Add to processing queue
      this.audioQueue.push({
        chunk: audioChunk,
        userId,
        sessionId,
        timestamp: Date.now()
      });

      // Process if not already processing
      if (!this.isProcessing) {
        this.isProcessing = true;
        await this.processAudioQueue();
        this.isProcessing = false;
      }

      return { status: 'queued', queueLength: this.audioQueue.length };
    } catch (error) {
      logger.error('Real-time audio processing error:', error);
      throw error;
    }
  }

  // Wake Word Detection
  async detectWakeWord(audioBuffer, userId) {
    try {
      // Simple wake word detection - in production, use a proper wake word engine
      const transcription = await this.speechToText(audioBuffer, userId);
      const wakeWords = ['hey alex', 'alex', 'assistant', 'hey assistant'];
      
      const detected = wakeWords.some(word => 
        transcription.text.toLowerCase().includes(word.toLowerCase())
      );

      return {
        detected,
        confidence: detected ? 0.8 : 0.1,
        wakeWord: detected ? wakeWords.find(word => 
          transcription.text.toLowerCase().includes(word.toLowerCase())
        ) : null
      };
    } catch (error) {
      logger.error('Wake word detection error:', error);
      return { detected: false, confidence: 0, wakeWord: null };
    }
  }

  // Private helper methods
  async enhanceTranscription(text, userId, context) {
    const prompt = `
    Enhance this speech transcription for better accuracy and context:
    Original: "${text}"
    
    Context: ${JSON.stringify(context)}
    
    Fix any obvious speech recognition errors, add punctuation, and improve clarity.
    Keep the original meaning and tone.
    
    Return the enhanced text.
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 200
      });

      return {
        text: completion.choices[0].message.content,
        confidence: 0.9
      };
    } catch (error) {
      return { text, confidence: 0.7 };
    }
  }

  async enhanceTextForSpeech(text, emotion) {
    const emotionPrompts = {
      excited: 'Add enthusiasm and energy to this text while keeping it natural:',
      calm: 'Make this text sound calm and soothing:',
      urgent: 'Make this text sound urgent and important:',
      friendly: 'Make this text sound warm and friendly:',
      neutral: 'Keep this text neutral and professional:'
    };

    const prompt = `${emotionPrompts[emotion] || emotionPrompts.neutral} "${text}"`;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.5,
        max_tokens: 300
      });

      return completion.choices[0].message.content;
    } catch (error) {
      return text;
    }
  }

  async analyzeCommandIntent(text) {
    const prompt = `
    Analyze if this text is a voice command and what type:
    Text: "${text}"
    
    Command types: schedule, task, reminder, call, message, search, control, question
    
    Respond with JSON: {
      "isCommand": boolean,
      "commandType": "type",
      "confidence": 0.0-1.0,
      "parameters": {}
    }
    `;

    try {
      const completion = await this.openai.chat.completions.create({
        model: "gpt-4",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 150
      });

      return JSON.parse(completion.choices[0].message.content);
    } catch (error) {
      return { isCommand: false, commandType: null, confidence: 0, parameters: {} };
    }
  }

  async getUserPreferredVoice(userId) {
    // This would typically fetch from user preferences
    const voices = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];
    return voices[userId.length % voices.length]; // Simple hash-based selection
  }

  estimateDuration(text) {
    // Rough estimate: average speaking rate is 150-160 words per minute
    const wordsPerMinute = 155;
    const wordCount = text.split(' ').length;
    return (wordCount / wordsPerMinute) * 60; // in seconds
  }

  async processAudioQueue() {
    while (this.audioQueue.length > 0) {
      const audioItem = this.audioQueue.shift();
      
      try {
        // Process the audio chunk
        const result = await this.speechToText(audioItem.chunk, audioItem.userId);
        
        // Emit real-time results via WebSocket
        // This would integrate with the socket service
        logger.info('Processed audio chunk:', { 
          userId: audioItem.userId, 
          sessionId: audioItem.sessionId,
          text: result.text 
        });
      } catch (error) {
        logger.error('Error processing audio queue item:', error);
      }
    }
  }
}

// Singleton instance
const voiceService = new VoiceService();

module.exports = { voiceService };
