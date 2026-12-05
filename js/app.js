// BoliFlow POS — Application Entry Point (Migrated)
// Uses BoliDesign System. Event-driven architecture. API-connected.

import { store } from './store.js';
import { bus, EVENTS } from '../src/core/events.js';
import { auth } from '../src/core/auth.js';
import { permissions } from '../src/core/permissions.js';
import { tenant } from '../src/core/tenant.js';
import { shiftManager, openOpeningFloatModal, openDrawerActionsModal } from '../src/modules/pos/index.js';
import { openPinSwitchModal } from '../src/modules/pos/pin-switch.js';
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
import { renderCustomersComponent } from './components/customers.js';
import { renderExpensesComponent } from './components/expenses.js';
import { renderReportsComponent } from './components/reports.js';
import { renderSettingsComponent } from './components/settings.js';
import { renderKitchenComponent } from './components/kitchen.js';
import { renderTenantsComponent } from './components/tenants.js';
import { renderAdminDashboard } from './components/admin.js';
import { openDailyClosingModal } from './components/closing.js';
import { openPlanChooser } from './components/billing.js';
import { playServerPagingChime, playAggregatorOrderChime } from './utils/scanner.js';

const LANDING_PLAN_FALLBACKS = [
  {
    key: 'STANDARD',
    label: 'Standard',
    price: 29,
    tagline: 'For a single outlet getting started.',
    features: ['1 outlet', '5 team members', 'Core POS + inventory', 'Daily Z-reports', 'Email support'],
  },
  {
    key: 'PRO',
    label: 'Pro',
    price: 99,
    tagline: 'For growing stores and multi-outlet operators.',
    features: ['Up to 3 outlets', '15 team members', 'Purchasing, suppliers & transfers', 'Priority support', 'Advanced reports'],
  },
  {
    key: 'ENTERPRISE',
    label: 'Enterprise',
    price: 299,
    tagline: 'For chains that need custom limits and support.',
    features: ['Unlimited outlets', 'Unlimited team members', 'Dedicated support', 'Custom onboarding', 'Integrations'],
  },
];

const LANDING_TESTIMONIAL_FALLBACKS = [
  {
    name: 'James D.',
    business: 'Café Owner, Melbourne',
    quote: 'The automatic daily Z-report email is phenomenal. Every evening when our register closes, I get full sales and product breakdowns in my inbox.',
    rating: 5,
  },
  {
    name: 'Sarah K.',
    business: 'Bakery Manager, Sydney',
    quote: 'The kitchen display alone saved us 15 minutes per rush. Orders fly in immediately with modifiers, no paper tickets lost.',
    rating: 5,
  },
  {
    name: 'Mike R.',
    business: 'Takeout Chain, Brisbane',
    quote: 'Exporting to Excel and PDF takes one click. Our monthly bookkeeping and tax reports are completely painless now.',
    rating: 5,
  },
];

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function landingFeaturesHtml(features) {
  return (Array.isArray(features) ? features : [])
    .map(f => `<li class="flex items-start gap-2"><span class="text-emerald-500 font-black">✓</span><span>${escapeHtml(f)}</span></li>`)
    .join('');
}

function landingPlanCardHtml(plan, currency = '$') {
  const featured = plan.key === 'PRO';
  return `
    <div class="relative bg-white rounded-3xl p-7 border ${featured ? 'border-orange-400 shadow-xl shadow-orange-500/10' : 'border-slate-200'} flex flex-col">
      ${featured ? '<div class="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-orange-500 text-white text-[10px] font-black uppercase tracking-wider">Most popular</div>' : ''}
      <div class="text-xs font-black uppercase tracking-wider text-slate-400">${escapeHtml(plan.label)}</div>
      <div class="mt-3 flex items-baseline gap-1">
        <span class="text-4xl font-black text-slate-900" data-plan-price="${plan.key}">${escapeHtml(currency)}${plan.price}</span>
        <span class="text-sm text-slate-400 font-bold">/mo</span>
      </div>
      <p class="text-sm text-slate-500 mt-2 min-h-[40px]" data-plan-tagline="${plan.key}">${escapeHtml(plan.tagline)}</p>
      <ul class="mt-5 space-y-2 text-sm text-slate-600 flex-1" data-plan-features="${plan.key}">${landingFeaturesHtml(plan.features)}</ul>
      ${plan.key === 'ENTERPRISE'
        ? `<a href="mailto:support@boliflow.com?subject=Enterprise%20plan" class="mt-6 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center">Contact us</a>`
        : `<button data-plan-cta="${plan.key}" class="mt-6 h-11 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-sm hover:opacity-95 transition">Start 30-Day Trial</button>`}
    </div>
  `;
}

function landingTestimonialHtml(t, index = 0) {
  const colors = ['bg-orange-500', 'bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-rose-500'];
  const initials = String(t.name || '?')
    .split(/\s+/)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const rating = Math.min(5, Math.max(1, Number(t.rating) || 5));
  return `
    <div class="bg-slate-800 rounded-3xl p-7 border border-slate-700">
      <div class="flex gap-1 text-orange-400 text-sm mb-4">${'★'.repeat(rating)}</div>
      <p class="text-slate-300 text-sm leading-relaxed mb-5">"${escapeHtml(t.quote)}"</p>
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-full ${colors[index % colors.length]} flex items-center justify-center text-white font-bold text-xs">${escapeHtml(initials)}</div>
        <div>
          <div class="text-white font-bold text-sm">${escapeHtml(t.name)}</div>
          <div class="text-slate-500 text-xs">${escapeHtml(t.business || '')}</div>
        </div>
      </div>
    </div>
  `;
}

