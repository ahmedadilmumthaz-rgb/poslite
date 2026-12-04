// BoliFlow API — Uploads Module
// Handles file uploads (product images, logos) via AWS S3 / R2 protocol

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { uploadFile, getFileStream, isConfigured, presignPut, getBucket } from '../../services/storage';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};

export async function uploadRoutes(fastify: FastifyInstance) {
  // ── POST /api/uploads — Upload a file directly via multipart ──
  fastify.post('/', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isConfigured()) {
      return reply.status(503).send({ error: 'File storage not configured' });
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

      const buffer = await data.toBuffer();
      if (buffer.length > MAX_SIZE) {
        return reply.status(413).send({ error: 'File too large (max 5MB)' });
      }

      const rawExt = data.filename.split('.').pop() || 'webp';
      const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '');
      const rawBaseName = data.filename.replace(/\.[^/.]+$/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanName = rawBaseName.slice(0, 30) || 'item';
      const key = `${cleanName}-${randomUUID().slice(0, 8)}.${ext}`;

      const url = await uploadFile(buffer, key, contentType);

      return reply.send({
        url,
        key,
        bucket: getBucket(),
        contentType,
        size: buffer.length
      });
    } catch (err: any) {
      fastify.log.error('[Upload] Failed:', err);
      return reply.status(500).send({ error: err.message || 'Upload failed' });
    }
  });

  // ── POST /api/uploads/presign-put — Generate presigned PUT URL for direct browser uploads ──
  fastify.post('/presign-put', {
    preHandler: [fastify.authenticate],
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isConfigured()) {
      return reply.status(503).send({ error: 'File storage not configured' });
    }

    try {
      const body = (request.body || {}) as { key?: string; contentType?: string; folder?: string };
      const folder = body.folder || 'assets';
      const key = body.key || `${folder}/${randomUUID()}`;
      const contentType = body.contentType || 'application/octet-stream';

      const url = await presignPut(key, contentType);
      return reply.send({ url, key, bucket: getBucket() });
    } catch (err: any) {
      fastify.log.error('[Upload] Presign PUT failed:', err.message);
      return reply.status(500).send({ error: 'Failed to generate upload URL' });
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
