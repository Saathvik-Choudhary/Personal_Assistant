const knex = require('knex');
const logger = require('../utils/logger');

const config = {
  client: 'pg',
  connection: {
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  },
  migrations: {
    directory: './migrations'
  },
  seeds: {
    directory: './seeds'
  },
  pool: {
    min: 2,
    max: 10
  }
};

const db = knex(config);

async function connectDB() {
  try {
    await db.raw('SELECT 1');
    logger.info('Database connected successfully');
    
    // Run migrations
    await db.migrate.latest();
    logger.info('Database migrations completed');
    
    return db;
  } catch (error) {
    logger.error('Database connection failed:', error);
    throw error;
  }
}

module.exports = { db, connectDB };