function applyLandingContent(cfg) {
  if (!cfg || !cfg.plans) return;
  const currency = cfg.currency || '$';

  for (const key of ['STANDARD', 'PRO', 'ENTERPRISE']) {
    const plan = cfg.plans[key];
    if (!plan) continue;

    const priceEl = document.querySelector(`[data-plan-price="${key}"]`);
    if (priceEl) priceEl.textContent = `${currency}${plan.price}`;

    const taglineEl = document.querySelector(`[data-plan-tagline="${key}"]`);
    if (taglineEl) taglineEl.textContent = plan.tagline || '';

    const featuresEl = document.querySelector(`[data-plan-features="${key}"]`);
    if (featuresEl) featuresEl.innerHTML = landingFeaturesHtml(plan.features);
  }

  const testimonialsEl = document.getElementById('landing-testimonials');
  if (testimonialsEl && Array.isArray(cfg.testimonials)) {
    testimonialsEl.innerHTML = cfg.testimonials.length
      ? cfg.testimonials.map(landingTestimonialHtml).join('')
      : '<p class="text-slate-400 text-sm md:col-span-3 text-center py-8">No testimonials yet.</p>';
  }
}

async function hydrateLandingContent() {
  if (!api.isOnline()) return;
  try {
    const cfg = await api.getLandingConfig();
    applyLandingContent(cfg);
  } catch {
    // Keep the built-in fallbacks when the public endpoint is unavailable.
  }
}

let currentRoute = 'home';
let appReady = false;

function navigateTo(route) {
  currentRoute = route;
  bus.emit(EVENTS.ROUTE_CHANGED, { route });
  renderApp();
}

function renderLoginScreen() {
  renderLandingPage();
}

