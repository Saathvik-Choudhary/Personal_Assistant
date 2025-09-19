exports.up = function(knex) {
  return knex.schema.createTable('events', function(table) {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable();
    table.string('title').notNullable();
    table.text('description');
    table.timestamp('start_time').notNullable();
    table.timestamp('end_time').notNullable();
    table.string('location');
    table.json('attendees').defaultTo('[]');
    table.enum('status', ['scheduled', 'confirmed', 'cancelled', 'completed']).defaultTo('scheduled');
    table.json('metadata').defaultTo('{}');
    table.timestamps(true, true);
    
    table.foreign('user_id').references('id').inTable('users').onDelete('CASCADE');
    table.index(['user_id', 'start_time']);
    table.index(['start_time', 'end_time']);
    table.index(['status']);
  });
};

exports.down = function(knex) {
  return knex.schema.dropTable('events');
};
