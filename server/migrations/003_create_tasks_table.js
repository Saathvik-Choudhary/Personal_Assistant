exports.up = function(knex) {
  return knex.schema.createTable('tasks', function(table) {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable();
    table.string('title').notNullable();
    table.text('description');
    table.enum('status', ['pending', 'in_progress', 'completed', 'cancelled']).defaultTo('pending');
    table.enum('priority', ['low', 'medium', 'high', 'urgent']).defaultTo('medium');
    table.timestamp('due_date');
    table.json('tags').defaultTo('[]');
    table.json('metadata').defaultTo('{}');
    table.timestamps(true, true);
    
    table.foreign('user_id').references('id').inTable('users').onDelete('CASCADE');
    table.index(['user_id', 'status']);
    table.index(['user_id', 'due_date']);
    table.index(['status']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('tasks');
};