function renderLandingPage() {
  const sidebar = document.querySelector('aside');
  const headerBar = document.getElementById('saas-header-bar');
  const cartSidebar = document.getElementById('cart-sidebar-container');
  if (sidebar) sidebar.style.display = 'none';
  if (headerBar) headerBar.style.display = 'none';
  if (cartSidebar) cartSidebar.style.display = 'none';

  const mainContent = document.getElementById('main-content');
  if (!mainContent) return;

  mainContent.innerHTML = `
    <div class="min-h-screen bg-white overflow-y-auto">
      <!-- NAV -->
      <nav class="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100">
        <div class="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-400 flex items-center justify-center shadow-lg shadow-orange-500/25">
              <span class="text-white font-black text-sm">B</span>
            </div>
            <span class="font-black text-lg text-slate-900">Boli<span class="text-orange-500">Flow</span></span>
          </div>
          <div class="flex items-center gap-3">
            <button id="landing-request-access-btn" class="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition">
              Request Access
            </button>
            <button id="landing-login-btn" class="h-10 px-5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition shadow-lg shadow-slate-900/20">
              Sign In
            </button>
          </div>
        </div>
      </nav>

      <!-- HERO -->
      <section class="pt-32 pb-20 px-6 relative overflow-hidden">
        <div class="absolute inset-0 bg-gradient-to-b from-orange-50/80 via-white to-white"></div>
        <div class="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-orange-400/10 rounded-full blur-3xl"></div>
        <div class="max-w-4xl mx-auto text-center relative z-10">
          <div class="inline-flex items-center gap-2 bg-orange-100 text-orange-700 font-bold text-xs px-4 py-1.5 rounded-full mb-6">
            <span class="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></span>
            30-day free trial • No card required
          </div>
          <h1 class="text-5xl md:text-7xl font-black text-slate-900 tracking-tight leading-[1.05] mb-6">
            Run your store<br/>
            <span class="bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">without limits</span>
          </h1>
          <p class="text-lg md:text-xl text-slate-500 max-w-2xl mx-auto mb-8 leading-relaxed">
            All-in-one POS with offline-first sync, automated owner Z-reports, PDF/Excel analytics exports, live Kitchen Display (KDS), and team management.
          </p>

          <!-- HIGHLIGHT BADGES -->
          <div class="flex flex-wrap items-center justify-center gap-2 mb-10 max-w-2xl mx-auto">
            <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold border border-slate-200">⚡ 3-Second Checkout</span>
            <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold border border-slate-200">📴 Offline-First Sync</span>
            <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold border border-slate-200">✉️ Mailgun Daily Z-Reports</span>
            <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold border border-slate-200">📊 PDF & Excel Exports</span>
            <span class="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold border border-slate-200">🍳 Live KDS Screen</span>
          </div>

          <div class="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button id="landing-cta-btn" class="h-14 px-8 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-base shadow-xl shadow-orange-500/30 hover:shadow-orange-500/50 transition active:scale-[0.98]">
              Start 30-Day Trial →
            </button>
            <div class="flex items-center gap-3 text-sm text-slate-500 font-semibold">
              <div class="flex -space-x-2">
                <div class="w-8 h-8 rounded-full bg-orange-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-orange-700">JD</div>
                <div class="w-8 h-8 rounded-full bg-blue-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-blue-700">SK</div>
                <div class="w-8 h-8 rounded-full bg-green-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-green-700">MR</div>
              </div>
              <span>Trusted by 100+ stores</span>
            </div>
          </div>
        </div>
      </section>

      <!-- FEATURES -->
      <section class="py-20 px-6 bg-slate-50">
        <div class="max-w-6xl mx-auto">
          <div class="text-center mb-16">
            <h2 class="text-3xl md:text-4xl font-black text-slate-900 mb-4">Everything you need to run your café or shop</h2>
            <p class="text-slate-500 text-lg max-w-xl mx-auto">Modern, reliable point-of-sale software engineered from checkout to accounting.</p>
          </div>
          <div class="grid md:grid-cols-3 gap-6">
            <!-- 1. Express POS -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-orange-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">⚡</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">Blazing Fast POS</h3>
              <p class="text-slate-500 text-sm leading-relaxed">Lightning quick touch interface. Product modifiers, custom pricing, order types, discounts, and split payments in seconds.</p>
            </div>

            <!-- 2. Offline-First -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-blue-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">📴</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">Offline-First Engine</h3>
              <p class="text-slate-500 text-sm leading-relaxed">Never lose a sale during WiFi drops. IndexedDB queues transactions locally and syncs automatically with Postgres when back online.</p>
            </div>

            <!-- 3. Automated Z-Report Emails -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-amber-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">✉️</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">Automated Z-Reports</h3>
              <p class="text-slate-500 text-sm leading-relaxed">Daily register closing with physical cash reconciliation and automatic shift summaries delivered to the owner's email with product sales counts.</p>
            </div>

            <!-- 4. PDF & Excel Exports -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-emerald-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">📊</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">PDF & Excel Exports</h3>
              <p class="text-slate-500 text-sm leading-relaxed">Export formatted PDF sales documents and multi-section Excel (.csv) spreadsheets with top items, revenue modes, and payment breakdowns.</p>
            </div>

            <!-- 5. Kitchen Display System (KDS) -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-purple-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">🍳</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">Live Kitchen Display</h3>
              <p class="text-slate-500 text-sm leading-relaxed">Paperless order routing. Real-time ticket board with item modifier highlights, elapsed time warnings, and one-tap order completion.</p>
            </div>

            <!-- 6. Multi-Tenant SaaS & Security -->
            <div class="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm hover:shadow-lg transition group">
              <div class="w-14 h-14 rounded-2xl bg-rose-100 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 transition">🔒</div>
              <h3 class="font-extrabold text-slate-900 text-lg mb-2">Secure SaaS & Ownership</h3>
              <p class="text-slate-500 text-sm leading-relaxed">30-day free trial, invite-only role permissions (Owner, Manager, Cashier), JWT security, and complete audit trails.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- HOW IT WORKS -->
      <section class="py-20 px-6">
        <div class="max-w-5xl mx-auto">
          <div class="text-center mb-16">
            <h2 class="text-3xl md:text-4xl font-black text-slate-900 mb-4">Up and running in 3 simple steps</h2>
            <p class="text-slate-500 text-lg">No credit card. No hardware lock-in. Just sign in and sell.</p>
          </div>
          <div class="grid md:grid-cols-3 gap-8">
            <div class="text-center">
              <div class="w-16 h-16 rounded-3xl bg-slate-900 text-white flex items-center justify-center text-2xl font-black mx-auto mb-5 shadow-lg">1</div>
              <h3 class="font-extrabold text-slate-900 mb-2">Request Access</h3>
              <p class="text-slate-500 text-sm">Submit your cafe/shop name and get invited instantly.</p>
            </div>
            <div class="text-center">
              <div class="w-16 h-16 rounded-3xl bg-slate-900 text-white flex items-center justify-center text-2xl font-black mx-auto mb-5 shadow-lg">2</div>
              <h3 class="font-extrabold text-slate-900 mb-2">Add Your Menu</h3>
              <p class="text-slate-500 text-sm">Set up your categories, products, prices, and modifier options.</p>
            </div>
            <div class="text-center">
              <div class="w-16 h-16 rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center text-2xl font-black mx-auto mb-5 shadow-lg shadow-orange-500/30">3</div>
              <h3 class="font-extrabold text-slate-900 mb-2">Start Selling & Tracking</h3>
              <p class="text-slate-500 text-sm">Take orders, route to kitchen, and receive daily closing Z-reports automatically.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- PRICING -->
      <section class="py-20 px-6 bg-white">
        <div class="max-w-6xl mx-auto">
          <div class="text-center mb-14">
            <h2 class="text-3xl md:text-4xl font-black text-slate-900 mb-4">Simple plans that grow with you</h2>
            <p class="text-slate-500 text-lg">Start with a 30-day free trial. No card required.</p>
          </div>
          <div class="grid md:grid-cols-3 gap-6">
            ${LANDING_PLAN_FALLBACKS.map(p => landingPlanCardHtml(p)).join('')}
          </div>
        </div>
      </section>

      <!-- TESTIMONIALS -->
      <section class="py-20 px-6 bg-slate-900">
        <div class="max-w-5xl mx-auto">
          <div class="text-center mb-14">
            <h2 class="text-3xl md:text-4xl font-black text-white mb-4">Loved by cafe & takeout owners</h2>
            <p class="text-slate-400 text-lg">Real feedback from real businesses operating daily.</p>
          </div>
          <div id="landing-testimonials" class="grid md:grid-cols-3 gap-6">
            ${LANDING_TESTIMONIAL_FALLBACKS.map(landingTestimonialHtml).join('')}
          </div>
        </div>
      </section>

      <!-- CTA -->
      <section class="py-20 px-6">
        <div class="max-w-3xl mx-auto text-center">
          <h2 class="text-3xl md:text-4xl font-black text-slate-900 mb-4">Ready to upgrade your store?</h2>
          <p class="text-slate-500 text-lg mb-8">Start your 30-day free trial and take orders in minutes.</p>
          <button id="landing-bottom-cta" class="h-14 px-10 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-base shadow-xl shadow-orange-500/30 hover:shadow-orange-500/50 transition active:scale-[0.98]">
            Start 30-Day Trial →
          </button>
        </div>
      </section>

      <!-- FOOTER -->
      <footer class="border-t border-slate-100 py-8 px-6">
        <div class="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div class="flex items-center gap-2">
            <div class="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-amber-400 flex items-center justify-center">
              <span class="text-white font-black text-[10px]">B</span>
            </div>
            <span class="font-bold text-sm text-slate-600">Powered by BoliFlow SaaS POS</span>
          </div>
          <p class="text-xs text-slate-400">© 2026 BoliFlow. Cloud POS for Cafes & Takeouts.</p>
        </div>
      </footer>
    </div>
  `;

  // Wire up all sign-in buttons to show login form
  const showLoginForm = () => {
    const sidebar = document.querySelector('aside');
    const headerBar = document.getElementById('saas-header-bar');
    const cartSidebar = document.getElementById('cart-sidebar-container');
    if (sidebar) sidebar.style.display = 'none';
    if (headerBar) headerBar.style.display = 'none';
    if (cartSidebar) cartSidebar.style.display = 'none';
    renderLoginForm();
  };

  document.getElementById('landing-login-btn')?.addEventListener('click', showLoginForm);
  document.getElementById('landing-cta-btn')?.addEventListener('click', () => renderAccessRequestForm());
  document.getElementById('landing-bottom-cta')?.addEventListener('click', () => renderAccessRequestForm());
  document.getElementById('landing-request-access-btn')?.addEventListener('click', () => renderAccessRequestForm());
  document.querySelectorAll('[data-plan-cta]').forEach(btn => {
    btn.addEventListener('click', () => renderAccessRequestForm());
  });

  hydrateLandingContent();
}

