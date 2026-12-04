// BoliFlow API — Server-Sent Events (SSE) Real-Time Hub
// Broadcasts events (orders, KDS bumps, table updates, reservations) to connected terminals per tenant

import { FastifyReply, FastifyRequest } from 'fastify';

interface SSEClient {
  id: string;
  tenantId: string;
  userId?: string;
  outletId?: string;
  reply: FastifyReply;
}

class SSEService {
  private clients: Map<string, Set<SSEClient>> = new Map();
  private pingInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.startHeartbeat();
  }

  /**
   * Registers an open SSE connection for a given tenant
   */
  addClient(tenantId: string, request: FastifyRequest, reply: FastifyReply, meta?: { userId?: string; outletId?: string }): void {
    const rawRes = reply.raw;
    const clientId = `sse-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    // Set SSE headers
    rawRes.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    const client: SSEClient = {
      id: clientId,
      tenantId,
      userId: meta?.userId,
      outletId: meta?.outletId,
      reply,
    };

    if (!this.clients.has(tenantId)) {
      this.clients.set(tenantId, new Set());
    }
    this.clients.get(tenantId)!.add(client);

    // Initial handshake packet
    rawRes.write(`event: connected\ndata: ${JSON.stringify({ clientId, tenantId, timestamp: new Date().toISOString() })}\n\n`);

    // Clean up on disconnect
    request.raw.on('close', () => {
      this.removeClient(tenantId, client);
    });
  }

  /**
   * Removes a disconnected client
   */
  removeClient(tenantId: string, client: SSEClient): void {
    const tenantClients = this.clients.get(tenantId);
    if (tenantClients) {
      tenantClients.delete(client);
      if (tenantClients.size === 0) {
        this.clients.delete(tenantId);
      }
    }
  }

  /**
   * Broadcasts an event with JSON payload to all connected clients in a tenant
   */
  broadcast(tenantId: string, event: string, data: any): void {
    const tenantClients = this.clients.get(tenantId);
    if (!tenantClients || tenantClients.size === 0) return;

    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of tenantClients) {
      try {
        client.reply.raw.write(payload);
      } catch (err) {
        console.warn(`[SSE] Failed writing to client ${client.id}:`, err);
        this.removeClient(tenantId, client);
      }
    }
  }

  /**
   * Keep-alive 20-second heartbeat ping to prevent TCP connection timeouts
   */
  private startHeartbeat(): void {
    if (this.pingInterval) return;
    this.pingInterval = setInterval(() => {
      for (const [tenantId, tenantClients] of this.clients.entries()) {
        for (const client of tenantClients) {
          try {
            client.reply.raw.write(': ping\n\n');
          } catch {
            this.removeClient(tenantId, client);
          }
        }
      }
    }, 20000);
  }

  getActiveClientCount(tenantId?: string): number {
    if (tenantId) {
      return this.clients.get(tenantId)?.size || 0;
    }
    let total = 0;
    for (const set of this.clients.values()) {
      total += set.size;
    }
    return total;
  }
}

export const sseService = new SSEService();
