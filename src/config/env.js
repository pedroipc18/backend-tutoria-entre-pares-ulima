import dotenv from 'dotenv';

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  databaseUrl:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/tutorias_ulima',
  dbSsl: process.env.DB_SSL === 'true',
  dbSync: process.env.DB_SYNC === 'true',
  jwtSecret: process.env.JWT_SECRET || 'dev_secret_tutorias_ulima_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
