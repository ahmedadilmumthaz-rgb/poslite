# BoliFlow POS — Local Server Deployment Guide

Deploy BoliFlow POS on a local network (no public IP, no domain registration).
Uses mDNS (Avahi/Bonjour) for `.local` domain resolution.

**Access URL:** `http://boliflow.local` or `http://YOUR_SERVER_IP`

---

## Prerequisites

- A dedicated machine (old laptop, mini PC, Raspberry Pi 4+)
- Ubuntu 22.04+ or Debian 12+
- LAN connection (WiFi or Ethernet)
- Another device on the same network to access the POS

---

## 1. Server Setup

### 1.1 Install Ubuntu Server

Flash Ubuntu Server 22.04 LTS to a USB and install on your machine.
During installation:
- Set hostname: `boliflow`
- Create user: `boliflow` / strong password
- Enable OpenSSH server

### 1.2 Find your server's local IP

```bash
# On the server
hostname -I
# Example output: 192.168.1.50
```

### 1.3 Set static IP (recommended)

Edit netplan config:

```bash
sudo nano /etc/netplan/00-installer-config.yaml
```

For Ethernet:
```yaml
network:
  version: 2
  ethernets:
    eth0:
      dhcp4: no
      addresses:
        - 192.168.1.50/24
      routes:
        - to: default
          via: 192.168.1.1
      nameservers:
        addresses:
          - 192.168.1.1
          - 8.8.8.8
```

For WiFi, replace `eth0` with your interface name (check `ip link`).

Apply:
```bash
sudo netplan apply
```

### 1.4 Install system packages

```bash
sudo apt update && sudo apt upgrade -y

# Install essentials
sudo apt install -y curl wget git build-essential avahi-daemon

# Install Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs

# Install PostgreSQL 16
sudo apt install -y postgresql postgresql-contrib

# Install Redis
sudo apt install -y redis-server

# Install Nginx
sudo apt install -y nginx

# Verify
node --version    # v20.x
npm --version     # 10.x
```

### 1.5 Verify mDNS (`.local` resolution)

```bash
# Check Avahi is running
sudo systemctl status avahi-daemon

# The server should be reachable at:
ping boliflow.local
```

