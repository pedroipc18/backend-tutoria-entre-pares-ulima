import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis;

/**
 * Instancia singleton de PrismaClient para PostgreSQL (local, Neon o Render).
 * Evita abrir múltiples pools de conexiones durante reinicios en desarrollo.
 */
export const prisma =
  globalForPrisma.__prismaClient ||
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['error', 'warn'] : ['error'],
  });

if (env.nodeEnv !== 'production') {
  globalForPrisma.__prismaClient = prisma;
}

export async function testDatabaseConnection() {
  await prisma.$queryRaw`SELECT 1`;
}

export async function runTransaction(callback) {
  return prisma.$transaction(callback);
}
