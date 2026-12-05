// BoliFlow POS — Swipe plan checkout
// One-off payments: Swipe collects the money, the backend grants the period.

import { api } from '../api-client.js';
import { toast } from '../toast.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';

const PLAN_ORDER = ['STANDARD', 'PRO', 'ENTERPRISE'];
const PLAN_LABELS = { STANDARD: 'Standard', PRO: 'Pro', ENTERPRISE: 'Enterprise' };

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function fmtMoney(currency, amount) {
  return `${currency || ''} ${Number(amount || 0).toFixed(2)}`.trim();
}

function showUnavailable() {
  openBoliModal({
    id: 'billing-unavailable-modal',
    title: 'Payments unavailable',
    size: 'sm',
    content: `
      <div class="text-center py-3">
        <div class="text-4xl mb-3">💳</div>
        <p class="text-sm text-slate-600 font-semibold">Swipe payments have not been configured yet.</p>
        <p class="text-xs text-slate-400 mt-2">Please contact support to activate or renew your plan.</p>
        <a href="mailto:support@boliflow.com?subject=Activate%20my%20BoliFlow%20plan" class="inline-flex mt-5 h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-extrabold items-center justify-center">Contact support</a>
        <button id="billing-unavailable-close" class="mt-3 w-full text-xs font-bold text-slate-400 hover:text-slate-600">Close</button>
      </div>
    `,
  });
  setTimeout(() => {
    document.getElementById('billing-unavailable-close')?.addEventListener('click', closeBoliModal);
  }, 0);
}

function planCardsHtml(cfg, period) {
  const currency = cfg.currency || '';
  return PLAN_ORDER.map((key) => {
    const plan = cfg.plans?.[key];
    if (!plan) return '';
    const amount = period === 'YEAR' ? plan.yearlyPrice : plan.price;
    const suffix = period === 'YEAR' ? '/yr' : '/mo';
    const featured = key === 'PRO';
    const features = (plan.features || [])
      .map(f => `<li class="flex items-start gap-2"><span class="text-emerald-500 font-black">✓</span><span>${escapeHtml(f)}</span></li>`)
      .join('');

    return `
      <div class="relative bg-white rounded-2xl p-5 border ${featured ? 'border-orange-400 shadow-lg shadow-orange-500/10' : 'border-slate-200'} flex flex-col">
        ${featured ? '<div class="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-[9px] font-black uppercase tracking-wider">Most popular</div>' : ''}
        <div class="text-[10px] font-black uppercase tracking-wider text-slate-400">${escapeHtml(plan.label || PLAN_LABELS[key])}</div>
        <div class="mt-2 flex items-baseline gap-1">
          <span class="text-2xl font-black text-slate-900">${escapeHtml(currency)}${Number(amount || 0)}</span>
          <span class="text-[11px] text-slate-400 font-bold">${suffix}</span>
        </div>
        <p class="text-[11px] text-slate-500 mt-1 min-h-[30px]">${escapeHtml(plan.tagline || '')}</p>
        <ul class="mt-3 space-y-1.5 text-[11px] text-slate-600 flex-1">${features}</ul>
        <button data-billing-buy="${key}" class="mt-4 h-10 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-extrabold hover:opacity-95 transition">
          Pay with Swipe
        </button>
      </div>
    `;
  }).join('');
}

export async function openPlanChooser({ onPaid } = {}) {
  let cfg;
  try {
    cfg = await api.getBillingConfig();
  } catch (err) {
    toast.error(err.message || 'Could not load billing options');
    return;
  }

  if (!cfg?.enabled) {
    showUnavailable();
    return;
  }

  let period = 'MONTH';

  const content = `
    <div class="space-y-5">
      <div class="text-center">
        <h3 class="text-lg font-black text-slate-900">Choose a plan</h3>
        <p class="text-xs text-slate-500 mt-1">Pay securely with Swipe. Your plan stays active for the paid period.</p>
        ${cfg.subscription ? `<p class="text-[11px] text-slate-400 mt-1">Current: <b>${escapeHtml(PLAN_LABELS[cfg.subscription.plan] || cfg.subscription.plan)}</b> · ${escapeHtml(cfg.subscription.status)}</p>` : ''}
      </div>

      <div class="flex items-center justify-center gap-2">
        <button data-billing-period="MONTH" class="h-9 px-4 rounded-xl text-xs font-extrabold bg-slate-900 text-white">Monthly</button>
        <button data-billing-period="YEAR" class="h-9 px-4 rounded-xl text-xs font-extrabold bg-slate-100 text-slate-600">Yearly <span class="text-emerald-600">(2 months free)</span></button>
      </div>

      <div id="billing-plan-options" class="grid md:grid-cols-3 gap-3">
        ${planCardsHtml(cfg, period)}
      </div>

      <p class="text-[10px] text-slate-400 text-center leading-relaxed">
        Payments are one-off — Swipe does not auto-renew. We'll show the QR/link and activate the plan when the payment completes.
      </p>
    </div>
  `;

  openBoliModal({ id: 'billing-plan-modal', title: 'Upgrade & Billing', content, size: 'lg' });

  setTimeout(() => {
    const paintPeriod = () => {
      document.querySelectorAll('[data-billing-period]').forEach(btn => {
        const active = btn.getAttribute('data-billing-period') === period;
        btn.className = active
          ? 'h-9 px-4 rounded-xl text-xs font-extrabold bg-slate-900 text-white'
          : 'h-9 px-4 rounded-xl text-xs font-extrabold bg-slate-100 text-slate-600';
      });
      const options = document.getElementById('billing-plan-options');
      if (options) options.innerHTML = planCardsHtml(cfg, period);
      wireBuyButtons();
    };

    const wireBuyButtons = () => {
      document.querySelectorAll('[data-billing-buy]').forEach(btn => {
        btn.addEventListener('click', () => {
          const plan = btn.getAttribute('data-billing-buy');
          closeBoliModal();
          openSwipeCheckout(plan, period, onPaid);
        });
      });
    };

    document.querySelectorAll('[data-billing-period]').forEach(btn => {
      btn.addEventListener('click', () => {
        period = btn.getAttribute('data-billing-period') || 'MONTH';
        paintPeriod();
      });
    });

    wireBuyButtons();
  }, 0);
}