> **From your other devices** (Mac/iPhone/Android/Linux):
> Open browser → `http://boliflow.local`
>
> - **macOS/iOS**: Works out of the box (Bonjour built-in)
> - **Windows**: Install [Bonjour Print Services](https://support.apple.com/kb/DL999) or use IP
> - **Linux**: `sudo apt install avahi-daemon libnss-mdns`
> - **Android**: Use IP address (mDNS not natively supported)

---

## 2. Get the Code

```bash
cd /opt
sudo git clone https://github.com/youruser/POSlite.git boliflow
sudo chown -R boliflow:boliflow /opt/boliflow
```

---

## 3. Environment Configuration

### 3.1 Generate secrets

```bash
JWT_SECRET=$(openssl rand -hex 32)
REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -hex 24)
```

### 3.2 Create .env

```bash
cd /opt/boliflow
cp .env.example .env
nano .env
```

Fill in:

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

# ── Redis ──
REDIS_URL=redis://localhost:6379

# ── Frontend ──
FRONTEND_URL=http://boliflow.local

# ── Mailgun (optional — emails log to console if not set) ──
# MAILGUN_API_KEY=
# MAILGUN_DOMAIN=
```

---

## 4. PostgreSQL Setup

### 4.1 Create database and user

```bash
sudo -u postgres psql -c "CREATE USER boliflow WITH PASSWORD 'YOUR_PASSWORD_HERE';"
sudo -u postgres psql -c "CREATE DATABASE boliflow OWNER boliflow;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE boliflow TO boliflow;"
```

### 4.2 Configure authentication

```bash
sudo nano /etc/postgresql/*/main/pg_hba.conf
```

Find and change:
```
# Before:
local   all             all                                     peer

# After:
local   all             all                                     md5
```

### 4.3 Restart PostgreSQL

```bash
sudo systemctl restart postgresql
```

### 4.4 Verify connection

```bash
psql -U boliflow -d boliflow -c "SELECT 1"
```

---

## 5. Redis Setup

```bash
# Set password
REDIS_PASSWORD=$(openssl rand -hex 24)
echo "Redis password: $REDIS_PASSWORD"

sudo sed -i 's/^# requirepass foobared/requirepass '"$REDIS_PASSWORD"'/' /etc/redis/redis.conf
sudo sed -i 's/^bind 127.0.0.1.*/bind 127.0.0.1/' /etc/redis/redis.conf
sudo sed -i 's/^protected-mode no/protected-mode yes/' /etc/redis/redis.conf

sudo systemctl restart redis-server
sudo systemctl enable redis-server

# Update .env with Redis password
echo "REDIS_URL=redis://:${REDIS_PASSWORD}@localhost:6379" >> /opt/boliflow/.env
```

---

## 6. Backend Setup

```bash
cd /opt/boliflow/backend

# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Apply database migrations
npx prisma migrate deploy

# Seed demo data
npx prisma db seed

# Verify
npx prisma migrate status
# Should show: "Database schema is up to date!"
```

---

## 7. Frontend Setup

### 7.1 Build with Vite

```bash
cd /opt/boliflow

# Install Vite dependencies
npm install

# Build frontend
npm run build
# Output goes to /opt/boliflow/dist/
```

### 7.2 Configure Nginx

```bash
sudo nano /etc/nginx/sites-available/boliflow
```

Paste:

```nginx
server {
    listen 80;
    server_name boliflow.local localhost;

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

    # ── SPA fallback (must be last) ──
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache Vite hashed assets (long cache, content-hashed filenames)
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # No cache for HTML
    location ~* \.html$ {
        expires -1;
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
    gzip_min_length 256;
}
```

### 7.3 Enable Nginx site

```bash
sudo ln -sf /etc/nginx/sites-available/boliflow /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx
```

---

## 8. Systemd Service (auto-start API)

### 8.1 Create service file

```bash
sudo nano /etc/systemd/system/boliflow-api.service
```

Paste:

```ini
[Unit]
Description=BoliFlow POS API
After=network.target postgresql.service redis-server.service

[Service]
Type=simple
User=boliflow
WorkingDirectory=/opt/boliflow/backend
ExecStart=/usr/bin/npx tsx src/app.ts
Restart=always
RestartSec=5
Environment=NODE_ENV=production
EnvironmentFile=/opt/boliflow/.env

[Install]
WantedBy=multi-user.target
```

### 8.2 Enable and start

```bash
sudo systemctl daemon-reload
sudo systemctl enable boliflow-api
sudo systemctl start boliflow-api

# Check status
sudo systemctl status boliflow-api
```

---

## 9. Backup Setup

### 9.1 Create backup script

```bash
sudo nano /opt/boliflow/scripts/backup.sh
```

Paste:

```bash
#!/bin/bash
BACKUP_DIR="/opt/boliflow/backups"
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p $BACKUP_DIR
pg_dump -U boliflow boliflow | gzip > $BACKUP_DIR/boliflow_$DATE.sql.gz
find $BACKUP_DIR -name "*.sql.gz" -mtime +14 -delete
echo "Backup: $BACKUP_DIR/boliflow_$DATE.sql.gz"
```

```bash
sudo chmod +x /opt/boliflow/scripts/backup.sh

# Schedule daily at 2 AM
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/boliflow/scripts/backup.sh") | crontab -
```

---

## 10. Firewall (optional but recommended)

```bash
sudo ufw enable
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP (POS access)
sudo ufw default deny incoming
sudo ufw status
```

---

## 11. Access from Other Devices

### On the same network:

| Device | Access |
|--------|--------|
| macOS / iOS | `http://boliflow.local` |
| Linux (with Avahi) | `http://boliflow.local` |
| Windows | Install Bonjour, or use `http://192.168.1.50` |
| Android | `http://192.168.1.50` |
| Any browser | `http://192.168.1.50` (always works) |

### Default Login

```
Email:    admin@demo.com
Password: password123
```

> **Invite-Only System:** Public registration is disabled. New users are added via the Tenant Management screen → "Invite User ✉️" button. The admin sends an invite email, and the user creates their account through the invite link. The demo account above is pre-seeded and bypasses the invite flow.

> **Landing Page:** When users visit the URL, they see a marketing landing page with features, testimonials, and a "Sign In" button. Clicking any CTA transitions to the login form.

---

## 12. Quick Deploy (TL;DR)

```bash
# ── On the server ──
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git build-essential avahi-daemon postgresql postgresql-contrib redis-server nginx

# Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs

# Code
cd /opt
sudo git clone https://github.com/youruser/POSlite.git boliflow
sudo chown -R boliflow:boliflow /opt/boliflow
cd boliflow

# Secrets
JWT_SECRET=$(openssl rand -hex 32)
REFRESH=$(openssl rand -hex 32)
PASS=$(openssl rand -hex 24)

# Create .env
cp .env.example .env
sed -i "s/CHANGE_ME_STRONG_PASSWORD_HERE/$PASS/" .env
sed -i "s/CHANGE_ME_32_CHARS_MINIMUM_RANDOM_STRING_HERE/$JWT_SECRET/" .env
sed -i "s/CHANGE_ME_ANOTHER_32_CHARS_MINIMUM_RANDOM_STRING/$REFRESH/" .env
echo "DATABASE_URL=postgresql://boliflow:$PASS@localhost:5432/boliflow?schema=public" >> .env
echo "REDIS_URL=redis://localhost:6379" >> .env
echo "FRONTEND_URL=http://boliflow.local" >> .env

# PostgreSQL
sudo -u postgres psql -c "CREATE USER boliflow WITH PASSWORD '$PASS';"
sudo -u postgres psql -c "CREATE DATABASE boliflow OWNER boliflow;"

# Backend
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed

# Frontend (Vite build)
cd /opt/boliflow
npm install
npm run build

# Systemd
sudo cp /opt/boliflow/scripts/boliflow-api.service /etc/systemd/system/ 2>/dev/null || true
sudo systemctl daemon-reload
sudo systemctl enable boliflow-api --now

# Nginx (paste config from section 7.1)
sudo ln -sf /etc/nginx/sites-available/boliflow /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx

# Test
curl http://boliflow.local/api/health
```

---

## Post-Deployment: Invite Team Members

After deploying, invite your first team member:

1. Open `http://boliflow.local` (or your server IP)
2. Log in with `admin@demo.com` / `password123`
3. Navigate to **Tenants (SaaS)** in the sidebar
4. Click **"Invite User ✉️"** on the tenant row
5. Enter the team member's email, name, and role
6. They receive an email (or check console if Mailgun not configured) with a link to create their account

**Note:** Public registration is disabled. All user accounts must be created through the invite system. The landing page shows marketing content with a "Sign In" button — no signup form.

---

## 13. Troubleshooting

### Can't access boliflow.local

```bash
# Check Avahi
sudo systemctl status avahi-daemon

# From server, verify Nginx
curl -H "Host: boliflow.local" http://localhost

# From another device, use IP instead
curl http://192.168.1.50
```

### API not responding

```bash
# Check API status
sudo systemctl status boliflow-api

# View logs
sudo journalctl -u boliflow-api -f

# Check PostgreSQL
sudo systemctl status postgresql
psql -U boliflow -d boliflow -c "SELECT 1"
```

### Permission denied errors

```bash
sudo chown -R boliflow:boliflow /opt/boliflow
sudo chmod -R 755 /opt/boliflow
```

### Reset demo password

```bash
cd /opt/boliflow/backend
npx prisma db seed
```

---

## 14. Hardware Recommendations

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| RAM | 2GB | 4GB+ |
| Storage | 20GB SSD | 64GB+ SSD |
| CPU | 2 core | 4 core |
| Network | WiFi | Ethernet |
| UPS | None | Battery backup |

> **Tip:** A Raspberry Pi 5 (8GB) with an SSD works great as a local POS server for small shops.
