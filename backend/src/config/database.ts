// BoliFlow API — Prisma Database Client

import { PrismaClient } from '@prisma/client';
import { getEnv } from './env';

let prisma: PrismaClient;

export function getPrisma(): PrismaClient {
  if (!prisma) {
    const env = getEnv();
    prisma = new PrismaClient({
      log: env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  }
  return prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
  }
}
