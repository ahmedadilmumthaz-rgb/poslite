# BoliFlow POS — MVP Implementation Guide

How this app was built, why each decision was made, and how to maintain it.

---

## Overview

BoliFlow POS is a multi-tenant, offline-first Point-of-Sale system designed for cafes and restaurants in markets with unreliable internet (e.g., Maldives). It runs entirely in the browser when offline, syncs when connected, and deploys on a single server or a Raspberry Pi on a local network.

**Stack:** Vanilla JS (no framework, no bundler) + Fastify/TypeScript + PostgreSQL + Prisma

---

## Architecture Decisions

### 1. No Framework, No Build Step

The frontend is raw ES modules served directly from disk. No React, no Vite, no webpack.

**Why:**
- Zero build time — edit a `.js` file, refresh the browser
- No `node_modules` on the frontend — the entire `js/` and `src/` directories are copied into an nginx container
- Works offline from day one (no dev server dependency)
- Easy to debug — source files ARE the running code

**Trade-off:** No JSX, no TypeScript checks on the frontend, no tree-shaking. Template literals replace components. This is acceptable for a POS app with ~10 screens.

### 2. Two-Layer Frontend Structure

```
js/          ← App layer (screens, routing, state, API, sync)
src/         ← Shared design system + core utilities
```

| Directory | Purpose | Example |
|-----------|---------|---------|
| `js/components/` | Screen renderers (one per route) | `pos.js`, `kitchen.js`, `checkout.js` |
| `js/utils/` | Helpers (formatting, printing) | `formatters.js`, `printer.js` |
| `js/` (root) | Entry point, store, API client, sync | `app.js`, `store.js`, `api-client.js` |
| `src/ui/` | Reusable UI components (BoliDesign) | `button.js`, `modal.js`, `card.js` |
| `src/core/` | Infrastructure (auth, events, router) | `auth.js`, `events.js`, `permissions.js` |
| `src/modules/pos/` | Domain-specific POS components | `product-card.js`, `cart-item.js` |

**Why split `js/` and `src/`:** The `src/` directory is the reusable "BoliDesign System" — designed to be extracted into other projects. The `js/` directory is BoliFlow-specific app logic.

### 3. Offline-First Triple-Write

Every mutation writes to three places simultaneously:

```
UI action → store method
  ① localStorage (instant, survives refresh)
  ② IndexedDB (structured, queryable, survives clear-cache)
  ③ API (if online) or sync queue (if offline)
```

On boot, IndexedDB hydrates the store, then `syncFromApi()` pulls the server's truth.

**Why triple-write:**
- `localStorage` is synchronous and fast — UI reads it for instant rendering
- `IndexedDB` is async but structured — the sync engine reads it for batch operations
- The API is the source of truth — but we can't always reach it

**Sync engine:** A 15-second interval drains the queue. Failed actions retry up to 5 times, then drop with a log. The `SYNC_COMPLETED` event triggers a UI re-render.

### 4. Event-Driven Decoupling

All cross-module communication uses a central EventBus (`src/core/events.js`):

```javascript
import { bus, EVENTS } from '../../src/core/events.js';

// Emit
bus.emit(EVENTS.ORDER_CREATED, { orderId });

// Listen
bus.on(EVENTS.ORDER_CREATED, ({ orderId }) => {
  updateKitchenDisplay(orderId);
});
```

Events include: `CART_UPDATED`, `ORDER_CREATED`, `SHIFT_STARTED`, `SYNC_COMPLETED`, `SETTINGS_CHANGED`, `TENANT_CHANGED`.

**Why:** The POS screen, kitchen display, and sidebar cart all need to react to the same data changes without importing each other.

### 5. Single HTML Entry Point

`index.html` is the entire SPA shell:
- Tailwind CSS via CDN (with production warning — acceptable for this use case)
- Chart.js via CDN for reports
- Static sidebar navigation with `data-route` attributes
- Three mount points: `#main-content`, `#cart-sidebar-container`, `#modal-container`

Navigation is handled by `navigateTo(route)` in `app.js` which dispatches to the appropriate `renderXComponent(container)` function.

---

## Frontend Rendering Model

Every screen is a function that takes a DOM container and replaces its innerHTML:

```javascript
export function renderPosComponent(container) {
  const products = store.products;
  const cartItems = store.cart.items;
  
  container.innerHTML = `
    <section class="...">
      <div class="grid grid-cols-4 gap-5">
        ${products.map(p => BoliProductCard({ product: p })).join('')}
      </div>
    </section>
  `;
  
  // Attach event listeners after render
  container.querySelectorAll('[data-quick-add-product-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      store.addToCart(btn.dataset.quickAddProductId, 1);
    });
  });
}
```