function renderAccessRequestForm() {
  const sidebar = document.querySelector('aside');
  const cartSidebar = document.getElementById('cart-sidebar-container');
  const headerBar = document.getElementById('saas-header-bar');
  if (sidebar) sidebar.style.display = 'none';
  if (headerBar) headerBar.style.display = 'none';
  if (cartSidebar) cartSidebar.style.display = 'none';

  const mainContent = document.getElementById('main-content');
  if (!mainContent) return;
  mainContent.innerHTML = `
    <div class="flex items-center justify-center min-h-[85vh] px-4 py-8">
      <div class="w-full max-w-md mx-auto">
        <div class="text-center mb-8">
          <div class="w-16 h-16 bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-xl shadow-orange-500/30">
            <span class="text-white text-2xl font-black">B</span>
          </div>
          <h1 class="text-2xl font-black text-slate-900">Request Access</h1>
          <p class="text-sm text-slate-500 mt-1">Tell us about your store — we'll send your sign-up link.</p>
        </div>

        <form id="access-request-form" class="bg-white rounded-3xl shadow-xl border border-slate-200/60 p-6 sm:p-8 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Your Name</label>
            <input id="ar-name" type="text" placeholder="Jane Doe" required
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Business Name</label>
            <input id="ar-business" type="text" placeholder="Ocean Cafe" required
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
            <input id="ar-email" type="email" placeholder="you@company.com" required
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Phone (optional)</label>
            <input id="ar-phone" type="tel" placeholder="+960-777-1234"
              class="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
          </div>
          <div id="ar-error" class="hidden text-xs text-red-600 font-semibold bg-red-50 rounded-xl px-3 py-2"></div>
          <button type="submit" class="w-full h-12 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold text-sm hover:opacity-95 transition shadow-lg shadow-orange-500/25">
            Submit Request
          </button>
        </form>
        <button id="back-to-landing-btn" class="w-full mt-4 text-center text-xs text-slate-400 font-semibold hover:text-slate-600 transition">
          ← Back to home
        </button>
      </div>
    </div>
  `;

  document.getElementById('access-request-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('ar-error');
    const name = document.getElementById('ar-name').value.trim();
    const businessName = document.getElementById('ar-business').value.trim();
    const email = document.getElementById('ar-email').value.trim();
    const phone = document.getElementById('ar-phone').value.trim();

    if (!name || !businessName || !email) {
      errorEl.textContent = 'Please fill in all required fields';
      errorEl.classList.remove('hidden');
      return;
    }

    try {
      await api.requestAccess({ name, businessName, email, phone: phone || undefined });
      mainContent.innerHTML = `
        <div class="flex items-center justify-center min-h-[80vh]">
          <div class="w-full max-w-md mx-auto text-center">
            <div class="w-16 h-16 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/30 text-white text-2xl">✓</div>
            <h1 class="text-2xl font-black text-slate-900">Request Submitted!</h1>
            <p class="text-slate-500 text-sm mt-2 mb-6">We've received your request for <strong>${businessName}</strong>. You will receive an email shortly.</p>
            <button id="ar-back-home" class="h-11 px-6 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition">
              Return Home
            </button>
          </div>
        </div>
      `;
      document.getElementById('ar-back-home')?.addEventListener('click', renderLandingPage);
    } catch (err) {
      errorEl.textContent = err.message || 'Failed to submit request. Please try again.';
      errorEl.classList.remove('hidden');
    }
  });

  document.getElementById('back-to-landing-btn')?.addEventListener('click', () => {
    const sidebar = document.querySelector('aside');
    if (sidebar) sidebar.style.display = 'none';
    renderLandingPage();
  });
}

