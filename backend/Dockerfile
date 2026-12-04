FROM node:20-alpine AS base
WORKDIR /app

# Install openssl first so prisma detectsthe right binary target
RUN apk add --no-cache openssl

# Install ALL dependencies (including typescript for build)
COPY package.json package-lock.json ./
RUN npm ci

# Copy prisma schema and generate client AFTER openssl is available
COPY prisma ./prisma/
RUN npx prisma generate

# Copy source and build
COPY src ./src/
COPY tsconfig.json ./
RUN npx tsc

# Production stage
FROM node:20-alpine AS production
WORKDIR /app

RUN apk add --no-cache openssl

COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/dist ./dist
COPY --from=base /app/prisma ./prisma
COPY --from=base /app/package.json ./
COPY docker-entrypoint.sh ./

RUN npm prune --omit=dev \
 && npm install -g prisma@5.22.0 tsx@4.19.2 \
 && chmod +x docker-entrypoint.sh

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "dist/app.js"]
