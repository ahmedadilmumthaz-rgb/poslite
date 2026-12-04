// BoliFlow POS — Onboarding Wizard
// 4-step flow: Business Details -> Owner Account -> First Outlet -> Review & Create
//
// NOTE: Public self-serve signup is disabled. Tenant provisioning now requires
// a SUPER_ADMIN session; the public flow posts to /onboarding/request-access.
// This wizard is kept for an authenticated admin entry point.

import { api } from '../api-client.js';

const BUSINESS_TYPES = [
  { value: 'CAFE', label: 'Cafe', icon: '\u2615' },
  { value: 'BAKERY', label: 'Bakery', icon: '\uD83E\uDD50' },
  { value: 'RESTAURANT', label: 'Restaurant', icon: '\uD83C\uDF7D\uFE0F' },
  { value: 'TAKEAWAY', label: 'Takeaway', icon: '\uD83E\uDD61' },
  { value: 'RETAIL', label: 'Retail Shop', icon: '\uD83D\uDECD\uFE0F' },
  { value: 'OTHER', label: 'Other', icon: '\uD83D\uDCE6' },
];

const INPUT_CLASS = 'w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition';
const LABEL_CLASS = 'block text-xs font-bold text-slate-700 mb-1.5';
const CARD_CLASS = 'bg-white rounded-3xl shadow-xl border border-slate-200/60 p-6 mb-6';

