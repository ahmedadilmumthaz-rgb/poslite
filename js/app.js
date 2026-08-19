// BoliFlow POS — Application Entry Point (Migrated)
// Uses BoliDesign System. Event-driven architecture. API-connected.

import { store } from './store.js';
import { bus, EVENTS } from '../src/core/events.js';
import { auth } from '../src/core/auth.js';
import { permissions } from '../src/core/permissions.js';
import { tenant } from '../src/core/tenant.js';
import { shiftManager } from '../src/modules/pos/index.js';
import { syncEngine } from './sync-engine.js';
import { offlineDB } from './offline-db.js';
import { toast } from './toast.js';
import { multiTabGuard } from './multi-tab.js';
import { api } from './api-client.js';
import { renderPosComponent } from './components/pos.js';
import { renderCheckoutSidebar } from './components/checkout.js';
import { renderProductsComponent } from './components/products.js';
import { renderCategoriesComponent } from './components/categories.js';
import { renderOrdersComponent } from './components/orders.js';
import { renderReportsComponent } from './components/reports.js';
import { renderSettingsComponent } from './components/settings.js';
import { renderKitchenComponent } from './components/kitchen.js';
import { renderTenantsComponent } from './components/tenants.js';
import { renderAdminDashboard } from './components/admin.js';
import { openDailyClosingModal } from './components/closing.js';
import { renderOnboardingWizard } from './components/onboarding.js';

let currentRoute = 'home';
let appReady = false;
let showOnboarding = false;

function navigateTo(route) {
  currentRoute = route;
  bus.emit(EVENTS.ROUTE_CHANGED, { route });
  renderApp();
}

function renderLoginScreen() {
  const mainContent = document.getElementById('main-content');
  const cartSidebar = document.getElementById('cart-sidebar-container');
  const headerBar = document.getElementById('saas-header-bar');
  if (cartSidebar) cartSidebar.style.display = 'none';
  if (headerBar) headerBar.style.display = 'none';

  if (!mainContent) return;
  mainContent.innerHTML = `
    <div class="flex items-center justify-center min-h-[80vh]">
      <div class="w-full max-w-sm mx-auto">
        <div class="text-center mb-8">
          <div class="w-16 h-16 bg-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">
            <span class="text-white text-2xl font-black">B</span>
          </div>
          <h1 class="text-2xl font-black text-slate-900">BoliFlow POS</h1>
          <p class="text-sm text-slate-500 mt-1">Sign in to your workspace</p>
        </div>

        <form id="login-form" class="bg-white rounded-3xl shadow-xl border border-slate-200/60 p-6 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
            <input type="email" id="login-email" value="admin@demo.com" required
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
            <input type="password" id="login-password" value="password123" required
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div id="login-error" class="hidden text-xs text-red-600 font-semibold bg-red-50 rounded-xl px-3 py-2"></div>
          <button type="submit" id="login-btn"
            class="w-full h-12 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-orange-500/30 transition active:scale-[0.98]">
            Sign In
          </button>
          <p class="text-center text-[11px] text-slate-400 font-medium">
            Demo: admin@demo.com / password123
          </p>
          <button type="button" id="forgot-password-btn"
            class="w-full text-center text-[11px] text-orange-600 font-bold hover:underline">
            Forgot Password?
          </button>
          <div class="relative my-2">
            <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-slate-200"></div></div>
            <div class="relative flex justify-center text-[11px]"><span class="bg-white px-2 text-slate-400">or</span></div>
          </div>
          <button type="button" id="goto-onboard-btn"
            class="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-2xl transition">
            Create New Store
          </button>
        </form>
      </div>
    </div>
  `;

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');
    const errorEl = document.getElementById('login-error');

    btn.textContent = 'Signing in...';
    btn.disabled = true;
    errorEl.classList.add('hidden');

    try {
      await auth.signIn({ email, password });
      // On success, boot the app
      await bootApp();
    } catch (err) {
      errorEl.textContent = err.message || 'Login failed';
      errorEl.classList.remove('hidden');
      btn.textContent = 'Sign In';
      btn.disabled = false;
    }
  });

  document.getElementById('goto-onboard-btn')?.addEventListener('click', () => {
    showOnboarding = true;
    renderOnboardingWizard(mainContent);
  });

  // Forgot password
  document.getElementById('forgot-password-btn')?.addEventListener('click', async () => {
    const email = document.getElementById('login-email').value.trim();
    if (!email) {
      toast.warning('Enter your email address first.');
      return;
    }
    try {
      await api.forgotPassword(email);
      toast.success('If an account exists, a reset link has been sent to your email.');
    } catch {
      toast.info('If an account exists, a reset link has been sent.');
    }
  });
}

