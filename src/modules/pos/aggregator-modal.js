// BoliFlow POS — Multi-Channel Delivery Aggregator Integration Hub
// Supports UberEats, DoorDash, Deliveroo inbound order dispatch, simulation, and courier hand-off tracking

import { store } from '../../../js/store.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { toast } from '../../../js/toast.js';
import { bus, EVENTS } from '../../core/events.js';
import { playAggregatorOrderChime } from '../../../js/utils/scanner.js';

export function openAggregatorModal() {
  const symbol = store.settings?.currencySymbol || '$';
  let activeTab = 'ALL'; // 'ALL' | 'UBEREATS' | 'DOORDASH' | 'DELIVEROO'
  let activeStatusFilter = 'ACTIVE'; // 'ACTIVE' | 'NEW' | 'PREPPING' | 'READY_FOR_COURIER' | 'PICKED_UP' | 'ALL'

  function renderModal() {
    let orders = store.getAggregatorOrders();

    // Filter by channel
    if (activeTab !== 'ALL') {
      orders = orders.filter(o => o.channel === activeTab);
    }

    // Filter by status
    if (activeStatusFilter === 'ACTIVE') {
      orders = orders.filter(o => o.status !== 'PICKED_UP' && o.status !== 'CANCELLED');
    } else if (activeStatusFilter !== 'ALL') {
      orders = orders.filter(o => o.status === activeStatusFilter);
    }

    const allOrders = store.getAggregatorOrders();
    const newCount = allOrders.filter(o => o.status === 'NEW').length;
    const preppingCount = allOrders.filter(o => o.status === 'PREPPING' || o.status === 'ACCEPTED').length;
    const readyCount = allOrders.filter(o => o.status === 'READY_FOR_COURIER').length;
    const pickedUpCount = allOrders.filter(o => o.status === 'PICKED_UP').length;
    const totalGmv = allOrders.reduce((acc, o) => acc + (parseFloat(o.total) || 0), 0);

    const channelCounts = {
      ALL: allOrders.filter(o => o.status !== 'PICKED_UP').length,
      UBEREATS: allOrders.filter(o => o.channel === 'UBEREATS' && o.status !== 'PICKED_UP').length,
      DOORDASH: allOrders.filter(o => o.channel === 'DOORDASH' && o.status !== 'PICKED_UP').length,
      DELIVEROO: allOrders.filter(o => o.channel === 'DELIVEROO' && o.status !== 'PICKED_UP').length,
    };

    const content = `
      <div class="space-y-4">
        <!-- Top Stats Banner & Simulator Trigger -->
        <div class="flex flex-col md:flex-row md:items-center justify-between p-3.5 bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl shadow-sm gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center text-2xl">
              🛵
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h4 class="font-black text-sm">Delivery Aggregator Hub</h4>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  ● Webhook Live
                </span>
              </div>
              <p class="text-[11px] text-slate-400">
                ${newCount} pending · ${preppingCount} prepping · ${readyCount} ready for courier · Today: ${formatCurrency(totalGmv, symbol)}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              id="simulate-inbound-order-btn"
              type="button"
              class="px-3.5 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/20 transition cursor-pointer flex items-center gap-1.5 active:scale-95"
            >
              <span>⚡ Simulate Inbound Order</span>
            </button>
          </div>
        </div>

        <!-- Channel Navigation & Status Filters -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-200">
          <!-- Platform Tabs -->
          <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              data-agg-channel="ALL"
              class="px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }"
            >
              <span>🌐 All Platforms</span>
              <span class="px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'ALL' ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'}">${channelCounts.ALL}</span>
            </button>

            <button
              type="button"
              data-agg-channel="UBEREATS"
              class="px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'UBEREATS'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }"
            >
              <span>🟢 UberEats</span>
              <span class="px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'UBEREATS' ? 'bg-emerald-900 text-white' : 'bg-emerald-200 text-emerald-900'}">${channelCounts.UBEREATS}</span>
            </button>

            <button
              type="button"
              data-agg-channel="DOORDASH"
              class="px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'DOORDASH'
                  ? 'bg-red-700 text-white shadow-xs'
                  : 'bg-red-50 text-red-800 hover:bg-red-100'
              }"
            >
              <span>🔴 DoorDash</span>
              <span class="px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'DOORDASH' ? 'bg-red-900 text-white' : 'bg-red-200 text-red-900'}">${channelCounts.DOORDASH}</span>
            </button>

            <button
              type="button"
              data-agg-channel="DELIVEROO"
              class="px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'DELIVEROO'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
              }"
            >
              <span>🦘 Deliveroo</span>
              <span class="px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'DELIVEROO' ? 'bg-teal-900 text-white' : 'bg-teal-200 text-teal-900'}">${channelCounts.DELIVEROO}</span>
            </button>
          </div>

          <!-- Status Filters -->
          <div class="flex items-center gap-1 shrink-0">
            <select
              id="agg-status-filter"
              class="px-2.5 py-1 text-xs font-extrabold bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="ACTIVE" ${activeStatusFilter === 'ACTIVE' ? 'selected' : ''}>Active Orders (${newCount + preppingCount + readyCount})</option>
              <option value="NEW" ${activeStatusFilter === 'NEW' ? 'selected' : ''}>Pending Accept (${newCount})</option>
              <option value="PREPPING" ${activeStatusFilter === 'PREPPING' ? 'selected' : ''}>Kitchen Prepping (${preppingCount})</option>
              <option value="READY_FOR_COURIER" ${activeStatusFilter === 'READY_FOR_COURIER' ? 'selected' : ''}>Ready for Courier (${readyCount})</option>
              <option value="PICKED_UP" ${activeStatusFilter === 'PICKED_UP' ? 'selected' : ''}>Completed / Picked Up (${pickedUpCount})</option>
              <option value="ALL" ${activeStatusFilter === 'ALL' ? 'selected' : ''}>All Orders (${allOrders.length})</option>
            </select>
          </div>
        </div>

        <!-- Orders Board -->
        ${orders.length === 0 ? `
          <div class="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50/50">
            <div class="text-4xl mb-2">🛵</div>
            <h4 class="font-bold text-slate-800 text-sm">No Orders in this view</h4>
            <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              No delivery aggregator orders match your current filters. Tap "⚡ Simulate Inbound Order" above to generate a live incoming order test!
            </p>
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[460px] overflow-y-auto p-1">
            ${orders.map(order => {
              const isNew = order.status === 'NEW';
              const isPrepping = order.status === 'PREPPING' || order.status === 'ACCEPTED';
              const isReady = order.status === 'READY_FOR_COURIER';
              const isPickedUp = order.status === 'PICKED_UP';

              let channelBadge = '';
              if (order.channel === 'UBEREATS') {
                channelBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">🟢 UberEats</span>';
              } else if (order.channel === 'DOORDASH') {
                channelBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-100 text-red-800 border border-red-300">🔴 DoorDash</span>';
              } else {
                channelBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-100 text-teal-800 border border-teal-300">🦘 Deliveroo</span>';
              }

              let statusBadge = '';
              let borderClass = 'border-slate-200 bg-white';
              if (isNew) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-100 text-orange-800 border border-orange-300 animate-pulse">🔔 ACTION REQUIRED</span>';
                borderClass = 'border-2 border-orange-400 bg-orange-50/30 ring-2 ring-orange-200/50';
              } else if (isPrepping) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">🍳 Kitchen Prepping</span>';
                borderClass = 'border-amber-300 bg-amber-50/20';
              } else if (isReady) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">📦 Ready for Courier</span>';
                borderClass = 'border-2 border-emerald-400 bg-emerald-50/30';
              } else if (isPickedUp) {
                statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-700">✓ Completed</span>';
                borderClass = 'border-slate-200 bg-slate-50/60 opacity-80';
              }

              return `
                <div class="border ${borderClass} rounded-2xl p-4 shadow-xs flex flex-col justify-between transition hover:shadow-md text-left">
                  <div>
                    <!-- Order Header -->
                    <div class="flex items-center justify-between mb-2">
                      <div class="flex items-center gap-2">
                        ${channelBadge}
                        <span class="font-black text-sm text-slate-900">${order.channelOrderId}</span>
                      </div>
                      ${statusBadge}
                    </div>

                    <!-- Customer & Courier ETA -->
                    <div class="flex items-center justify-between text-xs text-slate-600 mb-2.5 pb-2 border-b border-slate-100">
                      <div>
                        <span class="font-extrabold text-slate-900">${order.customerName}</span>
                        ${order.customerPhone ? `<span class="text-slate-400 ml-1">· ${order.customerPhone}</span>` : ''}
                      </div>
                      <div class="flex items-center gap-1 font-bold ${isReady ? 'text-emerald-700' : 'text-slate-600'}">
                        <span>🚗 ETA:</span>
                        <span>${order.courierEta || 15} mins</span>
                      </div>
                    </div>

                    <!-- Items List -->
                    <div class="space-y-1 mb-3">
                      ${(order.items || []).map(item => `
                        <div class="flex justify-between items-start text-xs">
                          <span class="text-slate-800">
                            <strong class="text-slate-950 font-black">${item.qty}x</strong> ${item.name}
                            ${item.notes ? `<span class="italic text-orange-700 font-semibold text-[11px] block pl-4">↳ "${item.notes}"</span>` : ''}
                          </span>
                          <span class="text-slate-500 font-bold shrink-0">${formatCurrency((item.price || 0) * (item.qty || 1), symbol)}</span>
                        </div>
                      `).join('')}
                    </div>
                  </div>

                  <!-- Order Footer with Actions -->
                  <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span class="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Amount</span>
                      <span class="font-black text-sm text-slate-900">${formatCurrency(order.total || 0, symbol)}</span>
                      <span class="text-[9px] text-emerald-700 font-bold ml-1">Paid Online</span>
                    </div>

                    <div class="flex items-center gap-1.5">
                      ${isNew ? `
                        <button
                          type="button"
                          data-accept-agg-order-id="${order.id}"
                          class="px-3.5 py-1.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer shadow-xs flex items-center gap-1"
                        >
                          <span>✅ Accept &amp; KDS</span>
                        </button>
                        <button
                          type="button"
                          data-reject-agg-order-id="${order.id}"
                          class="px-2 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-red-500 hover:bg-red-50 transition cursor-pointer"
                          title="Reject order"
                        >
                          ✕
                        </button>
                      ` : isPrepping ? `
                        <button
                          type="button"
                          data-ready-agg-order-id="${order.id}"
                          class="px-3.5 py-1.5 rounded-xl text-xs font-black bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer shadow-xs flex items-center gap-1"
                        >
                          <span>📦 Mark Ready</span>
                        </button>
                      ` : isReady ? `
                        <button
                          type="button"
                          data-pickup-agg-order-id="${order.id}"
                          class="px-3.5 py-1.5 rounded-xl text-xs font-black bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer shadow-xs flex items-center gap-1"
                        >
                          <span>🛵 Courier Hand-off</span>
                        </button>
                      ` : `
                        <span class="text-[11px] font-bold text-slate-400">
                          Handed off at ${order.pickedUpAt ? new Date(order.pickedUpAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Done'}
                        </span>
                      `}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    openBoliModal({
      id: 'aggregator-hub-modal',
      title: '🛵 Delivery Aggregators & Courier Dispatch Hub',
      content,
      size: 'xl',
    });

    attachListeners();
  }

  function attachListeners() {
    // Channel tabs
    document.querySelectorAll('[data-agg-channel]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-agg-channel');
        renderModal();
      });
    });

    // Status filter
    document.getElementById('agg-status-filter')?.addEventListener('change', (e) => {
      activeStatusFilter = e.target.value;
      renderModal();
    });

    // Simulate inbound aggregator order
    document.getElementById('simulate-inbound-order-btn')?.addEventListener('click', () => {
      const channels = ['UBEREATS', 'DOORDASH', 'DELIVEROO'];
      const chosenChannel = channels[Math.floor(Math.random() * channels.length)];
      const guestNames = ['Sarah Jenkins', 'Marcus Sterling', 'Emily Zhao', 'Carlos Mendoza', 'David Kim'];
      const chosenGuest = guestNames[Math.floor(Math.random() * guestNames.length)];
      
      const sampleCombos = [
        [
          { name: 'Double Bacon Cheeseburger', qty: 1, price: 16.99, notes: 'No Onions, Extra Sauce' },
          { name: 'Truffle Parmesan Fries', qty: 1, price: 5.50 },
          { name: 'Vanilla Shake', qty: 1, price: 4.50 }
        ],
        [
          { name: 'Spicy Chicken Ramen Bowl', qty: 2, price: 14.50, notes: 'Extra spicy level 3' },
          { name: 'Crispy Gyoza (6pc)', qty: 1, price: 7.00 },
          { name: 'Green Tea Can', qty: 2, price: 2.50 }
        ],
        [
          { name: 'Margherita Pizza 12"', qty: 1, price: 18.00, notes: 'Well done crust' },
          { name: 'Garlic Knots w/ Marinara', qty: 1, price: 6.50 },
          { name: 'Italian Soda', qty: 1, price: 3.50 }
        ]
      ];
      const items = sampleCombos[Math.floor(Math.random() * sampleCombos.length)];
      const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
      const deliveryFee = 3.99;
      const tax = Math.round(subtotal * 0.08 * 100) / 100;
      const total = Math.round((subtotal + deliveryFee + tax) * 100) / 100;
      const courierEta = 15 + Math.floor(Math.random() * 20);

      const createdOrder = store.addAggregatorOrder({
        channel: chosenChannel,
        customerName: chosenGuest,
        customerPhone: '+1-555-01' + Math.floor(10 + Math.random() * 89),
        courierEta,
        items,
        subtotal,
        deliveryFee,
        tax,
        total,
        status: 'NEW'
      });

      // Play audio notification chime
      playAggregatorOrderChime();

      toast.success(`🛵 Inbound ${chosenChannel} Order ${createdOrder.channelOrderId} (${chosenGuest}) received!`);
      renderModal();
    });

    // Accept & Send to KDS
    document.querySelectorAll('[data-accept-agg-order-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const orderId = btn.getAttribute('data-accept-agg-order-id');
        const order = store.updateAggregatorOrderStatus(orderId, 'PREPPING');
        toast.success(`Accepted ${order?.channelOrderId || 'Order'} — Sent to Kitchen Display System!`);
        renderModal();
      });
    });

    // Reject order
    document.querySelectorAll('[data-reject-agg-order-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const orderId = btn.getAttribute('data-reject-agg-order-id');
        if (confirm('Decline and cancel this delivery order?')) {
          store.updateAggregatorOrderStatus(orderId, 'CANCELLED');
          toast.info('Order declined');
          renderModal();
        }
      });
    });

    // Mark Ready for courier
    document.querySelectorAll('[data-ready-agg-order-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const orderId = btn.getAttribute('data-ready-agg-order-id');
        const order = store.updateAggregatorOrderStatus(orderId, 'READY_FOR_COURIER');
        toast.success(`Order ${order?.channelOrderId} ready for courier pickup!`);
        renderModal();
      });
    });

    // Courier Hand-off
    document.querySelectorAll('[data-pickup-agg-order-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const orderId = btn.getAttribute('data-pickup-agg-order-id');
        const order = store.updateAggregatorOrderStatus(orderId, 'PICKED_UP');
        toast.success(`Order ${order?.channelOrderId} handed off to courier!`);
        renderModal();
      });
    });
  }

  renderModal();
}