function renderLoginForm() {
  const sidebar = document.querySelector('aside');
  const cartSidebar = document.getElementById('cart-sidebar-container');
  const headerBar = document.getElementById('saas-header-bar');
  if (sidebar) sidebar.style.display = 'none';
  if (headerBar) headerBar.style.display = 'none';
  if (cartSidebar) cartSidebar.style.display = 'none';

  const mainContent = document.getElementById('main-content');
  if (!mainContent) return;

  mainContent.innerHTML = `
    <div class="min-h-screen flex items-center justify-center bg-slate-50/70 px-4 py-8 relative overflow-hidden">
      <!-- Glow Decorators -->
      <div class="absolute -top-32 -left-32 w-96 h-96 bg-orange-400/10 rounded-full blur-3xl pointer-events-none"></div>
      <div class="absolute -bottom-32 -right-32 w-96 h-96 bg-amber-400/10 rounded-full blur-3xl pointer-events-none"></div>

      <div class="w-full max-w-md mx-auto relative z-10">
        <!-- BRAND LOGO & TITLE -->
        <div class="text-center mb-8">
          <div class="w-16 h-16 bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-xl shadow-orange-500/25 ring-4 ring-orange-100">
            <span class="text-white text-2xl font-black">B</span>
          </div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">BoliFlow SaaS POS</h1>
          <p class="text-xs text-slate-500 font-semibold mt-1">Sign in to your store workspace</p>
        </div>

        <!-- LOGIN FORM CARD -->
        <form id="login-form" class="bg-white rounded-3xl shadow-2xl shadow-slate-900/5 border border-slate-200/70 p-6 sm:p-8 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
            <div class="relative">
              <input type="email" id="login-email" placeholder="name@company.com" required autocomplete="email"
                class="w-full h-11 pl-4 pr-10 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
              <span class="absolute right-3.5 top-3 text-slate-400 text-sm">✉️</span>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-xs font-bold text-slate-700">Password</label>
              <button type="button" id="forgot-password-btn" class="text-[11px] text-orange-600 font-bold hover:underline">
                Forgot?
              </button>
            </div>
            <div class="relative">
              <input type="password" id="login-password" placeholder="••••••••" required autocomplete="current-password"
                class="w-full h-11 pl-4 pr-10 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition" />
              <button type="button" id="toggle-pw-btn" class="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-sm p-0.5 cursor-pointer" title="Toggle password visibility">
                👁️
              </button>
            </div>
          </div>

          <div id="login-error" class="hidden text-xs text-red-600 font-semibold bg-red-50 border border-red-100 rounded-xl px-3.5 py-2.5"></div>

          <button type="submit" id="login-btn"
            class="w-full h-12 bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-orange-500/25 transition active:scale-[0.98] cursor-pointer">
            Sign In to Register →
          </button>

          <div class="relative my-2">
            <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-slate-100"></div></div>
            <div class="relative flex justify-center text-[10px] uppercase font-extrabold"><span class="bg-white px-3 text-slate-400 tracking-wider">No account yet?</span></div>
          </div>

          <button type="button" id="goto-onboard-btn"
            class="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-2xl transition shadow-sm cursor-pointer">
            ✉️ Request Access
          </button>
        </form>

        <button id="back-to-landing-btn" class="w-full mt-4 text-center text-xs text-slate-400 font-semibold hover:text-slate-600 transition flex items-center justify-center gap-1 cursor-pointer">
          ← Back to homepage
        </button>
      </div>
    </div>
  `;

  // Password visibility toggle
  document.getElementById('toggle-pw-btn')?.addEventListener('click', () => {
    const pwInput = document.getElementById('login-password');
    if (pwInput) {
      pwInput.type = pwInput.type === 'password' ? 'text' : 'password';
    }
  });

  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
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
      // Restore sidebar upon successful login
      const sidebar = document.querySelector('aside');
      const headerBar = document.getElementById('saas-header-bar');
      if (sidebar) sidebar.style.display = '';
      if (headerBar) headerBar.style.display = '';
      await bootApp();
    } catch (err) {
      errorEl.textContent = err.message || 'Invalid email or password';
      errorEl.classList.remove('hidden');
      btn.textContent = 'Sign In to Register →';
      btn.disabled = false;
    }
  });

  document.getElementById('goto-onboard-btn')?.addEventListener('click', () => {
    renderAccessRequestForm();
  });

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

  document.getElementById('back-to-landing-btn')?.addEventListener('click', () => {
    const sidebar = document.querySelector('aside');
    if (sidebar) sidebar.style.display = 'none';
    renderLandingPage();
  });
}

function toggleSidebar() {
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  if (!sidebar) return;

  if (window.innerWidth < 1024) {
    const isOpen = sidebar.classList.toggle('sidebar-open');
    if (overlay) overlay.style.display = isOpen ? 'block' : 'none';
  } else {
    const isCollapsed = sidebar.classList.toggle('sidebar-collapsed');
    localStorage.setItem('boliflow_sidebar_collapsed', isCollapsed ? 'true' : 'false');
    if (collapseBtn) collapseBtn.textContent = isCollapsed ? '▶' : '◀';
  }
}

function initSidebar() {
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');

  if (!sidebar) return;

  // Restore saved desktop collapsed state
  const isSavedCollapsed = localStorage.getItem('boliflow_sidebar_collapsed') === 'true';
  if (isSavedCollapsed && window.innerWidth >= 1024) {
    sidebar.classList.add('sidebar-collapsed');
    if (collapseBtn) collapseBtn.textContent = '▶';
  } else {
    if (collapseBtn) collapseBtn.textContent = '◀';
  }

  collapseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isCollapsed = sidebar.classList.toggle('sidebar-collapsed');
    localStorage.setItem('boliflow_sidebar_collapsed', isCollapsed ? 'true' : 'false');
    collapseBtn.textContent = isCollapsed ? '▶' : '◀';
  });

  overlay?.addEventListener('click', () => {
    sidebar.classList.remove('sidebar-open');
    if (overlay) overlay.style.display = 'none';
  });
}

