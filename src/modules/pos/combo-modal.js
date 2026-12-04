// BoliFlow POS — Dynamic Multi-Step Meal Combo & Bundle Builder Modal
// Allows cashiers to construct customizable meal combos with step-by-step selections and upcharges

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { toast } from '../../../js/toast.js';
import { bus, EVENTS } from '../../core/events.js';

export function openComboModal(combo, options = {}) {
  if (!combo) return;

  const symbol = store.settings?.currencySymbol || '$';
  const steps = combo.steps || [];
  let currentStepIndex = 0;

  // Track user selections: { [stepId]: { option, product, upcharge } }
  const selections = {};

  // Preselect the first option for required steps if default
  steps.forEach(step => {
    if (step.required && step.options && step.options.length > 0) {
      const defaultOpt = step.options[0];
      const prod = store.products.find(p => p.id === defaultOpt.productId);
      selections[step.id] = {
        stepId: step.id,
        stepTitle: step.title,
        productId: defaultOpt.productId,
        productName: defaultOpt.name || prod?.name || 'Selected Item',
        upcharge: Number(defaultOpt.upcharge) || 0,
        selectedOption: defaultOpt,
        product: prod
      };
    }
  });

  function computeTotal() {
    const base = Number(combo.comboPrice) || 0;
    const upcharges = Object.values(selections).reduce((sum, s) => sum + (Number(s.upcharge) || 0), 0);
    return Math.round((base + upcharges) * 100) / 100;
  }

  function allRequiredStepsSatisfied() {
    return steps.every(step => {
      if (!step.required) return true;
      return !!selections[step.id];
    });
  }

  function renderModal() {
    const total = computeTotal();
    const canSubmit = allRequiredStepsSatisfied();
    const currentStep = steps[currentStepIndex] || steps[0];

    const content = `
      <div class="space-y-4">
        <!-- Combo Hero Banner -->
        <div class="relative overflow-hidden rounded-2xl bg-gradient-to-r from-purple-900 to-indigo-900 text-white p-4 sm:p-5 shadow-md">
          <div class="flex items-start justify-between gap-4">
            <div class="flex-1">
              <div class="flex items-center gap-2 mb-1">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-500/30 text-purple-200 border border-purple-400/30">
                  ✨ ${combo.badge || 'Value Deal'}
                </span>
                ${combo.savingsEstimate ? `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Save ~${formatCurrency(combo.savingsEstimate, symbol)}
                  </span>
                ` : ''}
              </div>
              <h2 class="text-xl font-extrabold text-white tracking-tight">${combo.name}</h2>
              <p class="text-xs text-purple-200 mt-1 max-w-xl">${combo.description}</p>
            </div>
            <div class="text-right shrink-0">
              <span class="text-[10px] uppercase font-bold text-purple-300 block">Combo Price</span>
              <span class="text-2xl font-black text-white">${formatCurrency(total, symbol)}</span>
              ${combo.comboPrice !== total ? `
                <span class="text-[10px] text-purple-300 block line-through">Base: ${formatCurrency(combo.comboPrice, symbol)}</span>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- Step Navigation Tabs -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-100">
          ${steps.map((step, idx) => {
            const isSelected = !!selections[step.id];
            const isCurrent = idx === currentStepIndex;
            return `
              <button
                data-step-nav="${idx}"
                class="px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-purple-600 text-white shadow-sm'
                    : (isSelected
                        ? 'bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                }"
              >
                <span class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                  isCurrent
                    ? 'bg-white text-purple-700'
                    : (isSelected ? 'bg-purple-600 text-white' : 'bg-slate-300 text-slate-700')
                }">
                  ${isSelected ? '✓' : idx + 1}
                </span>
                <span>${step.title}</span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Current Step Option Selection Grid -->
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <span>Step ${currentStepIndex + 1} of ${steps.length}:</span>
                <span class="text-purple-700">${currentStep.title}</span>
              </h3>
              <p class="text-[11px] text-slate-400">Choose one option for this component of your combo.</p>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${currentStep.required ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-500'}">
              ${currentStep.required ? 'Required' : 'Optional'}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto pr-1">
            ${(currentStep.options || []).map(option => {
              const prod = store.products.find(p => p.id === option.productId);
              const isChosen = selections[currentStep.id]?.productId === option.productId;
              const upcharge = Number(option.upcharge) || 0;

              return `
                <div
                  data-select-option="${option.productId}"
                  class="p-3 rounded-2xl border transition cursor-pointer flex items-center gap-3 relative group ${
                    isChosen
                      ? 'bg-purple-50/80 border-purple-400 ring-2 ring-purple-500/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-purple-300 hover:bg-slate-50/70'
                  }"
                >
                  <img
                    src="${prod?.image || 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'}"
                    alt="${option.name}"
                    class="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100"
                    onerror="this.src='https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80'"
                  />
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-1">
                      <h4 class="font-bold text-xs text-slate-900 truncate group-hover:text-purple-700 transition">
                        ${option.name || prod?.name || 'Item'}
                      </h4>
                      <span class="w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        isChosen ? 'border-purple-600 bg-purple-600 text-white text-[10px]' : 'border-slate-300'
                      }">
                        ${isChosen ? '✓' : ''}
                      </span>
                    </div>

                    ${prod?.dietaryTags && prod.dietaryTags.length > 0 ? `
                      <div class="flex flex-wrap gap-1 mt-1">
                        ${prod.dietaryTags.slice(0, 2).map(tag => `
                          <span class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">${tag}</span>
                        `).join('')}
                      </div>
                    ` : ''}

                    <div class="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-100/70">
                      <span class="text-[10px] text-slate-400">Regular: ${formatCurrency(prod?.price || 0, symbol)}</span>
                      <span class="text-[11px] font-extrabold ${upcharge > 0 ? 'text-amber-600' : 'text-emerald-600'}">
                        ${upcharge > 0 ? `+${formatCurrency(upcharge, symbol)}` : 'Included'}
                      </span>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Selected Choices Summary Tray -->
        <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5">
          <div class="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center justify-between">
            <span>Current Combo Summary</span>
            <span class="text-purple-700 font-extrabold">${Object.keys(selections).length} of ${steps.length} Chosen</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            ${steps.map(step => {
              const sel = selections[step.id];
              return `
                <div class="p-2 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between">
                  <div class="truncate mr-1">
                    <span class="text-[10px] text-slate-400 block truncate">${step.title}:</span>
                    <span class="font-bold text-slate-800 truncate block">${sel ? sel.productName : '<span class="text-amber-600 italic">Not chosen</span>'}</span>
                  </div>
                  ${sel && sel.upcharge > 0 ? `
                    <span class="text-[10px] font-black text-amber-600 shrink-0">+${formatCurrency(sel.upcharge, symbol)}</span>
                  ` : (sel ? `<span class="text-[10px] font-bold text-emerald-600 shrink-0">Inc.</span>` : '')}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Action Footer -->
        <div class="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div>
            <span class="text-xs text-slate-400 block font-medium">Total Combo Price</span>
            <span class="text-xl font-black text-purple-900">${formatCurrency(total, symbol)}</span>
          </div>

          <div class="flex items-center gap-2">
            <button
              id="cancel-combo-btn"
              class="h-11 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="submit-combo-btn"
              ${!canSubmit ? 'disabled' : ''}
              class="h-11 px-6 rounded-xl font-black text-xs transition flex items-center gap-2 cursor-pointer shadow-md ${
                canSubmit
                  ? 'bg-purple-600 hover:bg-purple-700 text-white active:scale-95'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }"
            >
              <span>Add Combo to Order</span>
              <span>🛒</span>
            </button>
          </div>
        </div>
      </div>
    `;

    openBoliModal({
      title: '🌟 Build Your Meal Combo',
      content,
      size: 'max-w-2xl',
      onRender: (modalEl) => {
        // Step navigation
        modalEl.querySelectorAll('[data-step-nav]').forEach(btn => {
          btn.addEventListener('click', () => {
            currentStepIndex = parseInt(btn.getAttribute('data-step-nav'), 10) || 0;
            renderModal();
          });
        });

        // Option selection
        modalEl.querySelectorAll('[data-select-option]').forEach(el => {
          el.addEventListener('click', () => {
            const prodId = el.getAttribute('data-select-option');
            const step = steps[currentStepIndex];
            const opt = (step.options || []).find(o => o.productId === prodId);
            const prod = store.products.find(p => p.id === prodId);

            if (opt) {
              selections[step.id] = {
                stepId: step.id,
                stepTitle: step.title,
                productId: opt.productId,
                productName: opt.name || prod?.name || 'Selected Item',
                upcharge: Number(opt.upcharge) || 0,
                selectedOption: opt,
                product: prod
              };

              // Automatically advance to next step if there is one
              if (currentStepIndex < steps.length - 1) {
                currentStepIndex += 1;
              }
              renderModal();
            }
          });
        });

        // Cancel
        modalEl.querySelector('#cancel-combo-btn')?.addEventListener('click', () => {
          closeBoliModal();
        });

        // Submit to cart
        modalEl.querySelector('#submit-combo-btn')?.addEventListener('click', () => {
          if (!allRequiredStepsSatisfied()) {
            toast.error('Please complete all required combo steps');
            return;
          }

          const selectionList = Object.values(selections);
          store.addComboToCart(combo.id, selectionList);
          bus.emit(EVENTS.ITEM_ADDED, { comboId: combo.id });
          toast.success(`✨ Added ${combo.name} to order!`);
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