export function renderOnboardingWizard(container) {
  let currentStep = 0;
  let submitting = false;
  const data = {
    businessName: '',
    businessType: 'CAFE',
    owner: { name: '', email: '', password: '', confirmPassword: '' },
    outlet: { name: 'Main Branch', phone: '' },
  };

  function render() {
    const steps = [0, 1, 2, 3];
    const stepHtml = steps.map(i => {
      const dotClass = i < currentStep
        ? 'bg-orange-500 text-white'
        : i === currentStep
        ? 'bg-orange-500 text-white ring-4 ring-orange-100'
        : 'bg-slate-100 text-slate-400';
      const label = i < currentStep ? '\u2713' : String(i + 1);
      const connector = i < 3
        ? '<div class="w-8 h-0.5 ' + (i < currentStep ? 'bg-orange-400' : 'bg-slate-200') + '"></div>'
        : '';
      return '<div class="flex items-center gap-2"><div class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ' + dotClass + '">' + label + '</div>' + connector + '</div>';
    }).join('');

    container.innerHTML = '\
      <div class="flex items-center justify-center min-h-[80vh] px-4">\
        <div class="w-full max-w-lg">\
          <div class="text-center mb-8">\
            <div class="w-16 h-16 bg-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/30">\
              <span class="text-white text-2xl font-black">B</span>\
            </div>\
            <h1 class="text-2xl font-black text-slate-900">Set Up Your Store</h1>\
            <p class="text-sm text-slate-500 mt-1">Get started in just a few steps</p>\
          </div>\
          <div class="flex items-center justify-center gap-2 mb-8">' + stepHtml + '</div>\
          <div class="' + CARD_CLASS + '">' + renderStep() + '</div>\
          <div id="onboard-error" class="hidden text-xs text-red-600 font-semibold bg-red-50 rounded-xl px-4 py-2 mb-4 text-center"></div>\
          <div class="flex gap-3">\
            ' + (currentStep > 0 ? '<button id="onboard-back" class="flex-1 h-12 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-2xl transition">Back</button>' : '') + '\
            <button id="onboard-next" class="flex-1 h-12 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-orange-500/30 transition active:scale-[0.98]">' + (currentStep === 3 ? 'Create My Store' : 'Continue') + '</button>\
          </div>\
        </div>\
      </div>';

    document.getElementById('onboard-next').addEventListener('click', handleNext);
    const backBtn = document.getElementById('onboard-back');
    if (backBtn) backBtn.addEventListener('click', () => { currentStep--; render(); });

    document.querySelectorAll('[data-btype]').forEach(el => {
      el.addEventListener('click', () => {
        data.businessType = el.dataset.btype;
        document.querySelectorAll('[data-btype]').forEach(b => {
          b.className = b.dataset.btype === data.businessType
            ? 'flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 border-orange-400 bg-orange-50 cursor-pointer transition'
            : 'flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 border-slate-100 hover:border-slate-300 cursor-pointer transition';
        });
      });
    });

    container.querySelectorAll('input').forEach(input => {
      input.addEventListener('input', (e) => {
        const field = e.target.dataset.field;
        if (field) {
          const parts = field.split('.');
          if (parts[0] === 'owner') data.owner[parts[1]] = e.target.value;
          else if (parts[0] === 'outlet') data.outlet[parts[1]] = e.target.value;
          else data[field] = e.target.value;
        }
      });
    });
  }

  function renderStep() {
    switch (currentStep) {
      case 0: return renderBusinessStep();
      case 1: return renderOwnerStep();
      case 2: return renderOutletStep();
      case 3: return renderReviewStep();
    }
  }

  function renderBusinessStep() {
    var typeCards = BUSINESS_TYPES.map(function(bt) {
      var selected = data.businessType === bt.value;
      var cls = selected
        ? 'border-orange-400 bg-orange-50'
        : 'border-slate-100 hover:border-slate-300';
      return '<div data-btype="' + bt.value + '" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 ' + cls + ' cursor-pointer transition"><span class="text-xl">' + bt.icon + '</span><span class="text-[11px] font-bold text-slate-700">' + bt.label + '</span></div>';
    }).join('');

    return '<h2 class="text-lg font-extrabold text-slate-900 mb-1">Business Details</h2>\
      <p class="text-xs text-slate-500 mb-5">Tell us about your business</p>\
      <div class="space-y-4">\
        <div>\
          <label class="' + LABEL_CLASS + '">Business Name *</label>\
          <input type="text" data-field="businessName" value="' + esc(data.businessName) + '" placeholder="e.g. Ocean Cafe" class="' + INPUT_CLASS + '" />\
        </div>\
        <div>\
          <label class="block text-xs font-bold text-slate-700 mb-2">Business Type</label>\
          <div class="grid grid-cols-3 gap-2">' + typeCards + '</div>\
        </div>\
      </div>';
  }

  function renderOwnerStep() {
    return '<h2 class="text-lg font-extrabold text-slate-900 mb-1">Owner Account</h2>\
      <p class="text-xs text-slate-500 mb-5">This will be your admin login</p>\
      <div class="space-y-4">\
        <div><label class="' + LABEL_CLASS + '">Full Name *</label>\
          <input type="text" data-field="owner.name" value="' + esc(data.owner.name) + '" placeholder="e.g. Ahmed Adil" class="' + INPUT_CLASS + '" /></div>\
        <div><label class="' + LABEL_CLASS + '">Email *</label>\
          <input type="email" data-field="owner.email" value="' + esc(data.owner.email) + '" placeholder="e.g. ahmed@oceancafe.com" class="' + INPUT_CLASS + '" /></div>\
        <div><label class="' + LABEL_CLASS + '">Password *</label>\
          <input type="password" data-field="owner.password" value="' + esc(data.owner.password) + '" placeholder="Min 8 chars, 1 upper, 1 lower, 1 number" class="' + INPUT_CLASS + '" /></div>\
        <div><label class="' + LABEL_CLASS + '">Confirm Password *</label>\
          <input type="password" data-field="owner.confirmPassword" value="' + esc(data.owner.confirmPassword) + '" placeholder="Re-enter password" class="' + INPUT_CLASS + '" /></div>\
      </div>';
  }

  function renderOutletStep() {
    return '<h2 class="text-lg font-extrabold text-slate-900 mb-1">First Outlet</h2>\
      <p class="text-xs text-slate-500 mb-5">Set up your first register location</p>\
      <div class="space-y-4">\
        <div><label class="' + LABEL_CLASS + '">Outlet Name *</label>\
          <input type="text" data-field="outlet.name" value="' + esc(data.outlet.name) + '" placeholder="e.g. Main Branch" class="' + INPUT_CLASS + '" /></div>\
        <div><label class="' + LABEL_CLASS + '">Phone (optional)</label>\
          <input type="tel" data-field="outlet.phone" value="' + esc(data.outlet.phone) + '" placeholder="e.g. +960-777-1234" class="' + INPUT_CLASS + '" /></div>\
      </div>';
  }

  function renderReviewStep() {
    var bt = BUSINESS_TYPES.find(function(b) { return b.value === data.businessType; });
    return '<h2 class="text-lg font-extrabold text-slate-900 mb-1">Review & Create</h2>\
      <p class="text-xs text-slate-500 mb-5">Everything looks good? Let\'s launch your store.</p>\
      <div class="space-y-4">\
        <div class="bg-slate-50 rounded-2xl p-4">\
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Business</div>\
          <div class="flex items-center gap-3">\
            <span class="text-2xl">' + (bt ? bt.icon : '\uD83D\uDCE6') + '</span>\
            <div><div class="text-sm font-extrabold text-slate-900">' + esc(data.businessName || 'Untitled') + '</div>\
            <div class="text-xs text-slate-500">' + (bt ? bt.label : data.businessType) + '</div></div>\
          </div>\
        </div>\
        <div class="bg-slate-50 rounded-2xl p-4">\
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Owner</div>\
          <div class="text-sm font-bold text-slate-900">' + esc(data.owner.name || 'Not set') + '</div>\
          <div class="text-xs text-slate-500">' + esc(data.owner.email || 'Not set') + '</div>\
          <div class="text-xs text-slate-400 mt-1">Role: Owner \u2022 30-day free trial</div>\
        </div>\
        <div class="bg-slate-50 rounded-2xl p-4">\
          <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Outlet</div>\
          <div class="text-sm font-bold text-slate-900">' + esc(data.outlet.name || 'Not set') + '</div>\
          <div class="text-xs text-slate-500">' + esc(data.outlet.phone || 'No phone') + '</div>\
        </div>\
        <div class="bg-orange-50 rounded-2xl p-4 border border-orange-200">\
          <div class="flex items-start gap-3">\
            <span class="text-lg mt-0.5">\uD83C\uDF1F</span>\
            <div><div class="text-sm font-extrabold text-orange-800">30-Day Free Trial</div>\
            <div class="text-xs text-orange-600 mt-0.5">No credit card required. Full access to all features.</div></div>\
          </div>\
        </div>\
      </div>';
  }

  function validate() {
    switch (currentStep) {
      case 0:
        if (!data.businessName.trim()) return 'Business name is required';
        break;
      case 1:
        if (!data.owner.name.trim()) return 'Full name is required';
        if (!data.owner.email.trim() || !data.owner.email.includes('@')) return 'Valid email is required';
        if (data.owner.password.length < 8) return 'Password must be at least 8 characters';
        if (!/[A-Z]/.test(data.owner.password)) return 'Password needs at least one uppercase letter';
        if (!/[a-z]/.test(data.owner.password)) return 'Password needs at least one lowercase letter';
        if (!/[0-9]/.test(data.owner.password)) return 'Password needs at least one number';
        if (data.owner.password !== data.owner.confirmPassword) return 'Passwords do not match';
        break;
      case 2:
        if (!data.outlet.name.trim()) return 'Outlet name is required';
        break;
    }
    return null;
  }

  async function handleNext() {
    var err = validate();
    if (err) {
      showError(err);
      return;
    }

    if (currentStep < 3) {
      currentStep++;
      render();
      return;
    }

    // Step 3: Submit
    var btn = document.getElementById('onboard-next');
    btn.textContent = 'Creating your store...';
    btn.disabled = true;
    submitting = true;

    try {
      var result = await api.request('/onboarding/create-tenant', {
        method: 'POST',
        body: JSON.stringify({
          businessName: data.businessName,
          businessType: data.businessType,
          owner: {
            name: data.owner.name,
            email: data.owner.email,
            password: data.owner.password,
          },
          outlet: {
            name: data.outlet.name,
            phone: data.outlet.phone || undefined,
          },
        }),
      });

      api.setToken(result.accessToken);
      localStorage.setItem('boliflow_refresh_token', result.refreshToken);
      localStorage.setItem('boliflow_current_user', JSON.stringify(result.user));
      localStorage.setItem('boliflow_current_tenant', JSON.stringify(result.tenant));

      window.location.reload();
    } catch (error) {
      showError(error.message || 'Failed to create store');
      btn.textContent = 'Create My Store';
      btn.disabled = false;
      submitting = false;
    }
  }

  function showError(msg) {
    var el = document.getElementById('onboard-error');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function esc(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  render();
}