function renderSaasHeader() {
  const headerEl = document.getElementById('saas-header-bar');
  if (!headerEl) return;
  headerEl.style.display = '';

  const outlets = store.outlets || [];
  const activeOutletId = store.settings.activeOutletId || 'outlet-1';
  const role = auth.getCurrentUser()?.role || store.settings.userRole || 'MANAGER';
  const planRaw = store.settings.subscriptionTier || 'STANDARD';
  const planLabels = { STANDARD: 'Standard', PRO: 'Pro', ENTERPRISE: 'Enterprise' };
  const plan = planLabels[String(planRaw).toUpperCase()] || planRaw;
  const currentUser = auth.getCurrentUser();

  const outletOptionsHtml = outlets.map(o => `
    <option value="${o.id}" ${o.id === activeOutletId ? 'selected' : ''}>
      ${o.name}
    </option>
  `).join('');

  headerEl.innerHTML = `
    <div class="flex items-center gap-3">
      <button id="sidebar-toggle-btn" class="h-9 w-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-base transition flex items-center justify-center cursor-pointer shrink-0" title="Toggle Navigation Sidebar">
        ☰
      </button>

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
        <button id="header-drawer-actions-btn" class="hidden sm:flex items-center gap-1 text-[11px] font-extrabold text-slate-700 bg-white hover:bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200 shadow-sm transition cursor-pointer" title="Record Pay-Out, Pay-In, or Safe Drop">
          <span>💵 Drawer</span>
        </button>
      ` : `
        <button id="start-shift-btn" class="hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer">
          <span class="text-sm">🔓</span>
          <span>Start Shift</span>
        </button>
      `}
    </div>

    <div class="flex items-center gap-3">
      <span class="hidden md:inline-flex px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-200">
        ✨ ${plan}
      </span>

      <!-- USER PROFILE BADGE (Production: Clean display, no role switching) -->
      <div class="h-9 px-3 rounded-xl bg-slate-100 border border-slate-200/70 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-sm">
        <span>👤</span>
        <span class="font-extrabold text-slate-800">${currentUser?.name || 'Store User'}</span>
        <span class="px-1.5 py-0.5 rounded-md ${role === 'SUPER_ADMIN' ? 'bg-orange-500 text-white' : role === 'MANAGER' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'} text-[10px] font-black uppercase">${role}</span>
      </div>

      <button id="pin-switch-user-btn" class="h-9 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200/80 font-extrabold text-xs flex items-center gap-1 transition cursor-pointer shadow-sm" title="Quick Cashier Switch (4-Digit PIN)">
        <span>🔒</span>
        <span class="hidden md:inline">Switch</span>
      </button>

      <button id="logout-btn" class="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition cursor-pointer" title="Sign out">
        ↗
      </button>
    </div>
  `;

  document.getElementById('header-outlet-select')?.addEventListener('change', (e) => {
    store.setActiveOutlet(e.target.value);
    bus.emit(EVENTS.OUTLET_CHANGED, { outletId: e.target.value });
  });

  // Start Shift (Opening Float)
  document.getElementById('start-shift-btn')?.addEventListener('click', () => {
    openOpeningFloatModal({
      symbol: store.settings.currencySymbol || '$',
      onStart: () => {
        renderSaasHeader();
        toast.success('Shift started');
      }
    });
  });

  // Drawer Actions (Pay-Out, Pay-In, Safe Drop)
  document.getElementById('header-drawer-actions-btn')?.addEventListener('click', () => {
    openDrawerActionsModal();
  });

  // Quick Cashier Switch (4-Digit PIN)
  document.getElementById('pin-switch-user-btn')?.addEventListener('click', () => {
    openPinSwitchModal();
  });

  // Sidebar toggle from header bar
  document.getElementById('sidebar-toggle-btn')?.addEventListener('click', toggleSidebar);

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
  const isRealtime = syncEngine.isRealtimeConnected;

  if (online && isRealtime) {
    badge.className = 'hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 cursor-pointer shadow-xs hover:bg-emerald-100 transition';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span><span>Live LAN Sync ⚡</span>';
    badge.title = 'Real-time multi-terminal SSE push stream connected (click for diagnostics)';
  } else if (online) {
    badge.className = 'hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 cursor-pointer shadow-xs hover:bg-blue-100 transition';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span>Polling Sync (15s)</span>';
    badge.title = 'Connected via background polling (click for diagnostics)';
  } else {
    badge.className = 'hidden sm:flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 cursor-pointer shadow-xs hover:bg-amber-100 transition';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>Offline Mode (IDB)</span>';
    badge.title = 'Operating offline; actions queued in IndexedDB (click for diagnostics)';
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

  // Role-based nav visibility
  const userRole = auth.getCurrentUser()?.role || store.settings.userRole || 'CASHIER';
  const tenantsBtn = document.querySelector('button[data-route="tenants"]');
  const adminBtn = document.querySelector('button[data-route="admin"]');
  const expensesBtn = document.querySelector('button[data-route="expenses"]');
  if (tenantsBtn) tenantsBtn.classList.toggle('hidden', userRole !== 'SUPER_ADMIN');
  if (adminBtn) adminBtn.classList.toggle('hidden', !['SUPER_ADMIN', 'OWNER'].includes(userRole));
  if (expensesBtn) expensesBtn.classList.toggle('hidden', !['SUPER_ADMIN', 'OWNER', 'MANAGER'].includes(userRole));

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
    } else if (currentRoute === 'customers') {
      renderCustomersComponent(mainContent);
    } else if (currentRoute === 'expenses') {
      if (permissions.can('manage_expenses')) {
        renderExpensesComponent(mainContent);
      } else {
        mainContent.innerHTML = '<div class="p-8 text-center text-slate-500 font-bold">Access Denied. Manager or Owner access required.</div>';
      }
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
      <div class="flex items-center justify-center lg:justify-start gap-2">
        <span class="w-3 h-3 rounded-full shrink-0 ${isClosed ? 'bg-red-500' : 'bg-emerald-500 animate-pulse'}"></span>
        <div class="text-left sidebar-text-content">
          <div class="font-extrabold text-slate-800 text-xs">${store.settings.counterName}</div>
          <div class="text-[10px] ${isClosed ? 'text-red-500 font-bold' : 'text-emerald-600 font-semibold'}">
            ${isClosed ? 'CLOSED (Click to Reopen)' : 'OPEN • Click Daily Closing'}
          </div>
        </div>
      </div>
    `;
  }
}

