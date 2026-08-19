// BoliFlow POS — Kitchen Display System (Migrated)
// Uses BoliDesign System components. Event-driven updates.

import { store } from '../store.js';
import { formatDate } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliCard, BoliCardHeader } from '../../src/ui/card.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliOrderStatusBadge, BoliOrderTypeBadge } from '../../src/modules/pos/order-status-badge.js';
import { BoliCountBadge } from '../../src/ui/badge.js';

export function renderKitchenComponent(container) {
  const orders = store.orders;
  const activeOutletId = store.settings.activeOutletId || 'outlet-1';
  const outlet = store.outlets.find(o => o.id === activeOutletId) || { name: 'Main Cafe' };

  const outletOrders = orders.filter(o => !o.outletId || o.outletId === activeOutletId);
  const newOrders = outletOrders.filter(o => (o.status || 'NEW') === 'NEW');
  const preparingOrders = outletOrders.filter(o => o.status === 'PREPARING');
  const readyOrders = outletOrders.filter(o => o.status === 'READY');
  const completedOrders = outletOrders.filter(o => o.status === 'COMPLETED').slice(0, 8);

  const getElapsedTime = (isoStr) => {
    const diffMs = Date.now() - new Date(isoStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins === 1) return '1 min ago';
    if (diffMins < 60) return `${diffMins} mins ago`;
    return `${Math.floor(diffMins / 60)}h ago`;
  };

  const renderTicketCard = (order, targetStatus, actionText, actionClass, isCompleted = false) => {
    const elapsed = getElapsedTime(order.timestamp);
    const isUrgent = (targetStatus === 'NEW' || targetStatus === 'PREPARING') && (Date.now() - new Date(order.timestamp).getTime() > 600000);

    return BoliCard({
      variant: 'base',
      padding: 'p-5',
      className: `flex flex-col justify-between transition hover:shadow-md animate-fade-in ${isUrgent ? 'border-2 border-red-400 ring-2 ring-red-500/20' : ''}`,
      content: `
        <div>
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-black text-slate-900 text-lg">${order.id}</span>
                ${BoliOrderTypeBadge({ orderType: order.orderType })}
              </div>
              <div class="text-xs text-slate-500 font-semibold mt-0.5">${order.customerName || 'Takeout Customer'}</div>
            </div>
            <div class="text-right">
              <span class="text-xs font-bold ${isUrgent ? 'text-red-500 animate-pulse' : 'text-slate-400'}">${elapsed}</span>
              <div class="text-[10px] text-slate-400 font-medium">${order.items?.length || 0} items</div>
            </div>
          </div>

          <div class="py-3 space-y-2.5 max-h-56 overflow-y-auto">
            ${(order.items || []).map(item => `
              <div class="text-xs">
                <div class="flex items-start justify-between font-extrabold text-slate-900">
                  <span>${item.qty}x ${item.name}</span>
                </div>
                ${item.modifiers && item.modifiers.length > 0 ? `
                  <div class="flex flex-wrap gap-1 mt-1">
                    ${item.modifiers.map(m => `
                      <span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200/60">
                        ⚡ ${m.name}
                      </span>
                    `).join('')}
                  </div>
                ` : ''}
                ${item.prepNotes ? `
                  <div class="text-[11px] font-semibold text-orange-600 italic mt-0.5">
                    📝 "${item.prepNotes}"
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        ${!isCompleted ? `
          <div class="pt-3 border-t border-slate-100 mt-2">
            <button 
              data-kds-order-id="${order.id}" 
              data-kds-next-status="${targetStatus}"
              class="w-full h-11 rounded-2xl ${actionClass} font-extrabold text-xs flex items-center justify-center gap-2 transition active:scale-95 shadow-sm"
            >
              <span>${actionText}</span>
            </button>
          </div>
        ` : `
          <div class="pt-2 border-t border-slate-100 mt-2 text-center text-xs font-bold text-emerald-600">
            ✓ Picked up & Completed
          </div>
        `}
      `
    });
  };

  // KDS Stats using BoliDesign badges
  const pendingCount = newOrders.length + preparingOrders.length;
  const readyCount = readyOrders.length;

  container.innerHTML = `
    <div class="flex-1 flex flex-col p-6 overflow-y-auto bg-slate-100/60">
      <!-- KDS TOPBAR -->
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Kitchen Display System (KDS)</h1>
            <span class="px-3 py-1 rounded-full text-xs font-extrabold bg-orange-500 text-white shadow-sm shadow-orange-500/20">LIVE TICKETS</span>
          </div>
          <p class="text-slate-500 text-sm mt-0.5">Outlet: <span class="font-bold text-slate-800">${outlet.name}</span> • Active order processing</p>
        </div>

        <div class="flex items-center gap-3">
          <div class="bg-white px-4 py-2 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3 text-xs">
            <div>
              <span class="text-slate-400 block text-[10px] font-bold uppercase">Pending</span>
              ${BoliCountBadge({ count: pendingCount, variant: pendingCount > 0 ? 'danger' : 'neutral' })}
            </div>
            <div class="w-px h-6 bg-slate-200"></div>
            <div>
              <span class="text-slate-400 block text-[10px] font-bold uppercase">Ready</span>
              ${BoliCountBadge({ count: readyCount, variant: readyCount > 0 ? 'success' : 'neutral' })}
            </div>
          </div>

          ${BoliButton({ id: 'refresh-kds-btn', label: 'Refresh', variant: 'secondary', icon: '🔄' })}
        </div>
      </div>

      <!-- KDS 4-COLUMN KANBAN -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 flex-1 items-start">
        
        <!-- NEW ORDERS -->
        <div class="flex flex-col gap-4 bg-slate-200/50 p-4 rounded-3xl min-h-[500px]">
          <div class="flex items-center justify-between px-2">
            <h2 class="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
              <span class="w-3 h-3 rounded-full bg-red-500 animate-ping"></span>
              <span>1. New Received</span>
            </h2>
            ${BoliCountBadge({ count: newOrders.length, variant: 'danger' })}
          </div>
          <div class="space-y-4">
            ${newOrders.length > 0 ? newOrders.map(o => renderTicketCard(
              o, 'PREPARING', 'Start Preparing 👨‍🍳', 'bg-orange-500 hover:bg-orange-600 text-white shadow-orange-500/20'
            )).join('') : `
              <div class="py-16 text-center text-slate-400 text-xs font-semibold bg-white/50 rounded-2xl border border-dashed border-slate-300">
                No new tickets
              </div>
            `}
          </div>
        </div>

        <!-- PREPARING -->
        <div class="flex flex-col gap-4 bg-slate-200/50 p-4 rounded-3xl min-h-[500px]">
          <div class="flex items-center justify-between px-2">
            <h2 class="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
              <span class="w-3 h-3 rounded-full bg-amber-500"></span>
              <span>2. Preparing</span>
            </h2>
            ${BoliCountBadge({ count: preparingOrders.length, variant: 'warning' })}
          </div>
          <div class="space-y-4">
            ${preparingOrders.length > 0 ? preparingOrders.map(o => renderTicketCard(
              o, 'READY', 'Mark Ready 🔔', 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20'
            )).join('') : `
              <div class="py-16 text-center text-slate-400 text-xs font-semibold bg-white/50 rounded-2xl border border-dashed border-slate-300">
                No orders in prep
              </div>
            `}
          </div>
        </div>

        <!-- READY -->
        <div class="flex flex-col gap-4 bg-slate-200/50 p-4 rounded-3xl min-h-[500px]">
          <div class="flex items-center justify-between px-2">
            <h2 class="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
              <span class="w-3 h-3 rounded-full bg-emerald-500"></span>
              <span>3. Ready for Pickup</span>
            </h2>
            ${BoliCountBadge({ count: readyOrders.length, variant: 'success' })}
          </div>
          <div class="space-y-4">
            ${readyOrders.length > 0 ? readyOrders.map(o => renderTicketCard(
              o, 'COMPLETED', 'Complete Pickup ✓', 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
            )).join('') : `
              <div class="py-16 text-center text-slate-400 text-xs font-semibold bg-white/50 rounded-2xl border border-dashed border-slate-300">
                No tickets ready
              </div>
            `}
          </div>
        </div>

        <!-- COMPLETED -->
        <div class="flex flex-col gap-4 bg-slate-200/50 p-4 rounded-3xl min-h-[500px]">
          <div class="flex items-center justify-between px-2">
            <h2 class="font-extrabold text-slate-800 text-sm uppercase tracking-wider flex items-center gap-2">
              <span class="w-3 h-3 rounded-full bg-slate-400"></span>
              <span>4. Completed</span>
            </h2>
            ${BoliCountBadge({ count: completedOrders.length, variant: 'neutral' })}
          </div>
          <div class="space-y-4">
            ${completedOrders.length > 0 ? completedOrders.map(o => renderTicketCard(
              o, '', '', '', true
            )).join('') : `
              <div class="py-16 text-center text-slate-400 text-xs font-semibold bg-white/50 rounded-2xl border border-dashed border-slate-300">
                No completed orders yet
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `;

  // KDS status transitions with event bus
  container.querySelectorAll('[data-kds-order-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-kds-order-id');
      const nextStatus = btn.getAttribute('data-kds-next-status');
      if (orderId && nextStatus) {
        store.updateOrderStatus(orderId, nextStatus);
        bus.emit(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: nextStatus });
        renderKitchenComponent(container);
      }
    });
  });

  document.getElementById('refresh-kds-btn')?.addEventListener('click', () => {
    renderKitchenComponent(container);
  });
}
