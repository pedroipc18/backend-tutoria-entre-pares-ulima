import dotenv from 'dotenv';

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  databaseUrl:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/tutorias_ulima',
  jwtSecret: process.env.JWT_SECRET || 'dev_secret_tutorias_ulima_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  email: {
    brevoApiKey: process.env.BREVO_API_KEY || '',
    fromEmail: process.env.EMAIL_FROM || process.env.SMTP_USER || 'no-reply@ulima.edu.pe',
    fromName: process.env.EMAIL_FROM_NAME || 'Tutorías entre Pares ULima',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Tutorías entre Pares ULima <no-reply@ulima.edu.pe>',
  },
};