function renderSaasHeader() {
  const headerEl = document.getElementById('saas-header-bar');
  if (!headerEl) return;
  headerEl.style.display = '';

  const outlets = store.outlets || [];
  const activeOutletId = store.settings.activeOutletId || 'outlet-1';
  const role = store.settings.userRole || auth.getCurrentUser()?.role || 'Manager';
  const plan = store.settings.subscriptionTier || 'Pro Cafe Plan';
  const currentUser = auth.getCurrentUser();

  const outletOptionsHtml = outlets.map(o => `
    <option value="${o.id}" ${o.id === activeOutletId ? 'selected' : ''}>
      ${o.name}
    </option>
  `).join('');

  headerEl.innerHTML = `
    <div class="flex items-center gap-3">
      <div class="flex items-center gap-2 bg-slate-50 border border-slate-200/80 rounded-2xl px-3 py-1.5">
        <span class="text-sm">🏬</span>
        <select id="header-outlet-select" class="bg-transparent text-xs font-extrabold text-slate-800 focus:outline-none cursor-pointer">
          ${outletOptionsHtml}
        </select>
      </div>

      <div id="sync-status-badge" class="hidden sm:flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all">
      </div>

      ${shiftManager.isShiftOpen() ? `
        <div class="hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
          <span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
          <span>Shift: ${shiftManager.getCurrentShift()?.cashierName || 'Active'}</span>
        </div>
      ` : ''}
    </div>

    <div class="flex items-center gap-3">
      <span class="hidden md:inline-flex px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-200">
        ✨ ${plan}
      </span>

      <button id="toggle-role-btn" class="h-9 px-3 rounded-xl ${role === 'Super Admin' ? 'bg-orange-600 text-white' : role === 'Manager' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'} font-bold text-xs transition flex items-center gap-1.5 shadow-sm">
        <span>👤</span>
        <span>Role: <strong class="${role === 'Super Admin' ? 'text-amber-300' : role === 'Manager' ? 'text-orange-400' : 'text-slate-900'}">${role}</strong></span>
      </button>

      <button id="logout-btn" class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition" title="Sign out">
        ↗
      </button>
    </div>
  `;

  document.getElementById('header-outlet-select')?.addEventListener('change', (e) => {
    store.setActiveOutlet(e.target.value);
    bus.emit(EVENTS.OUTLET_CHANGED, { outletId: e.target.value });
  });

  document.getElementById('toggle-role-btn')?.addEventListener('click', () => {
    const roles = ['Manager', 'Cashier', 'Super Admin'];
    const nextIdx = (roles.indexOf(role) + 1) % roles.length;
    const newRole = roles[nextIdx];
    store.setUserRole(newRole);
    auth.setRole(newRole);
    bus.emit(EVENTS.ROLE_CHANGED, { role: newRole });
  });

  document.getElementById('logout-btn')?.addEventListener('click', () => {
    auth.signOut();
    appReady = false;
    renderLoginScreen();
  });

  // Update sync status badge
  updateSyncBadge();
}

function updateSyncBadge() {
  const badge = document.getElementById('sync-status-badge');
  if (!badge) return;

  const online = navigator.onLine;
  if (online) {
    badge.className = 'hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span>Online</span>';
  } else {
    badge.className = 'hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>Offline</span>';
  }
}

function updateKdsBadge() {
  const badgeEl = document.getElementById('kds-pending-badge');
  if (!badgeEl) return;

  const activeOutletId = store.settings.activeOutletId || 'outlet-1';
  const pendingCount = store.orders.filter(o => (!o.outletId || o.outletId === activeOutletId) && (o.status === 'NEW' || o.status === 'PREPARING')).length;

  badgeEl.textContent = pendingCount;
  if (pendingCount > 0) {
    badgeEl.className = 'px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-black animate-pulse';
  } else {
    badgeEl.className = 'px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold';
  }
}

function renderApp() {
  if (!appReady) return;

  const mainContent = document.getElementById('main-content');
  const cartSidebar = document.getElementById('cart-sidebar-container');
  const counterStatusEl = document.getElementById('counter-status-btn');

  if (!mainContent) return;

  renderSaasHeader();
  updateKdsBadge();

  document.querySelectorAll('.nav-link-btn').forEach(btn => {
    const route = btn.getAttribute('data-route');
    if (route === currentRoute) {
      btn.className = 'nav-link-btn w-full h-12 rounded-2xl bg-orange-50 text-orange-600 font-bold flex items-center justify-between px-4 shadow-sm shadow-orange-500/10 transition';
    } else {
      btn.className = 'nav-link-btn w-full h-12 rounded-2xl text-slate-500 hover:bg-slate-100 font-semibold flex items-center justify-between px-4 transition';
    }
  });

  if (currentRoute === 'home') {
    if (cartSidebar) cartSidebar.style.display = 'block';
    renderPosComponent(mainContent);
    if (cartSidebar) renderCheckoutSidebar(cartSidebar);
  } else {
    if (cartSidebar) cartSidebar.style.display = 'none';
    if (currentRoute === 'kitchen') {
      renderKitchenComponent(mainContent);
    } else if (currentRoute === 'tenants') {
      if (permissions.can('manage_tenants')) {
        renderTenantsComponent(mainContent);
      } else {
        mainContent.innerHTML = '<div class="p-8 text-center text-slate-500">Access Denied. Super Admin only.</div>';
      }
    } else if (currentRoute === 'products') {
      renderProductsComponent(mainContent);
    } else if (currentRoute === 'categories') {
      renderCategoriesComponent(mainContent);
    } else if (currentRoute === 'orders') {
      renderOrdersComponent(mainContent);
    } else if (currentRoute === 'reports') {
      renderReportsComponent(mainContent);
    } else if (currentRoute === 'settings') {
      renderSettingsComponent(mainContent);
    } else if (currentRoute === 'admin') {
      renderAdminDashboard(mainContent);
    }
  }

  if (counterStatusEl) {
    const isClosed = store.settings.counterStatus === 'CLOSED';
    counterStatusEl.innerHTML = `
      <div class="flex items-center gap-2">
        <span class="w-2.5 h-2.5 rounded-full ${isClosed ? 'bg-red-500' : 'bg-emerald-500 animate-pulse'}"></span>
        <div class="text-left">
          <div class="font-extrabold text-slate-800 text-xs">${store.settings.counterName}</div>
          <div class="text-[10px] ${isClosed ? 'text-red-500 font-bold' : 'text-emerald-600 font-semibold'}">
            ${isClosed ? 'CLOSED (Click to Reopen)' : 'OPEN • Click Daily Closing'}
          </div>
        </div>
      </div>
    `;
  }
}

