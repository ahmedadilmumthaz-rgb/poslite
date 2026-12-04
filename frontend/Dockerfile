# ── Stage 1: Assemble the static site ──
# build.js uses only Node core modules (fs), so no npm install is required.
FROM node:20-alpine AS build
WORKDIR /app

COPY build.js ./
COPY index.html cfd.html kiosk.html order.html receipt.html ./
COPY js/ ./js/
COPY css/ ./css/
COPY src/ ./src/
COPY vendor/ ./vendor/

RUN node build.js

# ── Stage 2: Serve with nginx ──
FROM nginx:alpine

# Copy built output
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx config
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
