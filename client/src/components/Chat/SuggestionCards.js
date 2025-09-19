import React from 'react';
import { motion } from 'framer-motion';
import { 
  Calendar, 
  CheckSquare, 
  MessageSquare, 
  Bell, 
  Clock, 
  Zap,
  ArrowRight,
  Lightbulb
} from 'lucide-react';

const SuggestionCards = ({ suggestions, onSuggestionClick }) => {
  const defaultSuggestions = [
    {
      id: 'schedule-meeting',
      title: 'Schedule a meeting',
      description: 'Book time with your team',
      icon: Calendar,
      category: 'schedule',
      action: 'Schedule a team meeting for next week'
    },
    {
      id: 'create-task',
      title: 'Create a task',
      description: 'Add something to your to-do list',
      icon: CheckSquare,
      category: 'task',
      action: 'Create a task for reviewing the quarterly report'
    },
    {
      id: 'send-message',
      title: 'Send a message',
      description: 'Reach out to someone',
      icon: MessageSquare,
      category: 'communication',
      action: 'Send a message to John about the project update'
    },
    {
      id: 'set-reminder',
      title: 'Set a reminder',
      description: 'Don\'t forget important things',
      icon: Bell,
      category: 'reminder',
      action: 'Remind me to call the dentist tomorrow at 2 PM'
    }
  ];

  const displaySuggestions = suggestions.length > 0 ? suggestions : defaultSuggestions;

  const getCategoryColor = (category) => {
    const colors = {
      schedule: 'from-blue-500 to-blue-600',
      task: 'from-green-500 to-green-600',
      communication: 'from-purple-500 to-purple-600',
      reminder: 'from-orange-500 to-orange-600',
      automation: 'from-indigo-500 to-indigo-600',
      delegation: 'from-pink-500 to-pink-600',
      preference: 'from-gray-500 to-gray-600',
      casual: 'from-teal-500 to-teal-600',
      urgent: 'from-red-500 to-red-600'
    };
    return colors[category] || 'from-gray-500 to-gray-600';
  };

  const getCategoryIcon = (category) => {
    const icons = {
      schedule: Calendar,
      task: CheckSquare,
      communication: MessageSquare,
      reminder: Bell,
      automation: Zap,
      delegation: MessageSquare,
      preference: Settings,
      casual: MessageSquare,
      urgent: Clock
    };
    return icons[category] || Lightbulb;
  };

  return (
    <div className="p-4">
      <div className="flex items-center space-x-2 mb-4">
        <Lightbulb className="w-5 h-5 text-yellow-500" />
        <h3 className="text-sm font-medium text-gray-700">Proactive Suggestions</h3>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {displaySuggestions.slice(0, 4).map((suggestion, index) => {
          const IconComponent = suggestion.icon || getCategoryIcon(suggestion.category);
          
          return (
            <motion.div
              key={suggestion.id || index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSuggestionClick(suggestion.action || suggestion.title)}
              className="group cursor-pointer"
            >
              <div className="bg-white/80 backdrop-blur-sm rounded-xl p-4 border border-white/20 shadow-sm hover:shadow-md transition-all duration-300">
                {/* Icon */}
                <div className={`w-12 h-12 rounded-lg bg-gradient-to-r ${getCategoryColor(suggestion.category)} flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300`}>
                  <IconComponent className="w-6 h-6 text-white" />
                </div>

                {/* Content */}
                <div>
                  <h4 className="font-medium text-gray-800 text-sm mb-1 group-hover:text-gray-900 transition-colors">
                    {suggestion.title}
                  </h4>
                  <p className="text-xs text-gray-600 mb-3 line-clamp-2">
                    {suggestion.description}
                  </p>
                  
                  {/* Action Arrow */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500 capitalize">
                      {suggestion.category}
                    </span>
                    <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-gray-600 group-hover:translate-x-1 transition-all duration-300" />
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className="mt-4 pt-4 border-t border-white/20">
        <div className="flex flex-wrap gap-2">
          {[
            'What\'s on my calendar today?',
            'Create a reminder for 3 PM',
            'Schedule a dentist appointment',
            'Send email to team about meeting'
          ].map((quickAction, index) => (
            <motion.button
              key={index}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5 + index * 0.1 }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onSuggestionClick(quickAction)}
              className="px-3 py-2 bg-white/50 text-gray-700 text-xs rounded-full border border-white/30 hover:bg-white/70 hover:border-white/50 transition-all duration-300"
            >
              {quickAction}
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SuggestionCards;
