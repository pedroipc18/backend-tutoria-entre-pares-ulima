import { Sequelize } from 'sequelize';
import { env } from './env.js';

function shouldUseSsl(connectionString) {
  if (env.dbSsl) return true;
  if (!connectionString) return false;
  const lower = connectionString.toLowerCase();
  if (
    lower.includes('sslmode=require') ||
    lower.includes('sslmode=verify') ||
    lower.includes('neon.tech') ||
    lower.includes('render.com') ||
    lower.includes('dpg-')
  ) {
    return true;
  }
  const isLocal = lower.includes('localhost') || lower.includes('127.0.0.1');
  return !isLocal && env.nodeEnv === 'production';
}

const useSsl = shouldUseSsl(env.databaseUrl);

export const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  logging: env.nodeEnv === 'development' ? false : false,
  dialectOptions: useSsl
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : {},
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

export async function testDatabaseConnection() {
  await sequelize.authenticate();
}
