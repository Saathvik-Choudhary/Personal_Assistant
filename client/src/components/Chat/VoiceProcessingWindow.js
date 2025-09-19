import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  X, 
  Activity,
  Brain,
  Zap,
  CheckCircle,
  AlertCircle,
  Clock
} from 'lucide-react';

const VoiceProcessingWindow = ({
  isRecording,
  isListening,
  voiceActivity,
  currentTranscription,
  onClose,
  onStartRecording,
  onStopRecording,
  onStartListening,
  onStopListening
}) => {
  const [processingSteps, setProcessingSteps] = useState([]);
  const [currentStep, setCurrentStep] = useState(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [processingTime, setProcessingTime] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  const processingStepsRef = useRef([
    { id: 'listening', label: 'Listening', icon: Mic, status: 'pending' },
    { id: 'transcribing', label: 'Transcribing', icon: Activity, status: 'pending' },
    { id: 'understanding', label: 'Understanding', icon: Brain, status: 'pending' },
    { id: 'processing', label: 'Processing', icon: Zap, status: 'pending' },
    { id: 'responding', label: 'Responding', icon: Volume2, status: 'pending' }
  ]);

  const timerRef = useRef(null);

  // Simulate audio level changes
  useEffect(() => {
    if (isRecording || isListening) {
      const interval = setInterval(() => {
        setAudioLevel(Math.random() * 100);
      }, 100);
      return () => clearInterval(interval);
    } else {
      setAudioLevel(0);
    }
  }, [isRecording, isListening]);

  // Update processing steps based on current state
  useEffect(() => {
    const steps = [...processingStepsRef.current];
    
    if (isRecording || isListening) {
      steps[0].status = 'active';
      if (currentTranscription) {
        steps[1].status = 'active';
      }
    } else if (currentTranscription) {
      steps[0].status = 'completed';
      steps[1].status = 'completed';
      steps[2].status = 'active';
    }

    setProcessingSteps(steps);
  }, [isRecording, isListening, currentTranscription]);

  // Start processing timer
  useEffect(() => {
    if (isRecording || isListening) {
      setProcessingTime(0);
      timerRef.current = setInterval(() => {
        setProcessingTime(prev => prev + 0.1);
      }, 100);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isRecording, isListening]);

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'active':
        return <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed':
        return 'text-green-600 bg-green-50';
      case 'active':
        return 'text-blue-600 bg-blue-50';
      case 'error':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 50 }}
        animate={{ y: 0 }}
        exit={{ y: 50 }}
        className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-gray-800">Voice Processing</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Audio Visualization */}
        <div className="mb-6">
          <div className="flex items-center justify-center mb-4">
            <div className={`w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 ${
              isRecording || isListening 
                ? 'bg-red-100 scale-110' 
                : 'bg-gray-100'
            }`}>
              {isRecording ? (
                <MicOff className="w-8 h-8 text-red-500" />
              ) : isListening ? (
                <Mic className="w-8 h-8 text-blue-500" />
              ) : (
                <Mic className="w-8 h-8 text-gray-400" />
              )}
            </div>
          </div>

          {/* Audio Level Bars */}
          <div className="flex items-end justify-center space-x-1 h-16">
            {Array.from({ length: 20 }, (_, i) => (
              <motion.div
                key={i}
                className="w-1 bg-gradient-to-t from-purple-500 to-blue-500 rounded-full"
                animate={{
                  height: isRecording || isListening 
                    ? `${Math.random() * 100}%` 
                    : '10%'
                }}
                transition={{ duration: 0.1 }}
              />
            ))}
          </div>

          {/* Status Text */}
          <div className="text-center mt-4">
            <p className="text-lg font-medium text-gray-800">
              {isRecording 
                ? 'Recording...' 
                : isListening 
                  ? 'Listening...' 
                  : 'Ready to listen'
              }
            </p>
            <p className="text-sm text-gray-500">
              {processingTime > 0 && `${processingTime.toFixed(1)}s`}
            </p>
          </div>
        </div>

        {/* Live Transcription */}
        {currentTranscription && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-gray-50 rounded-lg"
          >
            <h3 className="text-sm font-medium text-gray-600 mb-2">Live Transcription</h3>
            <p className="text-gray-800 italic">"{currentTranscription}"</p>
          </motion.div>
        )}

        {/* Processing Steps */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-600 mb-3">Processing Steps</h3>
          <div className="space-y-2">
            {processingSteps.map((step, index) => {
              const IconComponent = step.icon;
              return (
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className={`flex items-center space-x-3 p-3 rounded-lg transition-all ${getStatusColor(step.status)}`}
                >
                  {getStatusIcon(step.status)}
                  <IconComponent className="w-4 h-4" />
                  <span className="text-sm font-medium">{step.label}</span>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Voice Activity Indicator */}
        {voiceActivity && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mb-6 p-3 bg-green-50 border border-green-200 rounded-lg"
          >
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm text-green-700">Voice activity detected</span>
            </div>
          </motion.div>
        )}

        {/* Controls */}
        <div className="flex space-x-3">
          {!isRecording && !isListening ? (
            <>
              <button
                onClick={onStartRecording}
                className="flex-1 flex items-center justify-center space-x-2 py-3 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
              >
                <Mic className="w-5 h-5" />
                <span>Record</span>
              </button>
              <button
                onClick={onStartListening}
                className="flex-1 flex items-center justify-center space-x-2 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              >
                <Activity className="w-5 h-5" />
                <span>Listen</span>
              </button>
            </>
          ) : (
            <button
              onClick={isRecording ? onStopRecording : onStopListening}
              className="flex-1 flex items-center justify-center space-x-2 py-3 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
            >
              <MicOff className="w-5 h-5" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* Processing Stats */}
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-purple-600">
                {Math.round(audioLevel)}%
              </p>
              <p className="text-xs text-gray-500">Audio Level</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-blue-600">
                {processingTime.toFixed(1)}s
              </p>
              <p className="text-xs text-gray-500">Processing Time</p>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default VoiceProcessingWindow;
