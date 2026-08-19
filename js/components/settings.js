// BoliFlow POS — Settings (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliInput, BoliSelect } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliStatCard } from '../../src/ui/stat-card.js';
import { BoliBadge } from '../../src/ui/badge.js';

export function renderSettingsComponent(container) {
  const settings = store.settings;
  const outlets = store.outlets || [];
  const activeOutletId = settings.activeOutletId || 'outlet-1';

  const outletCards = outlets.map(o => `
    <div class="flex items-center justify-between p-4 rounded-2xl border ${o.id === activeOutletId ? 'border-orange-500 bg-orange-50/50' : 'border-slate-200 bg-white'}">
      <div>
        <div class="font-extrabold text-slate-900 text-sm flex items-center gap-2">
          <span>${o.name}</span>
          ${o.id === activeOutletId ? BoliBadge({ label: 'ACTIVE', variant: 'primary' }) : ''}
        </div>
        <div class="text-xs text-slate-400 mt-0.5">${o.address} • Code: ${o.code}</div>
      </div>
      ${o.id !== activeOutletId
        ? BoliButton({ id: `switch-outlet-${o.id}`, label: 'Switch to Outlet', variant: 'secondary', size: 'sm' })
        : '<span class="text-xs font-bold text-emerald-600">✓ Current Active</span>'
      }
    </div>
  `).join('');

  const currencyOptions = [
    { value: '$', label: '$ (USD / AUD / CAD)' },
    { value: 'MVR', label: 'MVR (Maldivian Rufiyaa)' },
    { value: '€', label: '€ (Euro)' },
    { value: '£', label: '£ (GBP)' },
    { value: '₹', label: '₹ (INR)' },
    { value: 'AED', label: 'AED (Dirham)' }
  ];

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">SaaS & Store Settings</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage multi-outlet locations, subscription tier, tax rates, and backup</p>
        </div>
      </div>

      <div class="max-w-3xl space-y-6">
        <!-- SAAS SUBSCRIPTION TIER BANNER -->
        ${BoliCard({
          className: 'bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-6 text-white shadow-xl',
          body: `
            <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  ${BoliBadge({ label: 'Active Plan', variant: 'primary' })}
                  <h2 class="text-xl font-black">${settings.subscriptionTier || 'Pro Cafe & Takeout SaaS'}</h2>
                </div>
                <p class="text-xs text-slate-300 mt-1">Multi-location POS, Kitchen Display System (KDS), cloud sync & automated reports included.</p>
              </div>
              <div class="flex items-center gap-2">
                ${BoliButton({ id: 'export-json-btn', label: 'Export Backup (JSON)', variant: 'secondary', icon: '💾' })}
              </div>
            </div>
          `
        })}

        <!-- OUTLETS MANAGEMENT CARD -->
        ${BoliCard({
          className: 'p-6 space-y-4',
          header: `
            <div>
              <h3 class="text-lg font-bold text-slate-900">🏬 Store Outlets & Locations</h3>
              <p class="text-xs text-slate-400">Switch active register location or manage outlets</p>
            </div>
          `,
          body: `<div class="space-y-3">${outletCards}</div>`
        })}

        <!-- BUSINESS PROFILE & TAX SETTINGS -->
        ${BoliCard({
          className: 'p-6 space-y-6',
          header: '<h3 class="text-lg font-bold text-slate-900">⚙️ Store Details & Tax Configuration</h3>',
          body: `
            <form id="settings-form" class="space-y-4">
              ${BoliInput({ id: 'set-shop-name', label: 'Business / Shop Name', value: settings.shopName })}

              <div class="grid grid-cols-2 gap-4">
                ${BoliInput({ id: 'set-tax-rate', label: 'Tax / GST Rate (%)', type: 'number', value: settings.taxRate })}
                ${BoliSelect({ id: 'set-currency', label: 'Currency Symbol', options: currencyOptions, selectedValue: settings.currencySymbol })}
              </div>

              ${BoliInput({ id: 'set-address', label: 'Address', value: settings.shopAddress })}
              ${BoliInput({ id: 'set-phone', label: 'Phone', value: settings.shopPhone })}
              ${BoliInput({ id: 'set-footer', label: 'Receipt Footer Note', value: settings.receiptFooter })}

              <div class="pt-4 border-t border-slate-100 flex items-center justify-between">
                ${BoliButton({ id: 'reset-sample-data-btn', label: 'Reset Demo Factory Data', variant: 'danger' })}
                ${BoliButton({ id: 'save-settings-btn', label: 'Save Settings', variant: 'primary', className: 'h-12 px-8' })}
              </div>
            </form>
          `
        })}
      </div>
    </div>
  `;

  // Attach event handlers
  outlets.forEach(o => {
    if (o.id !== activeOutletId) {
      document.getElementById(`switch-outlet-${o.id}`)?.addEventListener('click', () => {
        store.setActiveOutlet(o.id);
        bus.emit(EVENTS.OUTLET_CHANGED, { outletId: o.id });
        renderSettingsComponent(container);
      });
    }
  });

  document.getElementById('settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    store.updateSettings({
      shopName: document.getElementById('set-shop-name').value,
      taxRate: parseFloat(document.getElementById('set-tax-rate').value) || 0,
      currencySymbol: document.getElementById('set-currency').value,
      shopAddress: document.getElementById('set-address').value,
      shopPhone: document.getElementById('set-phone').value,
      receiptFooter: document.getElementById('set-footer').value
    });
    bus.emit(EVENTS.SETTINGS_CHANGED);
    alert('Settings saved successfully!');
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const backupData = {
      products: store.products,
      categories: store.categories,
      orders: store.orders,
      settings: store.settings,
      outlets: store.outlets,
      exportDate: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BoliFlow_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });

  document.getElementById('reset-sample-data-btn')?.addEventListener('click', () => {
    if (confirm('Are you sure you want to reset all data back to original demo catalog?')) {
      store.resetToSampleData();
      location.reload();
    }
  });
}
