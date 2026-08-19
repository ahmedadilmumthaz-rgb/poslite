// BoliFlow API — Type Definitions

import { FastifyRequest } from 'fastify';

export interface JwtPayload {
  id: string;
  tenantId: string;
  email: string;
  role: string;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    tenantId: string;
  }
}
