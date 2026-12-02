import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis;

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
