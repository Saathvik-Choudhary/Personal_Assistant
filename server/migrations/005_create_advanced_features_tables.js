exports.up = function(knex) {
  return knex.schema
    // Enhanced memory and context system
    .createTable('user_memories', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.text('memory_type').notNullable(); // 'preference', 'pattern', 'context', 'fact'
      table.text('content').notNullable();
      table.jsonb('metadata').defaultTo('{}');
      table.decimal('importance', 3, 2).defaultTo(0.5); // 0.0 to 1.0
      table.timestamp('last_accessed').defaultTo(knex.fn.now());
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'memory_type']);
      table.index(['user_id', 'importance']);
    })
    
    // Workflow automation system
    .createTable('workflows', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('name').notNullable();
      table.text('description');
      table.text('trigger_type').notNullable(); // 'manual', 'scheduled', 'event', 'voice'
      table.jsonb('trigger_config').defaultTo('{}');
      table.jsonb('steps').notNullable(); // Array of workflow steps
      table.boolean('is_active').defaultTo(true);
      table.integer('execution_count').defaultTo(0);
      table.timestamp('last_executed');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'is_active']);
    })
    
    // Workflow executions log
    .createTable('workflow_executions', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('workflow_id').references('id').inTable('workflows').onDelete('CASCADE');
      table.string('status').notNullable(); // 'running', 'completed', 'failed', 'cancelled'
      table.jsonb('input_data').defaultTo('{}');
      table.jsonb('output_data').defaultTo('{}');
      table.text('error_message');
      table.integer('execution_time_ms');
      table.timestamp('started_at').defaultTo(knex.fn.now());
      table.timestamp('completed_at');
      table.index(['workflow_id', 'status']);
    })
    
    // Document processing system
    .createTable('documents', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('filename').notNullable();
      table.string('file_type').notNullable(); // 'pdf', 'docx', 'txt', 'image'
      table.string('mime_type').notNullable();
      table.bigInteger('file_size').notNullable();
      table.string('storage_path').notNullable();
      table.text('extracted_text');
      table.jsonb('metadata').defaultTo('{}');
      table.jsonb('analysis_results').defaultTo('{}');
      table.boolean('is_processed').defaultTo(false);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'file_type']);
    })
    
    // Document analysis results
    .createTable('document_analyses', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.string('analysis_type').notNullable(); // 'summary', 'quiz', 'qa', 'sentiment'
      table.text('result').notNullable();
      table.jsonb('metadata').defaultTo('{}');
      table.decimal('confidence', 3, 2).defaultTo(0.8);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.index(['document_id', 'analysis_type']);
    })
    
    // Computer vision and image processing
    .createTable('images', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('filename').notNullable();
      table.string('image_type').notNullable(); // 'screenshot', 'upload', 'camera'
      table.string('mime_type').notNullable();
      table.bigInteger('file_size').notNullable();
      table.string('storage_path').notNullable();
      table.text('description');
      table.jsonb('vision_analysis').defaultTo('{}');
      table.jsonb('ocr_results').defaultTo('{}');
      table.boolean('is_processed').defaultTo(false);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'image_type']);
    })
    
    // Integration connections (Google, Microsoft, etc.)
    .createTable('integrations', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('service_name').notNullable(); // 'google', 'microsoft', 'slack', 'github'
      table.string('service_type').notNullable(); // 'calendar', 'email', 'drive', 'chat'
      table.jsonb('credentials').notNullable(); // Encrypted credentials
      table.jsonb('config').defaultTo('{}');
      table.boolean('is_active').defaultTo(true);
      table.timestamp('last_sync');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'service_name']);
      table.unique(['user_id', 'service_name', 'service_type']);
    })
    
    // Proactive suggestions and patterns
    .createTable('user_patterns', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('pattern_type').notNullable(); // 'schedule', 'task', 'communication', 'preference'
      table.jsonb('pattern_data').notNullable();
      table.decimal('confidence', 3, 2).defaultTo(0.5);
      table.integer('occurrence_count').defaultTo(1);
      table.timestamp('first_observed').defaultTo(knex.fn.now());
      table.timestamp('last_observed').defaultTo(knex.fn.now());
      table.index(['user_id', 'pattern_type']);
    })
    
    // Proactive suggestions
    .createTable('proactive_suggestions', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('suggestion_type').notNullable();
      table.text('title').notNullable();
      table.text('description').notNullable();
      table.jsonb('action_data').defaultTo('{}');
      table.string('status').defaultTo('pending'); // 'pending', 'accepted', 'dismissed', 'executed'
      table.decimal('priority', 3, 2).defaultTo(0.5);
      table.timestamp('suggested_at').defaultTo(knex.fn.now());
      table.timestamp('expires_at');
      table.index(['user_id', 'status']);
    })
    
    // Enhanced conversation context
    .createTable('conversation_contexts', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('session_id').notNullable();
      table.jsonb('context_data').notNullable();
      table.jsonb('entities').defaultTo('{}');
      table.jsonb('intents').defaultTo('{}');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'session_id']);
    })
    
    // Team collaboration features
    .createTable('teams', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('name').notNullable();
      table.text('description');
      table.uuid('owner_id').references('id').inTable('users').onDelete('CASCADE');
      table.jsonb('settings').defaultTo('{}');
      table.boolean('is_active').defaultTo(true);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
    })
    
    .createTable('team_members', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('team_id').references('id').inTable('teams').onDelete('CASCADE');
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('role').defaultTo('member'); // 'owner', 'admin', 'member'
      table.jsonb('permissions').defaultTo('{}');
      table.timestamp('joined_at').defaultTo(knex.fn.now());
      table.unique(['team_id', 'user_id']);
    })
    
    // Shared workflows and resources
    .createTable('shared_workflows', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('workflow_id').references('id').inTable('workflows').onDelete('CASCADE');
      table.uuid('team_id').references('id').inTable('teams').onDelete('CASCADE');
      table.boolean('is_public').defaultTo(false);
      table.timestamp('shared_at').defaultTo(knex.fn.now());
    })
    
    // Analytics and insights
    .createTable('user_analytics', table => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
      table.string('metric_type').notNullable();
      table.jsonb('metric_data').notNullable();
      table.date('date').notNullable();
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.index(['user_id', 'metric_type', 'date']);
    });
};

exports.down = function(knex) {
  return knex.schema
    .dropTableIfExists('user_analytics')
    .dropTableIfExists('shared_workflows')
    .dropTableIfExists('team_members')
    .dropTableIfExists('teams')
    .dropTableIfExists('conversation_contexts')
    .dropTableIfExists('proactive_suggestions')
    .dropTableIfExists('user_patterns')
    .dropTableIfExists('integrations')
    .dropTableIfExists('images')
    .dropTableIfExists('document_analyses')
    .dropTableIfExists('documents')
    .dropTableIfExists('workflow_executions')
    .dropTableIfExists('workflows')
    .dropTableIfExists('user_memories');
};
