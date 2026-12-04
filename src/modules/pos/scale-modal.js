// BoliFlow POS — Digital Scale & Weighted Item Tare Engine Modal
// Hardware scale simulation, container tare presets, gross/net weight calculation, and add-to-cart

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { toast } from '../../../js/toast.js';
import { bus, EVENTS } from '../../core/events.js';

export function openScaleModal(product, options = {}) {
  if (!product) return;

  const symbol = store.settings?.currencySymbol || '$';
  const unitPrice = Number(product.price) || 0;
  const unitLabel = product.unit || 'kg';

  // State
  let grossWeightKg = Number(options.initialGrossKg) || 0.450;
  let tareWeightKg = Number(options.initialTareKg) || 0;
  let isStable = true;

  const defaultPresets = [
    { name: 'None (No Container)', tareKg: 0.000 },
    { name: 'Paper Bag / Sack', tareKg: 0.015 },
    { name: 'Plastic Deli Tub', tareKg: 0.025 },
    { name: 'Tin / Box Container', tareKg: 0.080 },
  ];

  const tarePresets = (Array.isArray(product.tarePresets) && product.tarePresets.length > 0)
    ? [{ name: 'None (0.000 kg)', tareKg: 0.000 }, ...product.tarePresets]
    : defaultPresets;

  function getNetWeight() {
    return Math.max(0, Math.round((grossWeightKg - tareWeightKg) * 1000) / 1000);
  }

  function getTotalPrice() {
    const net = getNetWeight();
    return Math.round(net * unitPrice * 100) / 100;
  }

  function renderModal() {
    const netWeight = getNetWeight();
    const totalPrice = getTotalPrice();
    const canAdd = netWeight > 0;

    const content = `
      <div class="space-y-4">
        <!-- Product Header Bar -->
        <div class="flex items-center gap-3.5 p-3.5 bg-slate-100 rounded-2xl border border-slate-200/80">
          <img
            src="${product.image || 'https://images.unsplash.com/photo-1587734195503-904fca47e0e9?auto=format&fit=crop&w=600&q=80'}"
            alt="${product.name}"
            class="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200"
            onerror="this.src='https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'"
          />
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                ⚖️ Weighted Product
              </span>
              ${product.categoryName ? `<span class="text-[10px] text-slate-500 font-bold">${product.categoryName}</span>` : ''}
            </div>
            <h3 class="font-extrabold text-sm text-slate-900 truncate mt-0.5">${product.name}</h3>
            <p class="text-xs text-orange-600 font-black">
              ${formatCurrency(unitPrice, symbol)} <span class="text-[10px] text-slate-500 font-normal">per ${unitLabel}</span>
            </p>
          </div>
        </div>

        <!-- Digital LED 7-Segment Weight Console -->
        <div class="p-5 rounded-2xl bg-slate-950 text-white shadow-xl border border-slate-800 space-y-3">
          <div class="flex items-center justify-between text-[11px] font-mono tracking-widest text-slate-400">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full ${isStable ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}"></span>
              <span class="${isStable ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}">
                ${isStable ? '● STABLE' : '◌ MOTION'}
              </span>
            </div>
            <div class="flex items-center gap-3">
              <span>UNIT: ${unitLabel.toUpperCase()}</span>
              <span>SCALE #01</span>
            </div>
          </div>

          <!-- Digital Numbers -->
          <div class="flex items-baseline justify-between py-2 border-y border-slate-800/80">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Net Weight</span>
              <div class="text-4xl sm:text-5xl font-black font-mono tracking-tight text-emerald-400 drop-shadow-[0_0_12px_rgba(52,211,153,0.35)]">
                ${netWeight.toFixed(3)}
                <span class="text-xl sm:text-2xl text-emerald-600 font-sans">${unitLabel}</span>
              </div>
            </div>

            <div class="text-right">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Total Cost</span>
              <div class="text-3xl sm:text-4xl font-black font-mono tracking-tight text-white">
                ${formatCurrency(totalPrice, symbol)}
              </div>
            </div>
          </div>

          <!-- Gross & Tare Sub-Indicators -->
          <div class="grid grid-cols-2 gap-3 pt-1 text-xs font-mono">
            <div class="flex items-center justify-between bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-800">
              <span class="text-slate-400 text-[11px]">Gross Weight:</span>
              <span class="text-slate-200 font-bold">${grossWeightKg.toFixed(3)} ${unitLabel}</span>
            </div>
            <div class="flex items-center justify-between bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-800">
              <span class="text-amber-400 text-[11px]">Tare Deducted:</span>
              <span class="text-amber-300 font-bold">-${tareWeightKg.toFixed(3)} ${unitLabel}</span>
            </div>
          </div>
        </div>

        <!-- Container Tare Deduction Presets -->
        <div class="space-y-2">
          <label class="block text-xs font-bold text-slate-700 flex items-center justify-between">
            <span>Container / Tare Deduction Preset</span>
            <span class="text-[10px] font-normal text-slate-400">Select container placed on scale</span>
          </label>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            ${tarePresets.map(preset => {
              const active = Math.abs(tareWeightKg - preset.tareKg) < 0.001;
              return `
                <button
                  data-tare-val="${preset.tareKg}"
                  class="p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-400/20'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }"
                >
                  <span class="font-extrabold text-xs block truncate">${preset.name}</span>
                  <span class="text-[10px] ${active ? 'text-amber-700 font-bold' : 'text-slate-400'} block">
                    ${preset.tareKg > 0 ? `-${preset.tareKg.toFixed(3)} kg` : '0.000 kg'}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Scale Simulation & Adjustment Controls -->
        <div class="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
              <span>🎛️</span>
              <span>Manual Weight Input & Scale Simulator</span>
            </span>
            <span class="text-[10px] text-slate-400">For hardware test or touch entry</span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1.5 flex-1 min-w-[140px]">
              <input
                id="manual-gross-input"
                type="number"
                step="0.05"
                min="0"
                max="50"
                value="${grossWeightKg.toFixed(3)}"
                class="w-full h-10 px-3 font-mono font-bold text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span class="text-xs font-bold text-slate-500">${unitLabel}</span>
            </div>

            <div class="flex items-center gap-1.5">
              <button data-quick-add-g="0.100" class="h-10 px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer shadow-xs">
                +100g
              </button>
              <button data-quick-add-g="0.250" class="h-10 px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer shadow-xs">
                +250g
              </button>
              <button data-quick-add-g="0.500" class="h-10 px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer shadow-xs">
                +500g
              </button>
              <button data-quick-add-g="1.000" class="h-10 px-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer shadow-xs">
                +1.0kg
              </button>
              <button id="zero-scale-btn" class="h-10 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-xs transition cursor-pointer shadow-xs" title="Reset Gross Weight to 0">
                Zero
              </button>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div>
            <span class="text-[11px] text-slate-400 block">Total for Cart</span>
            <span class="text-xl font-black text-slate-900">${formatCurrency(totalPrice, symbol)}</span>
          </div>

          <div class="flex items-center gap-2">
            <button
              id="cancel-scale-btn"
              class="h-11 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="submit-scale-btn"
              ${!canAdd ? 'disabled' : ''}
              class="h-11 px-6 rounded-xl font-black text-xs transition flex items-center gap-2 cursor-pointer shadow-md ${
                canAdd
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }"
            >
              <span>Add to Order (${netWeight.toFixed(3)} ${unitLabel})</span>
              <span>⚖️</span>
            </button>
          </div>
        </div>
      </div>
    `;

    openBoliModal({
      title: '⚖️ Digital Scale Integration',
      content,
      size: 'max-w-xl',
      onRender: (modalEl) => {
        // Tare presets
        modalEl.querySelectorAll('[data-tare-val]').forEach(btn => {
          btn.addEventListener('click', () => {
            tareWeightKg = parseFloat(btn.getAttribute('data-tare-val')) || 0;
            renderModal();
          });
        });

        // Quick add weight
        modalEl.querySelectorAll('[data-quick-add-g]').forEach(btn => {
          btn.addEventListener('click', () => {
            const addKg = parseFloat(btn.getAttribute('data-quick-add-g')) || 0;
            grossWeightKg = Math.round((grossWeightKg + addKg) * 1000) / 1000;
            renderModal();
          });
        });

        // Manual Gross Input
        const grossInput = modalEl.querySelector('#manual-gross-input');
        if (grossInput) {
          grossInput.addEventListener('change', (e) => {
            grossWeightKg = Math.max(0, parseFloat(e.target.value) || 0);
            renderModal();
          });
        }

        // Zero Scale
        modalEl.querySelector('#zero-scale-btn')?.addEventListener('click', () => {
          grossWeightKg = 0;
          renderModal();
        });

        // Cancel
        modalEl.querySelector('#cancel-scale-btn')?.addEventListener('click', () => {
          closeBoliModal();
        });

        // Submit weighted item to cart
        modalEl.querySelector('#submit-scale-btn')?.addEventListener('click', () => {
          const net = getNetWeight();
          if (net <= 0) {
            toast.error('Net weight must be greater than zero');
            return;
          }

          store.addWeightedItemToCart({
            productId: product.id,
            grossWeightKg,
            tareKg: tareWeightKg,
            netWeightKg: net,
            unitPrice
          });

          bus.emit(EVENTS.ITEM_ADDED, { productId: product.id, netWeightKg: net });
          toast.success(`⚖️ Added ${product.name} (${net.toFixed(3)} ${unitLabel} = ${formatCurrency(totalPrice, symbol)})`);
          closeBoliModal();
          if (typeof options.onAdded === 'function') {
            options.onAdded();
          }
        });
      }
    });
  }

  renderModal();
}
