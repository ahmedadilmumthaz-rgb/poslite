// BoliFlow API — Prisma Plugin for Fastify

import fp from 'fastify-plugin';
import { FastifyInstance } from 'fastify';
import { PrismaClient } from '@prisma/client';
import { getPrisma, disconnectPrisma } from '../config/database';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

export const prismaPlugin = fp(async (fastify: FastifyInstance) => {
  const prisma = getPrisma();

  fastify.decorate('prisma', prisma);

  fastify.addHook('onClose', async () => {
    await disconnectPrisma();
  });
}, { name: 'prisma-plugin' });