**Why this pattern:**
- No virtual DOM diffing needed — full re-render is fast enough for POS screens (<50ms)
- Tailwind classes are written inline in template literals — no CSS-in-JS runtime
- Event delegation with `data-*` attributes keeps listener cleanup simple
- `store.subscribe(() => renderApp())` triggers full re-render on any state change

---

## Backend Architecture

### Fastify Plugin Chain

Plugins are registered in order (encapsulation matters):

```
1. @fastify/cors         ← Origin validation
2. @fastify/rate-limit   ← 100 req/min/IP global
3. prismaPlugin          ← fastify.prisma decorator
4. authPlugin            ← fastify.authenticate (JWT verify)
5. permissionsPlugin     ← fastify.requirePermission('...') preHandler
6. tenantMiddleware      ← request.tenantId from JWT
7. auditMiddleware       ← Logs POST/PUT/DELETE to AuditLog
8. Route modules         ← /api/auth, /api/products, etc.
```

**Why Fastify over Express:** 2-3x faster throughput, built-in JSON schema validation, TypeScript-first, plugin encapsulation prevents middleware leaks.

### Database Schema (Prisma + PostgreSQL)

15 models, all tenant-scoped via `tenantId` foreign key:

```
Tenant → User, Outlet, Category, Product, Customer
Tenant → Order → OrderItem, Payment
Tenant → Shift, Setting, Subscription, TenantEmailSettings
Tenant → AuditLog, Invite
```

Key design choices:
- `Order.orderNo` is unique per tenant (auto-generated `ORD-XXXXXX`)
- `Product.price` is `Decimal(10,2)` — no floating point errors
- `Shift` tracks `openingFloat`, `closingFloat`, `variance` for cash reconciliation
- `Subscription` with `trialEndsAt` for 30-day trial enforcement
- `AuditLog` captures old/new JSON diffs for compliance
- `Invite` stores pending team invitations with 7-day expiry, unique token, role assignment

### Auth Flow

```
Landing Page → Sign In → Login Form
                       → Forgot Password → JWT purpose-token → reset-password page

Invite Flow:
Admin → "Invite User ✉️" → POST /api/auth/invite (creates Invite record, sends email)
Invitee → Email link → /accept-invite?token=... → POST /api/auth/accept-invite (creates User)

Login Flow:
Login → zod validation → IP rate limit (10/min) → account lockout (15 min)
     → bcrypt compare → sign access JWT (7d) + refresh JWT (30d)
     → return user + tenant
```

- Access token: `{ id, tenantId, email, role }` — 7-day expiry
- Refresh token: `{ id, purpose: 'refresh' }` — 30-day expiry
- Token refresh: any 401 triggers `api-client.refreshAccessToken()` → retry original request
- Password reset: JWT purpose-token hashed with bcrypt, stored on user row, 1-hour expiry
- **Public registration is disabled** — all users are invited via the Tenant Management screen
- **Landing page** shows marketing content (hero, features, testimonials) before login

### Tenant Isolation

Every query is scoped by `request.tenantId`:

```typescript
// In route handler
const products = await fastify.prisma.product.findMany({
  where: { tenantId: request.tenantId }
});
```

The `tenantMiddleware` extracts `tenantId` from the JWT and attaches it to the request. Auth routes and health checks skip this middleware.

---

## Offline-First Data Flow

```
┌─────────────────────────────────────────────────┐
│                    UI Layer                      │
│  User taps "Add to Cart" → store.addToCart()    │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│                  Store Layer                     │
│  ① localStorage.setItem('cart', JSON)           │
│  ② IndexedDB.put('cart', data)                  │
│  ③ if (online) api.createOrder()                │
│     else syncQueue.push({ action, data })       │
│  ④ store.notify() → UI re-render                │
└──────────────────────┬──────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────┐
│               Sync Engine (15s)                  │
│  Drain queue → API calls → markSynced           │
│  Failed? Retry up to 5x, then drop              │
│  Online event? Flush immediately                 │
└─────────────────────────────────────────────────┘
```

**Boot sequence:**
1. `index.html` loads → `js/app.js` runs
2. `initIndexedDB()` opens `BoliFlowPOS` v1
3. Hydrate store from IndexedDB (products, categories, customers, orders, settings)
4. Multi-tab leader election (BroadcastChannel)
5. If online: `syncFromApi()` pulls server truth, overwrites local
6. Start sync engine (15s interval)
7. Render app (landing page → login → POS register)

**Landing page → Login flow:**
- Unauthenticated users see a marketing landing page (hero, features, testimonials)
- "Sign In" / "Get Started" buttons transition to the login form
- "← Back to home" link returns to the landing page
- Sidebar is hidden on both landing and login screens