export async function openSwipeCheckout(plan, period, onPaid) {
  let order;
  try {
    order = await api.createBillingCheckout({ plan, period });
  } catch (err) {
    toast.error(err.message || 'Could not start Swipe checkout');
    return;
  }

  let stopped = false;
  let timer = null;
  let polls = 0;
  const startedAt = Date.now();

  const paint = () => {
    const body = document.getElementById('billing-checkout-body');
    if (!body) return;

    const isPaid = order.status === 'PAID';
    const isClosed = ['EXPIRED', 'CANCELLED', 'FAILED'].includes(order.status);
    const hasQr = !!order.qrDataUrl;
    const hasLink = !!order.paymentUrl;

    body.innerHTML = `
      <div class="text-center space-y-3">
        <div class="text-[11px] font-black uppercase tracking-wider text-slate-400">
          ${escapeHtml(PLAN_LABELS[plan] || plan)} · ${period === 'YEAR' ? '12 months' : '1 month'}
        </div>
        <div class="text-2xl font-black text-slate-900">${fmtMoney(order.currency, order.amount)}</div>
        <div class="text-xs font-bold ${isPaid ? 'text-emerald-600' : isClosed ? 'text-red-500' : 'text-amber-600'}">
          ${isPaid ? '✓ Payment received' : isClosed ? `Payment ${order.status.toLowerCase()}` : 'Waiting for payment…'}
        </div>

        ${isPaid ? `
          <p class="text-xs text-slate-500">Your plan is active. You can close this window.</p>
        ` : isClosed ? `
          <p class="text-xs text-slate-500">This payment request is no longer payable.</p>
          <button id="billing-new-qr" class="h-10 px-4 rounded-xl bg-orange-500 text-white text-xs font-extrabold">Get a new payment request</button>
        ` : `
          ${hasQr ? `<img src="${order.qrDataUrl}" alt="Swipe payment QR" class="w-48 h-48 mx-auto rounded-2xl border border-slate-200 bg-white p-2" />` : ''}
          ${hasQr ? '<p class="text-[11px] text-slate-400">Scan with the Swipe app to pay.</p>' : ''}
          ${hasLink ? `<a href="${escapeHtml(order.paymentUrl)}" target="_blank" rel="noopener" class="inline-flex h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-extrabold items-center justify-center">Open payment page</a>` : ''}
          ${!hasQr && !hasLink ? '<p class="text-xs text-red-500 font-bold">Swipe did not return a QR code or payment link.</p>' : ''}
          ${order.expiresAt ? `<p class="text-[10px] text-slate-400">Request expires ${new Date(order.expiresAt).toLocaleTimeString()}</p>` : ''}
          <div class="flex flex-col sm:flex-row gap-2 pt-2">
            <button id="billing-check-now" class="flex-1 h-10 rounded-xl bg-slate-100 text-slate-700 text-xs font-extrabold">I've paid — check now</button>
            <button id="billing-close-btn" class="flex-1 h-10 rounded-xl border border-slate-200 text-slate-500 text-xs font-extrabold">Close</button>
          </div>
        `}
      </div>
    `;

    document.getElementById('billing-check-now')?.addEventListener('click', () => check());
    document.getElementById('billing-close-btn')?.addEventListener('click', () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      closeBoliModal();
    });
    document.getElementById('billing-new-qr')?.addEventListener('click', () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      closeBoliModal();
      openSwipeCheckout(plan, period, onPaid);
    });
  };

  const check = async () => {
    if (stopped) return;
    if (Date.now() - startedAt > 10 * 60 * 1000) {
      stopped = true;
      if (timer) clearTimeout(timer);
      return;
    }
    if (!document.getElementById('billing-checkout-modal')) {
      stopped = true;
      if (timer) clearTimeout(timer);
      return;
    }

    polls += 1;

    try {
      const latest = await api.getBillingOrder(order.id);
      order = latest;
      paint();

      if (latest.status === 'PAID') {
        stopped = true;
        if (timer) clearTimeout(timer);
        toast.success('Payment received — your plan is active');
        setTimeout(() => {
          closeBoliModal();
          if (onPaid) onPaid();
        }, 1200);
        return;
      }

      if (['EXPIRED', 'CANCELLED', 'FAILED'].includes(latest.status)) {
        stopped = true;
        if (timer) clearTimeout(timer);
        return;
      }
    } catch {
      // Keep polling; transient network errors are expected on mobile.
    }

    if (!stopped) timer = setTimeout(check, polls > 30 ? 5000 : 2000);
  };

  openBoliModal({
    id: 'billing-checkout-modal',
    title: 'Pay with Swipe',
    size: 'sm',
    content: '<div id="billing-checkout-body"></div>',
  });

  setTimeout(() => {
    paint();
    timer = setTimeout(check, 2000);
  }, 0);
}
