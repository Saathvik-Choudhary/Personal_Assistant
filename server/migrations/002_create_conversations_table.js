exports.up = function(knex) {
  return knex.schema.createTable('conversations', function(table) {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable();
    table.string('session_id').notNullable();
    table.text('user_message').notNullable();
    table.text('assistant_response').notNullable();
    table.json('intent').defaultTo('{}');
    table.json('entities').defaultTo('{}');
    table.json('actions').defaultTo('[]');
    table.json('metadata').defaultTo('{}');
    table.decimal('confidence', 3, 2).defaultTo(0.0);
    table.timestamps(true, true);
    
    table.foreign('user_id').references('id').inTable('users').onDelete('CASCADE');
    table.index(['user_id', 'created_at']);
    table.index(['session_id']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('conversations');
};