---

## Multi-Tenant SaaS Layer

### Onboarding Flow (4 steps)

```
Step 1: Business name, industry, phone
Step 2: Owner name, email, password
Step 3: Outlet name, address
Step 4: Review → POST /api/onboarding/create-tenant
```

The single-transaction endpoint creates:
- Tenant (PRO plan, 30-day trial)
- Owner user (bcrypt password)
- Default outlet
- Default settings (currency, tax rate)
- 5 default categories + 13 starter products

**Note:** Public registration is disabled. Onboarding creates the initial tenant and owner. Additional team members are added via the invite system (Tenant Management → "Invite User ✉️").

### Subscription Enforcement

- `GET /api/auth/subscription-check` returns plan status, days remaining
- Frontend shows warning toasts at ≤3 days remaining
- Expired trials block access (tenant status → SUSPENDED)
- Plans: Standard (1 outlet), Pro (up to 3 outlets), Enterprise (custom). Every new tenant starts on a 30-day trial.

### Role-Based Access Control

**Server-side (5 roles):**
| Role | Permissions |
|------|-------------|
| SUPER_ADMIN | 11 (manage tenants, users, all CRUD, reports, settings) |
| OWNER | 10 (all except manage tenants) |
| MANAGER | 8 (products, categories, customers, orders, reports, shifts) |
| CASHIER | 3 (customers, orders, process payments) |
| KITCHEN | 1 (manage orders) |

**Client-side (3 roles for UI gating):**
- Super Admin: sees Tenants tab, system health
- Manager: sees all operational screens
- Cashier: POS + Orders only

---

## Design System (BoliDesign)

All UI components follow a consistent pattern:

```javascript
export function BoliButton({ id, label, icon, variant = 'primary', ... }) {
  const variants = {
    primary: 'bg-slate-900 text-white hover:bg-slate-800',
    secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
    danger: 'bg-red-500 text-white hover:bg-red-600',
  };
  
  return `
    <button id="${id}" class="h-12 px-6 rounded-2xl font-bold text-sm transition ${variants[variant]}">
      ${icon ? `<span>${icon}</span>` : ''} ${label}
    </button>
  `;
}
```

**Components:**
| File | Exports |
|------|---------|
| `src/ui/button.js` | `BoliButton` |
| `src/ui/card.js` | `BoliCard` |
| `src/ui/input.js` | `BoliInput` |
| `src/ui/modal.js` | `openBoliModal`, `closeBoliModal`, `openBoliModalWithFooter` |
| `src/ui/badge.js` | `BoliBadge` |
| `src/ui/tabs.js` | `BoliTabs` |
| `src/ui/table.js` | `BoliTable` |
| `src/ui/stat-card.js` | `BoliStatCard` |
| `src/ui/empty-state.js` | `BoliEmptyState` |
| `src/modules/pos/*.js` | `BoliProductCard`, `BoliCartItem`, `BoliOrderSummary`, etc. |

**Theme tokens** (`src/core/theme.js`): colors, spacing, shadows defined as Tailwind class strings. All components reference these tokens.

---

## Deployment Architecture

### Docker Compose (8 services)

```
┌──────────────────────────────────────────────────┐
│                  boliflow network                 │
│                                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │ postgres  │  │  redis   │  │  minio   │       │
│  │  :5432   │  │  :6379   │  │  :9000   │       │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘       │
│       │              │              │              │
│  ┌────▼──────────────▼──────────────▼────┐       │
│  │              API (Fastify)             │       │
│  │              :3000                     │       │
│  └───────────────────┬───────────────────┘       │
│                      │                            │
│  ┌───────────────────▼───────────────────┐       │
│  │         Frontend (nginx)               │       │
│  │         :80 → /api → proxy to :3000   │       │
│  └───────────────────┬───────────────────┘       │
│                      │                            │
│  ┌───────────────────▼───────────────────┐       │
│  │           Caddy (HTTPS)                │       │
│  │     app.boliflow.com → frontend      │       │
│  │     api.boliflow.com → api           │       │
│  │     files.boliflow.com → minio       │       │
│  │     status.boliflow.com → uptime-kuma│       │
│  └───────────────────────────────────────┘       │
│                                                   │
│  ┌──────────┐  ┌──────────┐                      │
│  │  backup  │  │  uptime  │                      │
│  │ (cron)   │  │  -kuma   │                      │
│  └──────────┘  └──────────┘                      │
└──────────────────────────────────────────────────┘
```

### Subdomains

| Subdomain | Service | Purpose |
|-----------|---------|---------|
| `app.boliflow.com` | Frontend (nginx) | POS interface |
| `api.boliflow.com` | Backend (Fastify) | REST API |
| `files.boliflow.com` | MinIO | File storage |
| `status.boliflow.com` | Uptime Kuma | Monitoring |