function renderSubscriptionBlocked(message, reason) {
  const sidebar = document.querySelector('aside');
  const cart = document.getElementById('cart-sidebar-container');
  const header = document.getElementById('saas-header-bar');
  if (sidebar) sidebar.style.display = 'none';
  if (cart) cart.style.display = 'none';
  if (header) header.style.display = 'none';

  const safe = String(message || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  const title = reason === 'trial_expired' ? 'Your 30-day trial has ended'
    : reason === 'suspended' ? 'Account suspended'
    : reason === 'archived' ? 'Workspace archived'
    : reason === 'cancelled' ? 'Account cancelled'
    : 'Subscription inactive';

  const main = document.getElementById('main-content');
  if (!main) return;
  const canPay = reason === 'trial_expired' || reason === 'expired';
  main.innerHTML = `
    <div class="min-h-[85vh] flex items-center justify-center px-6">
      <div class="max-w-md w-full text-center bg-white border border-slate-200 rounded-3xl shadow-xl p-8">
        <div class="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 text-2xl">⏳</div>
        <h1 class="text-2xl font-black text-slate-900">${title}</h1>
        <p class="text-sm text-slate-500 mt-2 leading-relaxed">${safe}</p>
        <p class="text-xs text-slate-400 mt-3">Your data is safe.${canPay ? ' Choose a plan to keep using BoliFlow.' : ' Contact support to reactivate your workspace.'}</p>
        <div class="mt-6 flex flex-col gap-3">
          ${canPay ? `<button id="blocked-pay-btn" class="h-11 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-sm">Choose a plan & pay</button>` : ''}
          <div class="flex flex-col sm:flex-row gap-3">
            <a href="mailto:support@boliflow.com" class="flex-1 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center">Contact support</a>
            <button id="blocked-logout-btn" class="flex-1 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm">Sign out</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('blocked-pay-btn')?.addEventListener('click', () => {
    openPlanChooser({ onPaid: () => location.reload() });
  });
  document.getElementById('blocked-logout-btn')?.addEventListener('click', () => {
    auth.signOut();
    location.reload();
  });
}

async function bootApp() {
  // Initialize IndexedDB and load cached data
  await offlineDB.openDB();
  await store.loadFromDB();

  const currentTenant = tenant.getCurrentTenant();
  if (currentTenant?.plan) {
    store.settings.subscriptionTier = currentTenant.plan;
  }

  // Multi-tab protection: warn user if another tab is active
  multiTabGuard.init(
    () => toast.warning('Another tab is active. Some changes may not sync correctly.'),
    () => toast.info('You are the primary tab.'),
  );

  // Subscription check — block expired trials/suspended tenants before sync.
  if (api.getToken() && api.isOnline()) {
    try {
      const sub = await api.checkSubscription();
      if (sub && sub.plan) {
        store.settings.subscriptionTier = sub.plan;
      }
      if (sub && sub.warning && sub.daysLeft !== null) {
        const what = sub.reason === 'trial_active' ? 'Trial' : 'Plan';
        toast.warning(`${what} expires in ${sub.daysLeft} day${sub.daysLeft === 1 ? '' : 's'}. Upgrade or renew to keep using BoliFlow.`);
      }
    } catch (err) {
      if (err?.status === 403 && err?.body?.reason) {
        renderSubscriptionBlocked(err.body.message || err.message, err.body.reason);
        return;
      }
      // Network errors must not lock out offline use.
    }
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

  // Kitchen Server Paging Bell Listener
  bus.on(EVENTS.KITCHEN_PAGE, (data) => {
    try {
      playServerPagingChime();
    } catch (e) {}
    showFloatingServerPagingBanner(data);
  });

  // Aggregator Inbound Order Notification
  bus.on(EVENTS.AGGREGATOR_ORDER_RECEIVED, (data) => {
    try {
      playAggregatorOrderChime();
    } catch (e) {}
    toast.info(`🛵 Inbound ${data.order?.channel || 'Delivery'} Order ${data.order?.channelOrderId || ''} received!`);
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
      if (route) {
        navigateTo(route);
        const sidebar = document.getElementById('app-sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        if (sidebar) sidebar.classList.remove('sidebar-open');
        if (overlay) overlay.style.display = 'none';
      }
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

  initSidebar();
  renderApp();
}

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
  console.log(`%c✨ BoliFlow POS Lite v2.0`, 'color: #f97316; font-weight: bold; font-size: 14px;');

  // Check for reset password token in URL
  const urlParams = new URLSearchParams(window.location.search);
  const resetToken = urlParams.get('token');
  if (resetToken && window.location.pathname === '/reset-password') {
    renderResetPasswordScreen(resetToken);
    return;
  }

  // Check for accept invite token in URL
  const inviteToken = urlParams.get('token');
  if (inviteToken && window.location.pathname === '/accept-invite') {
    renderAcceptInviteScreen(inviteToken);
    return;
  }

  // Check if already authenticated
  if (auth.isAuthenticated()) {
    // Already logged in from previous session
    await bootApp();
  } else {
    renderLoginScreen();
  }
});

function renderResetPasswordScreen(token) {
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
          <h1 class="text-3xl font-black text-slate-900">Boli<span class="text-orange-500">Flow</span></h1>
          <p class="text-slate-400 text-sm mt-2">Reset your password</p>
        </div>
        <div class="bg-white rounded-3xl shadow-xl border border-slate-100 p-8">
          <form id="reset-password-form" class="space-y-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">New Password</label>
              <input id="reset-new-password" type="password" placeholder="Enter new password" class="w-full h-12 rounded-2xl border-2 border-slate-200 px-4 text-sm focus:border-orange-500 focus:outline-none transition" required />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">Confirm Password</label>
              <input id="reset-confirm-password" type="password" placeholder="Confirm new password" class="w-full h-12 rounded-2xl border-2 border-slate-200 px-4 text-sm focus:border-orange-500 focus:outline-none transition" required />
            </div>
            <div id="reset-error" class="text-red-500 text-xs font-bold hidden"></div>
            <button type="submit" class="w-full h-12 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition">Reset Password</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('reset-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('reset-error');
    const newPass = document.getElementById('reset-new-password').value;
    const confirmPass = document.getElementById('reset-confirm-password').value;

    if (newPass !== confirmPass) {
      errorEl.textContent = 'Passwords do not match';
      errorEl.classList.remove('hidden');
      return;
    }

    if (newPass.length < 8) {
      errorEl.textContent = 'Password must be at least 8 characters';
      errorEl.classList.remove('hidden');
      return;
    }

    try {
      await api.resetPassword(token, newPass);
      alert('Password reset successful! Please log in.');
      window.history.replaceState({}, '', '/');
      renderLoginScreen();
    } catch (err) {
      errorEl.textContent = err.message || 'Reset failed. The link may have expired.';
      errorEl.classList.remove('hidden');
    }
  });
}

function renderAcceptInviteScreen(token) {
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
          <h1 class="text-3xl font-black text-slate-900">Boli<span class="text-orange-500">Flow</span></h1>
          <p class="text-slate-400 text-sm mt-2">Accept your team invite</p>
        </div>
        <div class="bg-white rounded-3xl shadow-xl border border-slate-100 p-8">
          <form id="accept-invite-form" class="space-y-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">Your Name</label>
              <input id="invite-name" type="text" placeholder="John Doe" class="w-full h-12 rounded-2xl border-2 border-slate-200 px-4 text-sm focus:border-orange-500 focus:outline-none transition" required />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">Password</label>
              <input id="invite-password" type="password" placeholder="Create a password" class="w-full h-12 rounded-2xl border-2 border-slate-200 px-4 text-sm focus:border-orange-500 focus:outline-none transition" required />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1.5">Confirm Password</label>
              <input id="invite-confirm-password" type="password" placeholder="Confirm password" class="w-full h-12 rounded-2xl border-2 border-slate-200 px-4 text-sm focus:border-orange-500 focus:outline-none transition" required />
            </div>
            <div id="invite-error" class="text-red-500 text-xs font-bold hidden"></div>
            <button type="submit" class="w-full h-12 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition">Create Account & Join</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('accept-invite-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('invite-error');
    const name = document.getElementById('invite-name').value.trim();
    const password = document.getElementById('invite-password').value;
    const confirmPassword = document.getElementById('invite-confirm-password').value;

    if (!name) {
      errorEl.textContent = 'Please enter your name';
      errorEl.classList.remove('hidden');
      return;
    }

    if (password !== confirmPassword) {
      errorEl.textContent = 'Passwords do not match';
      errorEl.classList.remove('hidden');
      return;
    }

    if (password.length < 8) {
      errorEl.textContent = 'Password must be at least 8 characters';
      errorEl.classList.remove('hidden');
      return;
    }

    try {
      const result = await api.acceptInvite(token, name, password);
      localStorage.setItem('auth_token', result.accessToken);
      if (result.refreshToken) localStorage.setItem('refresh_token', result.refreshToken);
      window.history.replaceState({}, '', '/');
      location.reload();
    } catch (err) {
      errorEl.textContent = err.message || 'Failed to accept invite. The link may have expired.';
      errorEl.classList.remove('hidden');
    }
  });
}

function showFloatingServerPagingBanner(data = {}) {
  let existing = document.getElementById('kds-server-paging-banner');
  if (!existing) {
    existing = document.createElement('div');
    existing.id = 'kds-server-paging-banner';
    existing.className = 'fixed top-4 right-4 z-50 max-w-sm w-full bg-slate-900 border-2 border-amber-400 text-white p-4 rounded-2xl shadow-2xl shadow-amber-500/20 animate-bounce flex items-center justify-between gap-3';
    document.body.appendChild(existing);
  }
  existing.innerHTML = `
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center text-xl shrink-0">
        📢
      </div>
      <div>
        <div class="text-xs font-black uppercase text-amber-400 tracking-wider">KITCHEN CALL · SERVER PAGE</div>
        <div class="text-sm font-black text-white">${data.tableName ? `Table ${data.tableName}` : 'Expediter Pass'}</div>
        <div class="text-[11px] text-slate-300">Order ready on pass — please run to table</div>
      </div>
    </div>
    <button id="dismiss-paging-banner-btn" class="px-2.5 py-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl transition cursor-pointer">
      Dismiss
    </button>
  `;
  document.getElementById('dismiss-paging-banner-btn')?.addEventListener('click', () => {
    existing.remove();
  });
  setTimeout(() => {
    existing?.remove();
  }, 10000);
}