async function bootApp() {
  // Initialize IndexedDB and load cached data
  await offlineDB.openDB();
  await store.loadFromDB();

  // Multi-tab protection: warn user if another tab is active
  multiTabGuard.init(
    () => toast.warning('Another tab is active. Some changes may not sync correctly.'),
    () => toast.info('You are the primary tab.'),
  );

  // Subscription check (non-blocking for demo)
  if (api.getToken() && api.isOnline()) {
    api.checkSubscription().then(sub => {
      if (sub && sub.warning && sub.daysLeft !== null) {
        toast.warning(`Trial expires in ${sub.daysLeft} day${sub.daysLeft === 1 ? '' : 's'}. Upgrade to keep using BoliFlow.`);
      }
    }).catch(() => {});
  }

  // Sync from API (updates IndexedDB + localStorage)
  await store.syncFromApi();

  // Start background sync engine
  syncEngine.start();

  appReady = true;

  console.log(`%c✨ BoliFlow POS Lite v2.0`, 'color: #f97316; font-weight: bold; font-size: 14px;');
  console.log(`User: ${auth.getCurrentUser().name} | Role: ${permissions.getRole()} | Tenant: ${tenant.getCurrentTenant().name}`);

  store.subscribe(() => renderApp());

  bus.on(EVENTS.ORDER_CREATED, () => updateKdsBadge());
  bus.on(EVENTS.ORDER_STATUS_CHANGED, () => updateKdsBadge());
  bus.on(EVENTS.CART_UPDATED, () => {
    const cartSidebar = document.getElementById('cart-sidebar-container');
    if (cartSidebar && currentRoute === 'home') renderCheckoutSidebar(cartSidebar);
  });
  bus.on(EVENTS.ITEM_ADDED, () => {
    const cartSidebar = document.getElementById('cart-sidebar-container');
    if (cartSidebar && currentRoute === 'home') renderCheckoutSidebar(cartSidebar);
  });
  bus.on(EVENTS.ITEM_REMOVED, () => {
    const cartSidebar = document.getElementById('cart-sidebar-container');
    if (cartSidebar && currentRoute === 'home') renderCheckoutSidebar(cartSidebar);
  });
  bus.on(EVENTS.CART_CLEARED, () => {
    const cartSidebar = document.getElementById('cart-sidebar-container');
    if (cartSidebar && currentRoute === 'home') renderCheckoutSidebar(cartSidebar);
  });

  // Sync status listeners
  window.addEventListener('online', () => { updateSyncBadge(); renderApp(); toast.success('Back online. Syncing pending changes...'); });
  window.addEventListener('offline', () => { updateSyncBadge(); renderApp(); toast.warning('You are offline. Changes will be saved locally.'); });
  bus.on(EVENTS.SYNC_COMPLETED, (data) => {
    updateSyncBadge();
    if (data && data.synced > 0) toast.success(`Synced ${data.synced} change${data.synced > 1 ? 's' : ''} to cloud.`);
    if (data && data.failed > 0) toast.error(`${data.failed} change${data.failed > 1 ? 's' : ''} failed to sync.`);
  });

  document.querySelectorAll('.nav-link-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const route = btn.getAttribute('data-route');
      if (route) navigateTo(route);
    });
  });

  document.getElementById('counter-status-btn')?.addEventListener('click', () => {
    if (store.settings.counterStatus === 'CLOSED') {
      if (confirm('Reopen register for sales?')) {
        store.reopenRegister();
      }
    } else {
      openDailyClosingModal();
    }
  });

  document.getElementById('nav-closing-btn')?.addEventListener('click', () => {
    openDailyClosingModal();
  });

  renderApp();
}

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
  console.log(`%c✨ BoliFlow POS Lite v2.0`, 'color: #f97316; font-weight: bold; font-size: 14px;');

  // Check if already authenticated
  if (auth.isAuthenticated()) {
    // Already logged in from previous session
    await bootApp();
  } else {
    renderLoginScreen();
  }
});
