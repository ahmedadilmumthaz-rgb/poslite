// BoliFlow API — Uploads Module
// Handles file uploads (product images) via MinIO

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { uploadFile, getFileStream, isConfigured } from '../../services/minio';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

export async function uploadRoutes(fastify: FastifyInstance) {
  // ── POST /api/uploads — Upload a file ──
  fastify.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isConfigured()) {
      return reply.status(503).send({ error: 'File storage not configured (MinIO)' });
    }

    try {
      const data = await request.file();
      if (!data) {
        return reply.status(400).send({ error: 'No file provided' });
      }

      const contentType = data.mimetype;
      if (!ALLOWED_TYPES.includes(contentType)) {
        return reply.status(400).send({ error: `Invalid file type: ${contentType}. Allowed: ${ALLOWED_TYPES.join(', ')}` });
      }

      const chunks: Buffer[] = [];
      let totalSize = 0;

      for await (const chunk of data.file) {
        totalSize += chunk.length;
        if (totalSize > MAX_SIZE) {
          return reply.status(413).send({ error: 'File too large (max 5MB)' });
        }
        chunks.push(chunk);
      }

      const buffer = Buffer.concat(chunks);
      const ext = data.filename.split('.').pop() || 'jpg';
      const key = `products/${randomUUID()}.${ext}`;

      const url = await uploadFile(buffer, key, contentType);

      return reply.send({ url, key, contentType, size: buffer.length });
    } catch (err: any) {
      fastify.log.error('[Upload] Failed:', err.message);
      return reply.status(500).send({ error: 'Upload failed' });
    }
  });

  // ── GET /api/uploads/files/:bucket/* — Serve a file (key may contain slashes) ──
  fastify.get('/files/:bucket/*', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isConfigured()) {
      return reply.status(503).send({ error: 'File storage not configured' });
    }

    try {
      const params = request.params as { bucket: string; '*': string };
      const key = params['*'];
      const stream = await getFileStream(key);

      const ext = (key.split('.').pop() || '').toLowerCase();
      const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

      reply.header('Content-Type', contentType);
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      reply.header('Access-Control-Allow-Origin', '*');

      return reply.send(stream);
    } catch (err: any) {
      if (err.code === 'NoSuchKey' || err.message?.includes('NoSuchKey')) {
        return reply.status(404).send({ error: 'File not found' });
      }
      fastify.log.error('[Upload] Serve failed:', err.message);
      return reply.status(500).send({ error: 'Failed to serve file' });
    }
  });
}
