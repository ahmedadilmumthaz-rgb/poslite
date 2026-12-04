# BoliFlow POS — Deployment Guide

Complete step-by-step guide to deploy BoliFlow POS to production.

> ⚠️ **Preferred production path (2026):** bare-metal Ubuntu 24.04 + systemd + nginx.
> See [`deploy/baremetal/`](deploy/baremetal/) — run `scripts/deploy.sh setup` on the VPS.
> Domains are 3rd-level only: `app.boliflow.com` / `api.boliflow.com` (no `*.l.boliflow.com`).
> TLS terminates at nginx with a **Cloudflare origin certificate**.

**Choose your deployment method:**
- **[Method A: Docker Compose](#method-a-docker-compose)** — Local development / eval
- **[Method B: Bare Metal](#method-b-bare-metal)** — Direct install on VPS (recommended for production)

---

## Prerequisites (Both Methods)

- VPS with Ubuntu 22.04+ (minimum 2GB RAM, 20GB SSD)
- Domain: `boliflow.com` with DNS access
- Mailgun account (for system emails)
- SSH root access to VPS

---

# Method A: Docker Compose

Containerized deployment using Docker.

## A1. Server Setup

### A1.1 SSH into your VPS

```bash
ssh root@YOUR_VPS_IP
```

### A1.2 Install Docker

```bash
# Update system
apt update && apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com | sh

# Install Docker Compose
apt install -y docker-compose-plugin

# Verify
docker --version
docker compose version
```

### A1.3 Create deployment directory

```bash
mkdir -p /opt/boliflow
cd /opt/boliflow
```

---

## A2. Get the Code

### Option A: Clone from Git

```bash
git clone https://github.com/youruser/POSlite.git .
```

### Option B: Upload via SCP (from your local machine)

```bash
scp -r /Users/ahmedadil/Documents/POSlite/* root@YOUR_VPS_IP:/opt/boliflow/
```

---

## A3. DNS Configuration

Set these DNS records **before** deploying (HTTPS won't work without them):

```
Type    Name                     Value
A       app.boliflow.com       YOUR_VPS_IP
A       api.boliflow.com       YOUR_VPS_IP
A       cdn.boliflow.com     YOUR_VPS_IP
A       status.boliflow.com    YOUR_VPS_IP
```

**Or use wildcard** (simpler):
```
A       *.boliflow.com         YOUR_VPS_IP
```

### Verify DNS

```bash
# On VPS:
dig app.boliflow.com +short
# Should return YOUR_VPS_IP

# Or from local machine:
nslookup app.boliflow.com
```

> **Note:** DNS propagation can take 5-30 minutes. Wait until all subdomains resolve before proceeding.

---

## A4. Environment Configuration

### A4.1 Generate secrets

```bash
# Generate random strings (run on VPS)
echo "JWT_SECRET=$(openssl rand -hex 32)"
echo "REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "MINIO_ROOT_PASSWORD=$(openssl rand -hex 24)"
```

Save these values — you'll need them in the next step.

### A4.2 Create production .env

```bash
cp .env.example .env
nano .env
```

Fill in the values:

```bash
# ── Database ──
POSTGRES_DB=boliflow
POSTGRES_USER=boliflow
POSTGRES_PASSWORD=YOUR_GENERATED_PASSWORD_HERE

# ── JWT ──
JWT_SECRET=YOUR_GENERATED_JWT_SECRET_HERE
REFRESH_TOKEN_SECRET=YOUR_GENERATED_REFRESH_SECRET_HERE

# ── Server ──
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
API_PORT=3000
CADDY_DOMAIN=boliflow.com
FRONTEND_URL=https://app.boliflow.com

# ── MinIO ──
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=YOUR_GENERATED_MINIO_PASSWORD_HERE

# ── Mailgun ──
MAILGUN_API_KEY=key-YOUR_MAILGUN_API_KEY
MAILGUN_DOMAIN=opt.boliflow.com
MAILGUN_FROM_NAME=BoliFlow
MAILGUN_FROM_EMAIL=noreply@opt.boliflow.com

# ── Monitoring ──
MONITOR_PORT=3001
BACKUP_PORT=8081
```

### A4.3 Verify .env

```bash
cat .env | grep -v "^#" | grep -v "^$" | head -20
```

---

## A5. Build & Deploy

### A5.1 Build all services

```bash
cd /opt/boliflow
docker compose up -d --build
```

This builds:
- `boliflow-api` — Fastify backend
- `boliflow-frontend` — Nginx with SPA
- `boliflow-caddy` — HTTPS reverse proxy
- `boliflow-postgres` — PostgreSQL 16
- `boliflow-redis` — Redis 7
- `boliflow-minio` — S3 storage
- `boliflow-monitor` — Uptime Kuma
- `boliflow-backup` — Nightly backups

### A5.2 Wait for services to be healthy

```bash
# Watch status
docker compose ps

# Wait ~30 seconds, then check
docker compose ps --format "table {{.Name}}\t{{.Status}}"
```

Expected output:
```
NAME                 STATUS
boliflow-api         Up (healthy)
boliflow-caddy       Up
boliflow-frontend    Up
boliflow-minio       Up (healthy)
boliflow-monitor     Up
boliflow-postgres    Up (healthy)
boliflow-redis       Up (healthy)
boliflow-backup      Up (healthy)
```

### A5.3 Verify HTTPS is working

```bash
# Test from VPS
curl -s https://app.boliflow.com
curl -s https://api.boliflow.com/api/health
curl -s https://api.boliflow.com/admin/system/quick
```

---

## A6. Database Setup

### A6.1 Run Prisma migrations

```bash
docker compose exec api npx prisma migrate deploy
```

### A6.2 Seed demo data

```bash
docker compose exec api npx prisma db seed
```

### A6.3 Verify

```bash
docker compose exec api npx prisma migrate status
# Should show: "Database schema is up to date"
```

---

## A7. Backup Configuration

### A7.1 Nightly backups (already running)

The `boliflow-backup` service runs daily:
- PostgreSQL dump at 2:00 AM
- Keeps 14 days of daily backups
- Keeps 4 weeks of weekly backups
- Keeps 6 months of monthly backups

### A7.2 Manual backup

```bash
docker compose exec postgres pg_dump -U boliflow boliflow | gzip > backup_$(date +%Y%m%d).sql.gz
```

### A7.3 Restore from backup

```bash
# Decompress
gunzip backup_20260820.sql.gz

# Restore
docker compose exec -T postgres psql -U boliflow boliflow < backup_20260820.sql

# Verify
docker compose exec api npx prisma db seed
```

---

## A8. Common Docker Operations

### Restart services

```bash
docker compose restart              # All
docker compose restart api          # Specific
docker compose restart caddy        # After Caddyfile changes
```

### Update code

```bash
cd /opt/boliflow
git pull
docker compose up -d --build api frontend
```

### View logs

```bash
docker compose logs -f              # All
docker compose logs -f api          # Specific
docker compose logs --tail 100 api  # Last 100 lines
```

### Check disk usage

```bash
docker system df
du -sh /opt/boliflow/
```

### Clean up

```bash
docker compose down                 # Stop all
docker system prune -af             # Remove unused images
docker volume prune                 # Remove unused volumes
```

---

# Method B: Bare Metal

Direct installation on VPS without Docker. More control, fewer dependencies.

## B1. Server Setup

### B1.1 SSH into your VPS

```bash
ssh root@YOUR_VPS_IP
```

### B1.2 Install system packages

```bash
# Update system
apt update && apt upgrade -y

# Install essentials
apt install -y curl wget git build-essential

# Install Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# Verify
node --version    # v20.x
npm --version     # 10.x

# Install PostgreSQL 16
apt install -y postgresql postgresql-contrib

# Install Redis
apt install -y redis-server

# Install Nginx
apt install -y nginx

# Install Certbot (for SSL)
apt install -y certbot python3-certbot-nginx
```

### B1.3 Create deployment directory

```bash
mkdir -p /opt/boliflow
cd /opt/boliflow
```

---

## B2. Get the Code

### Option A: Clone from Git

```bash
git clone https://github.com/youruser/POSlite.git .
```

### Option B: Upload via SCP (from your local machine)

```bash
scp -r /Users/ahmedadil/Documents/POSlite/* root@YOUR_VPS_IP:/opt/boliflow/
```

---

## B3. DNS Configuration

Set these DNS records **before** deploying (HTTPS won't work without them):

```
Type    Name                     Value
A       app.boliflow.com       YOUR_VPS_IP
A       api.boliflow.com       YOUR_VPS_IP
A       cdn.boliflow.com     YOUR_VPS_IP
A       status.boliflow.com    YOUR_VPS_IP
```

**Or use wildcard** (simpler):
```
A       *.boliflow.com         YOUR_VPS_IP
```

### Verify DNS

```bash
# On VPS:
dig app.boliflow.com +short
# Should return YOUR_VPS_IP

# Or from local machine:
nslookup app.boliflow.com
```

> **Note:** DNS propagation can take 5-30 minutes. Wait until all subdomains resolve before proceeding.

---

## B4. Environment Configuration

### B4.1 Generate secrets

```bash
# Generate random strings (run on VPS)
JWT_SECRET=$(openssl rand -hex 32)
REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -hex 24)
```

Save these values — you'll need them in the next step.

### B4.2 Create production .env

```bash
cp .env.example .env
nano .env
```

Fill in the values:

```bash
# ── Database ──
POSTGRES_DB=boliflow
POSTGRES_USER=boliflow
POSTGRES_PASSWORD=YOUR_GENERATED_PASSWORD_HERE
DATABASE_URL=postgresql://boliflow:YOUR_GENERATED_PASSWORD_HERE@localhost:5432/boliflow?schema=public

# ── JWT ──
JWT_SECRET=YOUR_GENERATED_JWT_SECRET_HERE
JWT_EXPIRES_IN=7d
REFRESH_TOKEN_SECRET=YOUR_GENERATED_REFRESH_SECRET_HERE

# ── Server ──
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
API_PORT=3000
CADDY_DOMAIN=boliflow.com
FRONTEND_URL=https://app.boliflow.com

# ── Redis ──
REDIS_URL=redis://localhost:6379

# ── Mailgun ──
MAILGUN_API_KEY=key-YOUR_MAILGUN_API_KEY
MAILGUN_DOMAIN=opt.boliflow.com
MAILGUN_FROM_NAME=BoliFlow
MAILGUN_FROM_EMAIL=noreply@opt.boliflow.com
```

### B4.3 Verify .env

```bash
cat .env | grep -v "^#" | grep -v "^$" | head -20
```

---

## B5. PostgreSQL Setup

### B5.1 Configure PostgreSQL

```bash
# Switch to postgres user
su - postgres

# Create database and user
psql -c "CREATE USER boliflow WITH PASSWORD 'YOUR_GENERATED_PASSWORD_HERE';"
psql -c "CREATE DATABASE boliflow OWNER boliflow;"
psql -c "GRANT ALL PRIVILEGES ON DATABASE boliflow TO boliflow;"

# Exit postgres user
exit
```

### B5.2 Configure PostgreSQL authentication

```bash
# Edit pg_hba.conf
nano /etc/postgresql/*/main/pg_hba.conf
```

Find and update this line:
```
# Before:
local   all             all                                     peer

# After:
local   all             all                                     md5
```

### B5.3 Restart PostgreSQL

```bash
systemctl restart postgresql
```

### B5.4 Verify connection

```bash
psql -U boliflow -d boliflow -c "SELECT 1"
```

---

## B6. Redis Setup

### B6.1 Configure Redis

```bash
# Set password
REDIS_PASSWORD=$(openssl rand -hex 24)
echo "Your Redis password: $REDIS_PASSWORD"

# Configure Redis
sed -i 's/^# requirepass foobared/requirepass '"$REDIS_PASSWORD"'/' /etc/redis/redis.conf
sed -i 's/^bind 127.0.0.1.*/bind 127.0.0.1/' /etc/redis/redis.conf
sed -i 's/^protected-mode no/protected-mode yes/' /etc/redis/redis.conf

# Restart Redis
systemctl restart redis-server
```

### B6.2 Start and enable Redis

```bash
systemctl start redis-server
systemctl enable redis-server
```

### B6.3 Verify

```bash
redis-cli -a $REDIS_PASSWORD ping
# Should return: PONG
```

> **Save the Redis password** — add it to your `.env` as `REDIS_URL=redis://:${REDIS_PASSWORD}@localhost:6379`

---

## B7. Backend Setup

### B7.1 Install dependencies

```bash
cd /opt/boliflow/backend
npm install
```

### B7.2 Generate Prisma client

```bash
npx prisma generate
```

### B7.3 Run database migrations

```bash
npx prisma migrate deploy
```

### B7.4 Seed demo data

```bash
npx prisma db seed
```

### B7.5 Verify migration status

```bash
npx prisma migrate status
# Should show: "Database schema is up to date"
```

### B7.6 Test backend starts

```bash
npx tsx src/app.ts &
sleep 5
curl http://localhost:3000/api/health
kill %1
```

---

## B8. Frontend Setup

> **Note:** The frontend is vanilla HTML/JS/CSS — no build step, no `npm install`, no framework.
> All frontend files (`index.html`, `js/`, `css/`, `src/`) are in the project root `/opt/boliflow/`.

### B8.1 Configure Nginx

```bash
# Create Nginx config
cat > /etc/nginx/sites-available/boliflow << 'EOF'
# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name app.boliflow.com api.boliflow.com;
    return 301 https://$host$request_uri;
}

# Frontend
server {
    listen 443 ssl http2;
    server_name app.boliflow.com;

    # SSL (will be configured by Certbot)
    ssl_certificate /etc/letsencrypt/live/app.boliflow.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.boliflow.com/privkey.pem;

    # Frontend files (Vite build output)
    root /opt/boliflow/dist;
    index index.html;

    # ── Proxy API requests to backend ──
    location /api/ {
        proxy_pass http://127.0.0.1:3000/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # ── Proxy admin requests to backend ──
    location /admin/ {
        proxy_pass http://127.0.0.1:3000/admin/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache Vite hashed assets (long cache, content-hashed filenames)
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}

# API
server {
    listen 443 ssl http2;
    server_name api.boliflow.com;

    # SSL (will be configured by Certbot)
    ssl_certificate /etc/letsencrypt/live/api.boliflow.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.boliflow.com/privkey.pem;

    # Proxy to Fastify
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF
```

### B8.2 Enable Nginx config

```bash
ln -sf /etc/nginx/sites-available/boliflow /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl restart nginx
```

---

## B9. SSL / HTTPS (Let's Encrypt)

### B9.1 Get SSL certificates

```bash
# Stop Nginx temporarily
systemctl stop nginx

# Get certificate for app.boliflow.com
certbot certonly --standalone -d app.boliflow.com

# Get certificate for api.boliflow.com
certbot certonly --standalone -d api.boliflow.com

# Start Nginx
systemctl start nginx
```

### B9.2 Auto-renewal

```bash
# Test renewal
certbot renew --dry-run

# Certbot auto-renewal is handled by systemd timer
systemctl list-timers | grep certbot
```

### B9.3 Verify SSL

```bash
curl -vI https://app.boliflow.com 2>&1 | grep -E "SSL|certificate|expire"
```

---

## B10. Systemd Services

### B10.1 Create API service

```bash
cat > /etc/systemd/system/boliflow-api.service << 'EOF'
[Unit]
Description=BoliFlow POS API
After=network.target postgresql.service redis-server.service

[Service]
Type=simple
User=root
WorkingDirectory=/opt/boliflow/backend
ExecStart=/usr/bin/npx tsx src/app.ts
Restart=always
RestartSec=5
Environment=NODE_ENV=production
EnvironmentFile=/opt/boliflow/.env

[Install]
WantedBy=multi-user.target
EOF
```

### B10.2 Enable and start services

```bash
# Reload systemd
systemctl daemon-reload

# Enable services
systemctl enable boliflow-api
systemctl enable nginx
systemctl enable postgresql
systemctl enable redis-server

# Start API service
systemctl start boliflow-api
```

### B10.3 Verify services

```bash
systemctl status boliflow-api
systemctl status nginx
systemctl status postgresql
systemctl status redis-server
```

---

## B11. Backup Configuration

### B11.1 Create backup script

```bash
cat > /opt/boliflow/scripts/backup.sh << 'EOF'
#!/bin/bash
# BoliFlow POS — Database Backup Script

BACKUP_DIR="/opt/boliflow/backups"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/boliflow_$DATE.sql.gz"

# Create backup directory
mkdir -p $BACKUP_DIR

# Dump database
pg_dump -U boliflow boliflow | gzip > $BACKUP_FILE

# Keep only last 14 days
find $BACKUP_DIR -name "*.sql.gz" -mtime +14 -delete

echo "Backup created: $BACKUP_FILE"
EOF

chmod +x /opt/boliflow/scripts/backup.sh
```

### B11.2 Schedule daily backup

```bash
# Add cron job
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/boliflow/scripts/backup.sh") | crontab -

# Verify
crontab -l
```

### B11.3 Manual backup

```bash
/opt/boliflow/scripts/backup.sh
```

---

## B12. Common Bare Metal Operations

### Restart services

```bash
systemctl restart boliflow-api      # API only
systemctl restart nginx             # Nginx only
systemctl restart postgresql        # PostgreSQL only
```

### View logs

```bash
# API logs
journalctl -u boliflow-api -f

# Nginx logs
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log

# PostgreSQL logs
tail -f /var/log/postgresql/*.log
```

### Update code

```bash
cd /opt/boliflow
git pull

# Rebuild Prisma if schema changed
cd backend
npx prisma generate
npx prisma migrate deploy

# Restart API
systemctl restart boliflow-api
```

### Check disk usage

```bash
du -sh /opt/boliflow/
df -h
```

---

# Common Configuration (Both Methods)

## Mailgun DNS Setup

Configure these records in the Mailgun dashboard for `opt.boliflow.com`:

### Add domain in Mailgun

1. Go to Mailgun Dashboard → Domains → Add Domain
2. Enter: `opt.boliflow.com`
3. Select region: US or EU

### DNS records to add

Mailgun will provide these records. Add them to your DNS:

```
Type    Host                        Value
TXT     @                           v=spf1 include:mailgun.org ~all
MX      @                           mxa.mailgun.org (priority 10)
MX      @                           mxb.mailgun.org (priority 10)
TXT     k1._domainkey               (DKIM record from Mailgun)
CNAME   opt.boliflow.com         mailgun.org
```

### Verify in Mailgun

Click "Verify DNS Settings" in Mailgun dashboard. Wait for green checkmarks.

### Test email

```bash
# Login and test
TOKEN=$(curl -s https://api.boliflow.com/api/auth/login \
  -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")

# Test password reset (triggers email)
curl -s https://api.boliflow.com/api/auth/forgot-password \
  -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com"}'
```

---

## Monitoring

### Uptime Kuma (Docker only)

Access: `https://status.boliflow.com`

Setup monitors:
1. `BoliFlow API` — URL: `https://api.boliflow.com/api/health`
2. `BoliFlow Health` — URL: `https://api.boliflow.com/admin/system/quick`
3. `BoliFlow Frontend` — URL: `https://app.boliflow.com`

### Admin Health Dashboard (Both methods)

```bash
# Full health check
curl -s https://api.boliflow.com/admin/system \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# Quick health (for uptime monitors)
curl -s https://api.boliflow.com/admin/system/quick
```

---

## Running Tests

### Test Disaster Recovery

```bash
./scripts/test-disaster-recovery.sh
```

Tests: Backup → destroy data → restore → verify integrity

### Test Offline Stress

```bash
./scripts/test-offline-stress.sh
```

Tests: Creates 100 orders rapidly, verifies all saved correctly

### Test Long Session

```bash
./scripts/test-long-session.sh 5     # Quick test (5 iterations)
./scripts/test-long-session.sh 720   # Full test (12 hours)
```

Tests: JWT refresh, API stability, memory usage over time

---

## Security Checklist

- [ ] Strong passwords for all services (generated with `openssl rand`)
- [ ] JWT_SECRET and REFRESH_TOKEN_SECRET are unique random strings
- [ ] PostgreSQL port not exposed to public (only localhost)
- [ ] Redis password set (if exposed)
- [ ] HTTPS auto-renewal working
- [ ] Backup tested and verified
- [ ] Uptime monitors configured
- [ ] Firewall configured (UFW)

### Firewall Setup

```bash
# Enable firewall
ufw enable

# Allow SSH
ufw allow 22/tcp

# Allow HTTP/HTTPS
ufw allow 80/tcp
ufw allow 443/tcp

# Deny all other incoming
ufw default deny incoming

# Verify
ufw status
```

---

## Troubleshooting

### Caddy/Nginx not issuing certificate

```bash
# Check DNS is resolving
dig app.boliflow.com +short

# Check Nginx logs
tail -f /var/log/nginx/error.log

# Restart Nginx
systemctl restart nginx
```

### API not responding

```bash
# Check API health
curl http://localhost:3000/api/health

# Check database connection
cd /opt/boliflow/backend
npx prisma db push

# View API logs
journalctl -u boliflow-api -f
```

### Database connection refused

```bash
# Check PostgreSQL is running
systemctl status postgresql

# Check connection
psql -U boliflow -d boliflow -c "SELECT 1"
```

### Emails not sending

```bash
# Check Mailgun config
cat /opt/boliflow/.env | grep MAILGUN

# Verify Mailgun DNS
# Go to Mailgun dashboard → Domains → opt.boliflow.com
```

---

## Access URLs

| Service | URL | Purpose |
|---------|-----|---------|
| Frontend | `https://app.boliflow.com` | POS application |
| API | `https://api.boliflow.com` | Backend API |
| Files | `https://cdn.boliflow.com` | MinIO console (Docker only) |
| Status | `https://status.boliflow.com` | Uptime Kuma (Docker only) |

### Default Login

```
Email:    admin@demo.com
Password: password123
```

> **Invite-Only System:** Public registration is disabled. New users are added via the Tenant Management screen → "Invite User ✉️" button. The admin sends an invite email, and the user creates their account through the invite link. The demo account above is pre-seeded and bypasses the invite flow.

---

# Quick Deploy

## Docker (TL;DR)

```bash
# On VPS
ssh root@YOUR_VPS_IP
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
apt install -y docker-compose-plugin

# Clone and configure
cd /opt
git clone https://github.com/youruser/POSlite.git boliflow
cd boliflow

# Generate secrets
JWT_SECRET=$(openssl rand -hex 32)
REFRESH=$(openssl rand -hex 32)
POSTGRES_PASS=$(openssl rand -hex 24)
MINIO_PASS=$(openssl rand -hex 24)

# Create .env
cp .env.example .env
sed -i "s/CHANGE_ME_STRONG_PASSWORD_HERE/$POSTGRES_PASS/" .env
sed -i "s/CHANGE_ME_32_CHARS_MINIMUM_RANDOM_STRING_HERE/$JWT_SECRET/" .env
sed -i "s/CHANGE_ME_ANOTHER_32_CHARS_MINIMUM_RANDOM_STRING/$REFRESH/" .env
sed -i "s/CHANGE_ME_MINIO_PASSWORD/$MINIO_PASS/" .env
# Edit .env to add Mailgun API key

# Deploy
docker compose up -d --build

# Wait and verify
sleep 30
curl -s https://api.boliflow.com/admin/system/quick
```

## Bare Metal (TL;DR)

```bash
# On VPS
ssh root@YOUR_VPS_IP
apt update && apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs postgresql postgresql-contrib redis-server nginx certbot python3-certbot-nginx

# Clone and configure
cd /opt
git clone https://github.com/youruser/POSlite.git boliflow
cd boliflow

# Generate secrets
JWT_SECRET=$(openssl rand -hex 32)
REFRESH=$(openssl rand -hex 32)
POSTGRES_PASS=$(openssl rand -hex 24)

# Create .env
cp .env.example .env
sed -i "s/CHANGE_ME_STRONG_PASSWORD_HERE/$POSTGRES_PASS/" .env
sed -i "s/CHANGE_ME_32_CHARS_MINIMUM_RANDOM_STRING_HERE/$JWT_SECRET/" .env
sed -i "s/CHANGE_ME_ANOTHER_32_CHARS_MINIMUM_RANDOM_STRING/$REFRESH/" .env
echo "DATABASE_URL=postgresql://boliflow:$POSTGRES_PASS@localhost:5432/boliflow?schema=public" >> .env
echo "REDIS_URL=redis://localhost:6379" >> .env
# Edit .env to add Mailgun API key

# Setup PostgreSQL
su - postgres -c "psql -c \"CREATE USER boliflow WITH PASSWORD '$POSTGRES_PASS';\""
su - postgres -c "psql -c \"CREATE DATABASE boliflow OWNER boliflow;\""

# Setup backend
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed

# Setup Nginx
# (copy Nginx config from B8.1)
ln -sf /etc/nginx/sites-available/boliflow /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default

# Get SSL
certbot certonly --standalone -d app.boliflow.com -d api.boliflow.com
systemctl restart nginx

# Start API (frontend is served by Nginx from /opt/boliflow/)
cd /opt/boliflow/backend
npx tsx src/app.ts &

# Verify
curl -s https://api.boliflow.com/admin/system/quick
```

---

**Next:** After deployment, run the 3 test scripts and find 1 pilot café for beta testing.

---

## Post-Deployment: Invite Team Members

After deploying, invite your first team member:

1. Open `https://app.boliflow.com`
2. Log in with `admin@demo.com` / `password123`
3. Navigate to **Tenants (SaaS)** in the sidebar
4. Click **"Invite User ✉️"** on the tenant row
5. Enter the team member's email, name, and role
6. They receive an email with a link to create their account

**Note:** Public registration (`/api/auth/register`) is disabled. All user accounts must be created through the invite system. The landing page offers a **Request Access** form (`POST /api/onboarding/request-access`), which records an access request for SUPER_ADMIN review; it does not provision a tenant. Tenant provisioning (`POST /api/onboarding/create-tenant`) requires a SUPER_ADMIN session.

## Tenant domains & storage buckets (manual provisioning)

The **Domains & Storage** modal in the tenant admin UI only records entries in the `tenant_domains` and `tenant_buckets` tables. It does **not** provision infrastructure.

For every registered domain, the platform team must still:

1. Create the DNS record (A/CNAME) at the customer's DNS provider.
2. Issue/renew the TLS certificate for the hostname.
3. Add the hostname to the nginx server block (or Caddy site) that fronts the app.
4. Verify the hostname resolves and serves the correct tenant.

For every registered bucket, the platform team must still:

1. Create the bucket in the S3-compatible store (e.g. mvcdn/R2).
2. Apply the intended visibility (public/private) and access policy.
3. Map the bucket to the tenant's storage credentials/configuration.

Treat the admin UI as a registry of intent, not a provisioning tool.

