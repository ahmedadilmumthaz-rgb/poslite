// BoliFlow POS — Split Bill / Split Check Modal
// Supports Split Evenly (2 to 8 guests) and Split by Item / Seat

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { modalClasses } from '../../core/theme.js';
import { toast } from '../../../js/toast.js';
import { openReceiptModal } from '../../../js/utils/printer.js';

export function openSplitBillModal() {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  const calculations = store.getCartCalculations();
  if (!calculations.items || calculations.items.length === 0) {
    toast.warn('Cart is empty. Add items before splitting bill.');
    return;
  }

  const symbol = store.settings.currencySymbol || '$';
  let splitMode = 'evenly'; // 'evenly' | 'by_item'
  let splitWays = 2; // 2 to 8

  // State for Split by Item
  // checkAssignments: map of lineId/idx -> checkIndex (0 = Check 1, 1 = Check 2, etc.)
  let checkCount = 2;
  const items = calculations.items;
  const itemAssignments = items.map((_, i) => (i % 2 === 0 ? 0 : 1)); // default distribute or all to 0

  function renderModal() {
    const total = calculations.grandTotal;
    const perPerson = Math.round((total / splitWays) * 100) / 100;

    // Split by Item calculations
    const checkTotals = Array.from({ length: checkCount }, (_, cIdx) => {
      let sub = 0;
      const checkItems = items.filter((_, i) => itemAssignments[i] === cIdx);
      sub = checkItems.reduce((s, it) => s + it.itemTotal, 0);
      const ratio = calculations.subtotal > 0 ? sub / calculations.subtotal : 1 / checkCount;
      const tax = Math.round((calculations.taxAmount * ratio) * 100) / 100;
      const sc = Math.round((calculations.serviceChargeAmount * ratio) * 100) / 100;
      const tot = sub + tax + sc;
      return { checkIndex: cIdx, items: checkItems, subtotal: sub, tax, serviceCharge: sc, total: tot };
    });

    return `
      <div class="${modalClasses.overlay}">
        <div class="bg-white rounded-3xl p-6 max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl animate-scale-up">
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center font-black text-xl shadow-inner">
                ✂️
              </div>
              <div>
                <h3 class="font-extrabold text-base text-slate-900">Split Bill / Split Check</h3>
                <p class="text-xs text-slate-500 font-medium">Total: <strong class="text-slate-900">${formatCurrency(total, symbol)}</strong> (${items.length} items)</p>
              </div>
            </div>
            <button id="close-split-modal-btn" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition">✕</button>
          </div>

          <!-- Mode Toggle Tabs -->
          <div class="flex gap-2 my-4 p-1 bg-slate-100 rounded-2xl">
            <button id="tab-split-evenly" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition cursor-pointer ${splitMode === 'evenly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">
              ⚖️ Split Evenly
            </button>
            <button id="tab-split-items" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition cursor-pointer ${splitMode === 'by_item' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">
              🍽️ Split by Item / Seat
            </button>
          </div>

          <!-- Body Content -->
          <div class="flex-1 overflow-y-auto pr-1">
            ${splitMode === 'evenly' ? `
              <!-- SPLIT EVENLY MODE -->
              <div class="space-y-4">
                <div class="text-center p-6 bg-orange-50/50 border border-orange-100 rounded-3xl">
                  <span class="text-xs font-bold text-orange-600 uppercase tracking-widest block mb-1">Each Guest Pays</span>
                  <div class="text-4xl font-black text-slate-900 font-mono">${formatCurrency(perPerson, symbol)}</div>
                  <span class="text-xs text-slate-500 mt-1 block">Split ${splitWays} ways across total ${formatCurrency(total, symbol)}</span>
                </div>

                <div>
                  <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Number of Guests / Checks</label>
                  <div class="grid grid-cols-7 gap-2">
                    ${[2, 3, 4, 5, 6, 7, 8].map(n => `
                      <button 
                        type="button" 
                        data-split-ways="${n}"
                        class="h-11 rounded-2xl font-black text-sm transition cursor-pointer border ${splitWays === n ? 'bg-orange-500 text-white border-orange-500 shadow-md shadow-orange-500/20' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}"
                      >
                        ${n}
                      </button>
                    `).join('')}
                  </div>
                </div>

                <!-- Guests List / Payment Status -->
                <div class="space-y-2 pt-2">
                  <div class="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Individual Shares</div>
                  <div class="grid grid-cols-2 gap-2">
                    ${Array.from({ length: splitWays }).map((_, i) => `
                      <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                        <div>
                          <div class="font-bold text-xs text-slate-800">Guest ${i + 1}</div>
                          <div class="text-[10px] text-slate-400">Equal Share</div>
                        </div>
                        <div class="font-mono font-black text-sm text-slate-900">
                          ${formatCurrency(perPerson, symbol)}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              </div>
            ` : `
              <!-- SPLIT BY ITEM / SEAT MODE -->
              <div class="space-y-4">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Assign Items to Checks</span>
                  <div class="flex items-center gap-2">
                    <button id="add-check-col-btn" type="button" class="h-8 px-3 rounded-xl bg-slate-900 hover:bg-orange-500 text-white text-xs font-bold transition cursor-pointer">
                      + Add Check
                    </button>
                  </div>
                </div>

                <!-- Checks Summary Columns -->
                <div class="grid grid-cols-${Math.min(checkCount, 3)} gap-2">
                  ${checkTotals.map(ct => `
                    <div class="p-3 rounded-2xl bg-slate-50 border-2 border-slate-200 space-y-1">
                      <div class="flex justify-between items-center">
                        <span class="font-extrabold text-xs text-slate-800">Check ${ct.checkIndex + 1}</span>
                        <span class="text-[10px] font-bold text-slate-400">${ct.items.length} item(s)</span>
                      </div>
                      <div class="text-base font-black text-orange-600 font-mono">${formatCurrency(ct.total, symbol)}</div>
                      <button 
                        type="button" 
                        data-pay-check-idx="${ct.checkIndex}" 
                        ${ct.items.length === 0 ? 'disabled' : ''}
                        class="w-full mt-2 h-8 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-bold transition cursor-pointer shadow-sm"
                      >
                        Pay Check ${ct.checkIndex + 1}
                      </button>
                    </div>
                  `).join('')}
                </div>

                <!-- Items Assignment Table -->
                <div class="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
                  ${items.map((it, idx) => `
                    <div class="p-3 bg-white flex items-center justify-between gap-3">
                      <div class="flex-1">
                        <div class="font-bold text-xs text-slate-800">${it.qty}x ${it.name}${it.variantName ? ` (${it.variantName})` : ''}</div>
                        <div class="text-[10px] text-slate-400 font-mono">${formatCurrency(it.itemTotal, symbol)}</div>
                      </div>
                      <div class="flex items-center gap-1.5">
                        <span class="text-[10px] font-bold text-slate-400">Assign:</span>
                        <select 
                          data-item-check-assign="${idx}"
                          class="h-8 px-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50 focus:border-orange-500 focus:outline-none cursor-pointer"
                        >
                          ${Array.from({ length: checkCount }).map((_, cIdx) => `
                            <option value="${cIdx}" ${itemAssignments[idx] === cIdx ? 'selected' : ''}>Check ${cIdx + 1}</option>
                          `).join('')}
                        </select>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            `}
          </div>

          <!-- Footer Actions -->
          <div class="pt-4 border-t border-slate-100 flex gap-2">
            <button id="cancel-split-modal-btn" type="button" class="flex-1 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer">
              Cancel
            </button>
            ${splitMode === 'evenly' ? `
              <button id="confirm-split-evenly-btn" type="button" class="flex-2 h-11 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs transition shadow-lg shadow-orange-500/20 cursor-pointer">
                Process Split Payments (${splitWays} x ${formatCurrency(perPerson, symbol)}) →
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    modalContainer.innerHTML = renderModal();
    attachListeners();
  }

  function attachListeners() {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-split-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('cancel-split-modal-btn')?.addEventListener('click', closeModal);

    document.getElementById('tab-split-evenly')?.addEventListener('click', () => {
      splitMode = 'evenly';
      render();
    });

    document.getElementById('tab-split-items')?.addEventListener('click', () => {
      splitMode = 'by_item';
      render();
    });

    // Split ways buttons
    document.querySelectorAll('[data-split-ways]').forEach(btn => {
      btn.addEventListener('click', () => {
        splitWays = parseInt(btn.getAttribute('data-split-ways'), 10) || 2;
        render();
      });
    });

    // Add Check column
    document.getElementById('add-check-col-btn')?.addEventListener('click', () => {
      if (checkCount < 6) {
        checkCount++;
        render();
      }
    });

    // Item assignment change
    document.querySelectorAll('[data-item-check-assign]').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const itemIdx = parseInt(e.target.getAttribute('data-item-check-assign'), 10);
        itemAssignments[itemIdx] = parseInt(e.target.value, 10);
        render();
      });
    });

    // Pay Check N directly
    document.querySelectorAll('[data-pay-check-idx]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const checkIdx = parseInt(btn.getAttribute('data-pay-check-idx'), 10);
        const assignedItems = items.filter((_, i) => itemAssignments[i] === checkIdx);
        if (assignedItems.length === 0) return;

        closeModal();

        // Backup current cart
        const originalCartItems = [...store.cart.items];

        // Replace cart temporarily with this check's items
        store.cart.items = assignedItems;
        store.saveCart();

        // Launch standard checkout for this check
        toast.info(`Checking out Check ${checkIdx + 1} (${assignedItems.length} items)...`);
        
        // Remove paid items from original cart for remaining checks
        const remainingCartItems = originalCartItems.filter(ci => {
          return !assignedItems.some(ai => (ai.lineId ? ai.lineId === ci.lineId : ai.productId === ci.productId));
        });

        // Event listener once order is completed to restore remaining items into cart
        const onOrderCreated = () => {
          store.cart.items = remainingCartItems;
          store.saveCart();
          bus.off(EVENTS.ORDER_CREATED, onOrderCreated);
          if (remainingCartItems.length > 0) {
            toast.success(`Check ${checkIdx + 1} paid! Remaining ${remainingCartItems.length} items kept in cart.`);
          }
        };
        bus.on(EVENTS.ORDER_CREATED, onOrderCreated);

        // Open payment modal
        const checkoutBtn = document.getElementById('continue-payment-btn');
        if (checkoutBtn) checkoutBtn.click();
      });
    });

    // Confirm Split Evenly sequential payments
    document.getElementById('confirm-split-evenly-btn')?.addEventListener('click', () => {
      const perPerson = Math.round((calculations.grandTotal / splitWays) * 100) / 100;
      closeModal();
      
      // Open sequential split payment prompt
      let guestIndex = 1;
      const processNextGuest = async () => {
        if (guestIndex > splitWays) {
          toast.success('All split payments completed!');
          store.clearCart();
          return;
        }

        const payMethod = prompt(
          `Guest ${guestIndex} of ${splitWays}: Paying ${formatCurrency(perPerson, symbol)}\nEnter payment method (cash, card, qr):`,
          'cash'
        );

        if (!payMethod) {
          toast.warn(`Split payment paused at guest ${guestIndex}.`);
          return;
        }

        // Record order for this guest
        const splitOrder = {
          orderType: store.cart.orderType,
          tableId: store.cart.tableId,
          tableName: store.cart.tableName ? `${store.cart.tableName} (Guest ${guestIndex}/${splitWays})` : `Guest ${guestIndex}/${splitWays}`,
          customerName: `Guest ${guestIndex} of ${splitWays}`,
          items: store.cart.items.map(it => ({ ...it, qty: Math.max(1, Math.round(it.qty / splitWays)) })),
          subtotal: perPerson,
          total: perPerson,
          paymentMethod: payMethod.toLowerCase(),
          payments: [{ method: payMethod.toLowerCase(), amount: perPerson }],
        };

        await store.completeSale(splitOrder);
        toast.success(`Guest ${guestIndex} of ${splitWays} payment recorded!`);
        guestIndex++;

        if (guestIndex <= splitWays) {
          setTimeout(processNextGuest, 300);
        } else {
          toast.success('All split checks completed successfully!');
        }
      };

      processNextGuest();
    });
  }

  render();
}