### Local Network (no public IP)

Uses mDNS (Avahi/Bonjour) for `.local` resolution:
- `http://boliflow.local` — works on macOS/iOS/Linux
- `http://192.168.x.x` — works on all devices including Android/Windows

---

## Key Files Reference

### Frontend (what to edit for UI changes)

| Task | Edit |
|------|------|
| POS register screen | `js/components/pos.js` |
| Checkout sidebar | `js/components/checkout.js` |
| Kitchen display | `js/components/kitchen.js` |
| Orders history | `js/components/orders.js` |
| Product management | `js/components/products.js` |
| Reports/charts | `js/components/reports.js` |
| Settings | `js/components/settings.js` |
| Tenant management | `js/components/tenants.js` |
| Daily closing | `js/components/closing.js` |
| UI components | `src/ui/*.js` |
| POS components | `src/modules/pos/*.js` |
| State/store | `js/store.js` |
| API client | `js/api-client.js` |
| Offline DB | `js/offline-db.js` |
| Sync engine | `js/sync-engine.js` |
| Events | `src/core/events.js` |

### Backend (what to edit for API changes)

| Task | Edit |
|------|------|
| Auth endpoints | `backend/src/modules/auth/routes.ts` |
| Product CRUD | `backend/src/modules/products/routes.ts` |
| Order creation | `backend/src/modules/orders/routes.ts` |
| Shift management | `backend/src/modules/shifts/routes.ts` |
| Reports | `backend/src/modules/reports/routes.ts` |
| Onboarding | `backend/src/modules/onboarding/routes.ts` |
| Email service | `backend/src/services/email/email.service.ts` |
| DB schema | `backend/prisma/schema.prisma` |
| Seed data | `backend/prisma/seed.ts` |
| Server config | `backend/src/config/env.ts` |
| Auth plugin | `backend/src/plugins/auth.ts` |
| Permissions | `backend/src/plugins/permissions.ts` |

### Infrastructure

| Task | Edit |
|------|------|
| Docker services | `docker-compose.yml` |
| HTTPS routing | `Caddyfile` |
| Nginx proxy | `frontend/nginx.conf` |
| Env vars | `.env.development` / `.env.production` |
| Deploy script | `scripts/deploy.sh` |
| Backup script | `scripts/backup.sh` |
| API Dockerfile | `backend/Dockerfile` |
| Frontend Dockerfile | `frontend/Dockerfile` |

---

## Seed Data

The demo tenant includes:

| Entity | Count | Details |
|--------|-------|---------|
| Tenant | 1 | `demo-cafe` (PRO plan) |
| User | 1 | `admin@demo.com` / `password123` |
| Outlet | 1 | STORE-001 |
| Categories | 5 | Hot Drinks, Cold Drinks, Pastries, Sandwiches, Add-ons |
| Products | 13 | Espresso, Latte, Cappuccino, Croissant, etc. |
| Customers | 3 | Maldives phone numbers (+960) |

---

## Common Development Tasks

### Add a new screen

1. Create `js/components/newscreen.js` with `renderNewScreen(container)` function
2. Add route in `app.js` `renderApp()` switch statement
3. Add sidebar button in `index.html` with `data-route="newscreen"`
4. Import component at top of `app.js`

### Add a new API endpoint

1. Create or edit `backend/src/modules/yourmodule/routes.ts`
2. Register in `backend/src/app.ts`
3. Add to `js/api-client.js` if frontend needs it
4. Run `npx prisma migrate dev` if schema changed

### Add a new Prisma model

1. Edit `backend/prisma/schema.prisma`
2. Run `npx prisma migrate dev --name description`
3. Run `npx prisma db seed` to re-seed
4. Commit both the schema and migration files

### Add a new BoliDesign component

1. Create `src/ui/newcomponent.js`
2. Export a function that returns an HTML string
3. Use Tailwind classes from `src/core/theme.js` tokens
4. Re-export from `src/ui/index.js`

---

## Known Limitations

1. **No real-time KDS updates** — Kitchen display polls, no WebSockets
2. **No inventory tracking** — Products have no stock quantity fields
3. **No payment gateway** — Cash/Card/QR are manual entry only
4. **Client/server RBAC drift** — Client uses 3 roles, server uses 5
5. **Hardcoded tax rate** — Server defaults to 10%, client uses settings
6. **Tailwind CDN warning** — Acceptable for this use case; production-grade would use Tailwind CLI
7. **No automated test suite** — Only bash integration scripts for ops validation
8. **Redis/MinIO deployed but underused** — Reserved for future caching and file uploads
