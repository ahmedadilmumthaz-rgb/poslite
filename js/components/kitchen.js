// BoliFlow POS — Kitchen Display System (Migrated & Enhanced)
// Uses BoliDesign System components. Event-driven updates with station routing, course management & expediter mode.

import { store } from '../store.js';
import { formatDate } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliCard } from '../../src/ui/card.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliOrderStatusBadge, BoliOrderTypeBadge } from '../../src/modules/pos/order-status-badge.js';
import { BoliCountBadge } from '../../src/ui/badge.js';
import { soundEffects, playRushAlertChime, playServerPagingChime } from '../utils/scanner.js';
import { toast } from '../toast.js';
import { openStationChitModal } from '../utils/printer.js';

let activeStation = 'ALL';
let orderCreatedListenerAttached = false;

export const STATIONS = [
  { id: 'ALL', label: '🌟 Standard KDS', icon: '🌟' },
  { id: 'EXPO', label: '🎯 Expediter (Expo Station)', icon: '🎯' },
  { id: 'BARISTA', label: '☕ Barista & Drinks', icon: '☕' },
  { id: 'KITCHEN', label: '🍳 Hot Kitchen', icon: '🍳' },
  { id: 'BAKERY', label: '🥐 Bakery & Pastry', icon: '🥐' },
  { id: 'GRILL', label: '🔥 Grill Station', icon: '🔥' },
  { id: 'PIZZA', label: '🍕 Pizza Oven', icon: '🍕' },
];

export const COURSE_NAMES = {
  STARTER: { label: 'Starters & Salads', icon: '🥗' },
  MAINS: { label: 'Mains & Entrees', icon: '🍽️' },
  DESSERT: { label: 'Desserts & Sweets', icon: '🍰' },
  DRINKS: { label: 'Drinks & Beverages', icon: '☕' },
};

export function getItemStation(item) {
  const product = (store.products || []).find(p => p.id === item.productId || p.name === item.name);
  if (product && product.prepStation) {
    return product.prepStation.toUpperCase();
  }
  const category = product ? (store.categories || []).find(c => c.id === product.categoryId) : null;
  const catText = `${category?.name || ''} ${category?.id || ''} ${product?.name || item.name || ''}`.toLowerCase();

  if (/coffee|drink|beverage|juice|tea|smoothie|shake|icecream|gelato|latte|espresso|cappuccino|americano|mocha|frappe/i.test(catText)) {
    return 'BARISTA';
  }
  if (/croissant|pastry|bakery|dessert|cake|bread|muffin|donut|cookie|danish/i.test(catText)) {
    return 'BAKERY';
  }
  if (/pizza|calzone|focaccia/i.test(catText)) {
    return 'PIZZA';
  }
  if (/grill|burger|steak|patty|bbq|waffle/i.test(catText)) {
    return 'GRILL';
  }
  return 'KITCHEN';
}

export function getItemCourse(item) {
  if (item && item.course) {
    return item.course.toUpperCase();
  }
  const product = (store.products || []).find(p => p.id === item.productId || p.name === item.name);
  if (product && product.defaultCourse) {
    return product.defaultCourse.toUpperCase();
  }
  const category = product ? (store.categories || []).find(c => c.id === product.categoryId) : null;
  const catText = `${category?.name || ''} ${category?.id || ''} ${product?.name || item.name || ''}`.toLowerCase();

  if (/starter|appetizer|soup|salad|bread|fry|fries|snack/i.test(catText)) {
    return 'STARTER';
  }
  if (/dessert|cake|cookie|pastry|icecream|waffle|sweet/i.test(catText)) {
    return 'DESSERT';
  }
  if (/coffee|drink|beverage|juice|tea|smoothie|shake|latte|espresso/i.test(catText)) {
    return 'DRINKS';
  }
  return 'MAINS';
}

export function renderKitchenComponent(container) {
  // Attach reactive chime listener once
  if (!orderCreatedListenerAttached) {
    orderCreatedListenerAttached = true;
    bus.on(EVENTS.ORDER_CREATED, (eventData) => {
      try {
        if (eventData?.order?.isRush) {
          playRushAlertChime();
        } else {
          soundEffects.kitchenBell();
        }
      } catch (e) {}
      const kdsContainer = document.getElementById('main-content');
      if (kdsContainer && kdsContainer.querySelector('.kds-board-root')) {
        renderKitchenComponent(kdsContainer);
      }
    });

    bus.on(EVENTS.COURSE_FIRED, () => {
      try {
        playServerPagingChime();
      } catch (e) {}
      const kdsContainer = document.getElementById('main-content');
      if (kdsContainer && kdsContainer.querySelector('.kds-board-root')) {
        renderKitchenComponent(kdsContainer);
      }
    });
  }

  const orders = store.orders || [];
  const activeOutletId = store.settings.activeOutletId || 'outlet-1';
  const outlet = (store.outlets || []).find(o => o.id === activeOutletId) || { name: 'Main Cafe' };

  const outletOrders = orders.filter(o => !o.outletId || o.outletId === activeOutletId);

  // Filter orders by active station
  const stationFilteredOrders = outletOrders.filter(order => {
    if (activeStation === 'ALL' || activeStation === 'EXPO') return true;
    const items = order.items || [];
    return items.some(item => getItemStation(item) === activeStation);
  });

  const sortByRushThenTime = (arr) => [...arr].sort((a, b) => {
    const rushDiff = (b.isRush ? 1 : 0) - (a.isRush ? 1 : 0);
    if (rushDiff !== 0) return rushDiff;
    return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
  });

  const newOrders = sortByRushThenTime(stationFilteredOrders.filter(o => (o.status || 'NEW') === 'NEW'));
  const preparingOrders = sortByRushThenTime(stationFilteredOrders.filter(o => o.status === 'PREPARING'));
  const readyOrders = sortByRushThenTime(stationFilteredOrders.filter(o => o.status === 'READY'));
  const completedOrders = stationFilteredOrders.filter(o => o.status === 'COMPLETED').slice(0, 8);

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
    const diffMs = Date.now() - new Date(order.timestamp).getTime();
    const diffMins = Math.floor(diffMs / 60000);

    // Color-coded ticket age escalation: <5m Green, 5-10m Amber, >10m Red Pulsing
    let ageBadgeClass = 'text-slate-500 bg-slate-100 border-slate-200';
    let cardAgeBorder = '';
    let ageIcon = '🟢';
    if (targetStatus === 'NEW' || targetStatus === 'PREPARING') {
      if (diffMins >= 10) {
        ageIcon = '🔴';
        ageBadgeClass = 'text-red-700 bg-red-100 border-red-300 font-black animate-pulse';
        cardAgeBorder = 'border-2 border-red-500 ring-4 ring-red-500/20 bg-red-50/10';
      } else if (diffMins >= 5) {
        ageIcon = '🟡';
        ageBadgeClass = 'text-amber-800 bg-amber-100 border-amber-300 font-extrabold';
        cardAgeBorder = 'border-2 border-amber-300 ring-2 ring-amber-400/20';
      } else {
        ageIcon = '🟢';
        ageBadgeClass = 'text-emerald-700 bg-emerald-50 border-emerald-200 font-bold';
      }
    }

    if (order.isRush && targetStatus !== 'COMPLETED') {
      cardAgeBorder = 'border-2 border-red-500 ring-4 ring-red-500/30 shadow-xl shadow-red-500/20 bg-red-50/15';
    }

    // Line-item bumping state
    const bumpedItems = order.bumpedItems || {};
    const totalItemsCount = (order.items || []).length;
    const preppedItemsCount = (order.items || []).filter((_, i) => bumpedItems[i]).length;
    const isAllPrepped = totalItemsCount > 0 && preppedItemsCount === totalItemsCount;

    // Group items by dining course
    const itemsByCourse = {};
    (order.items || []).forEach((item, itemIdx) => {
      const course = getItemCourse(item);
      if (!itemsByCourse[course]) itemsByCourse[course] = [];
      itemsByCourse[course].push({ ...item, originalIdx: itemIdx });
    });

    const isDineIn = order.orderType === 'DINE_IN' || !!order.tableName;
    const firedCourses = order.firedCourses || { STARTER: true, DRINKS: true, MAINS: true, DESSERT: true };

    return BoliCard({
      variant: 'base',
      padding: 'p-5',
      className: `flex flex-col justify-between transition hover:shadow-md animate-fade-in ${cardAgeBorder || (isAllPrepped ? 'border-2 border-emerald-400 ring-2 ring-emerald-500/20' : '')}`,
      content: `
        <div>
          ${order.isRush ? `
            <div class="mb-3 -mx-5 -mt-5 bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 text-white text-[11px] font-black uppercase tracking-wider px-4 py-2 flex items-center justify-between shadow-sm rounded-t-2xl">
              <span class="flex items-center gap-1.5 animate-pulse">
                <span>🔥</span>
                <span>VIP RUSH / PRIORITY TICKET</span>
              </span>
              <span class="bg-white/20 px-2 py-0.5 rounded text-[10px] font-black tracking-normal">
                ${order.priorityNotes || 'HIGH PRIORITY'}
              </span>
            </div>
          ` : ''}
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-black text-slate-900 text-lg">${order.id}</span>
                ${BoliOrderTypeBadge({ orderType: order.orderType })}
                ${order.channel ? `
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${
                    order.channel === 'UBEREATS' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                    order.channel === 'DOORDASH' ? 'bg-red-100 text-red-800 border border-red-300' :
                    'bg-teal-100 text-teal-800 border border-teal-300'
                  }">
                    ${order.channel === 'UBEREATS' ? '🟢 UberEats' : order.channel === 'DOORDASH' ? '🔴 DoorDash' : '🦘 Deliveroo'} ${order.channelOrderId || ''}
                  </span>
                ` : ''}
              </div>
              <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                <span class="text-xs text-slate-500 font-semibold">${order.customerName || 'Takeout Customer'}</span>
                ${order.tableName ? `
                  <span class="text-[10px] font-black px-2 py-0.5 rounded-md bg-orange-100 text-orange-800 border border-orange-200">
                    🍽️ ${order.tableName}
                  </span>
                ` : ''}
                ${order.courierEta ? `
                  <span class="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                    🚗 ETA ${order.courierEta}m
                  </span>
                ` : ''}
              </div>
            </div>
            <div class="text-right">
              <span class="text-[11px] px-2 py-0.5 rounded-full border ${ageBadgeClass} inline-flex items-center gap-1">
                <span>${ageIcon}</span>
                <span>${elapsed}</span>
              </span>
              <div class="mt-1 flex items-center justify-end gap-1.5 flex-wrap">
                <button
                  type="button"
                  data-page-server-order-id="${order.id}"
                  data-page-server-table="${order.tableName || order.tableId || 'Floor'}"
                  class="text-[10px] font-black text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 inline-flex items-center gap-1 transition cursor-pointer"
                  title="Page Floor Server / Runner"
                >
                  <span>📢 Page</span>
                </button>
                <button
                  type="button"
                  data-print-station-chit="${order.id}"
                  data-station="${activeStation}"
                  class="text-[10px] font-extrabold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md border border-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                  title="Print Station Kitchen Chit"
                >
                  <span>🖨️ Chit</span>
                </button>
                <span class="text-[10px] font-black px-1.5 py-0.5 rounded-md border ${isAllPrepped ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold' : 'bg-slate-100 text-slate-600 border-slate-200'}">
                  ${preppedItemsCount}/${totalItemsCount} Prepped
                </span>
              </div>
            </div>
          </div>

          <div class="py-3 space-y-3 max-h-64 overflow-y-auto">
            ${Object.keys(itemsByCourse).map(courseKey => {
              const courseInfo = COURSE_NAMES[courseKey] || { label: courseKey, icon: '🍽️' };
              const courseItems = itemsByCourse[courseKey];
              const isCourseFired = firedCourses[courseKey] !== false;
              const firedIso = order.courseFiredAt?.[courseKey] || order.timestamp;
              const courseMins = Math.max(0, Math.floor((Date.now() - new Date(firedIso).getTime()) / 60000));

              return `
                <div class="space-y-1.5 border-b border-slate-50 pb-2 last:border-b-0 last:pb-0">
                  <div class="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60">
                    <span class="flex items-center gap-1.5">
                      <span>${courseInfo.icon}</span>
                      <span>${courseInfo.label}</span>
                    </span>
                    ${!isCourseFired ? `
                      <div class="flex items-center gap-1">
                        <span class="text-[9px] font-black text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">⏸️ ON HOLD</span>
                        <button
                          type="button"
                          data-fire-course="${courseKey}"
                          data-order-id="${order.id}"
                          class="px-2 py-0.5 rounded bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-[9px] flex items-center gap-1 cursor-pointer shadow-xs transition"
                          title="Fire this course to the line cooks"
                        >
                          🔥 Fire Now
                        </button>
                      </div>
                    ` : `
                      <div class="flex items-center gap-1">
                        <span class="text-[9px] font-black px-1.5 py-0.5 rounded ${
                          courseMins >= 15 ? 'bg-red-100 text-red-800 animate-pulse border border-red-300' :
                          courseMins >= 10 ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                          'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }">
                          ✓ Fired (${courseMins}m ago)
                        </span>
                        <button
                          type="button"
                          data-hold-course="${courseKey}"
                          data-order-id="${order.id}"
                          class="text-[9px] font-bold text-slate-400 hover:text-slate-700 px-1 py-0.5 rounded hover:bg-slate-200 transition cursor-pointer"
                          title="Put course back on hold"
                        >
                          ⏸️
                        </button>
                      </div>
                    `}
                  </div>

                  ${courseItems.map(item => {
                    const idx = item.originalIdx;
                    const isDone = !!bumpedItems[idx];
                    const station = getItemStation(item);
                    const isMatchStation = activeStation === 'ALL' || activeStation === 'EXPO' || station === activeStation;

                    const stationTag = station === 'BARISTA'
                      ? '<span class="text-[9px] font-black text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">☕ Barista</span>'
                      : station === 'BAKERY'
                        ? '<span class="text-[9px] font-black text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-100">🥐 Bakery</span>'
                        : '<span class="text-[9px] font-black text-red-700 bg-red-50 px-1.5 py-0.5 rounded border border-red-100">🍳 Kitchen</span>';

                    return `
                      <div 
                        data-bump-item-idx="${idx}"
                        data-bump-order-id="${order.id}"
                        class="p-2 rounded-xl border transition cursor-pointer select-none ${isDone ? 'bg-emerald-50/70 border-emerald-200' : 'bg-white hover:bg-slate-50 border-slate-100'} ${isMatchStation ? '' : 'opacity-40 grayscale'} ${!isCourseFired ? 'opacity-60' : ''}"
                        title="Click to toggle item preparation"
                      >
                        <div class="flex items-start justify-between font-extrabold text-xs">
                          <span class="flex-1 pr-2 flex items-center gap-1.5 ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}">
                            <span class="text-xs">${isDone ? '✅' : '⚪'}</span>
                            <span>${item.qty || item.quantity}x ${item.name}</span>
                            ${item.variantName ? `<span class="text-[11px] font-semibold text-blue-700">(${item.variantName})</span>` : ''}
                          </span>
                          ${stationTag}
                        </div>
                        ${item.modifiers && item.modifiers.length > 0 ? `
                          <div class="flex flex-wrap gap-1 mt-1 pl-4">
                            ${item.modifiers.map(m => `
                              <span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200/60">
                                ⚡ ${m.name}
                              </span>
                            `).join('')}
                          </div>
                        ` : ''}
                        ${item.prepNotes || item.notes ? `
                          <div class="text-[11px] font-semibold text-orange-600 italic mt-0.5 pl-4">
                            📝 "${item.prepNotes || item.notes}"
                          </div>
                        ` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        ${!isCompleted ? `
          <div class="pt-3 border-t border-slate-100 mt-2">
            <button 
              data-kds-order-id="${order.id}" 
              data-kds-next-status="${targetStatus}"
              class="w-full h-11 rounded-2xl ${isAllPrepped ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400' : actionClass} font-extrabold text-xs flex items-center justify-center gap-2 transition active:scale-95 shadow-sm cursor-pointer"
            >
              <span>${isAllPrepped && targetStatus === 'READY' ? '✓ All Items Prepped — Bump Ready' : actionText}</span>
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

  // Render Expediter Mode ("Expo Station") View
  const renderExpoBoardHtml = () => {
    const activeExpoOrders = [...newOrders, ...preparingOrders, ...readyOrders];

    return `
      <div class="space-y-4">
        <!-- Expo Status Banner -->
        <div class="p-4 bg-slate-900 text-white rounded-3xl flex items-center justify-between shadow-lg">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-orange-500 flex items-center justify-center text-xl font-black">
              🎯
            </div>
            <div>
              <h2 class="font-black text-base tracking-tight">Expediter Tray Dispatch Command</h2>
              <p class="text-xs text-slate-400">Consolidate hot kitchen, bakery, and barista items before dining room runner pickup</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-black bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
              ${activeExpoOrders.length} Active Trays
            </span>
          </div>
        </div>

        ${activeExpoOrders.length === 0 ? `
          <div class="py-24 text-center text-slate-400 bg-white rounded-3xl border border-dashed border-slate-300">
            <div class="text-4xl mb-2">✨</div>
            <div class="font-extrabold text-slate-800 text-sm">All Expediter Trays Dispatched</div>
            <div class="text-xs text-slate-400 mt-1">No active food orders currently awaiting runner delivery</div>
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            ${activeExpoOrders.map(order => {
              const elapsed = getElapsedTime(order.timestamp);
              const items = order.items || [];
              const isOrderReady = order.status === 'READY';
              const isUrgent = Date.now() - new Date(order.timestamp).getTime() > 600000;

              // Group items by station for the runner tray checklist
              const stationItems = { BARISTA: [], KITCHEN: [], BAKERY: [] };
              items.forEach(it => {
                const st = getItemStation(it);
                stationItems[st].push(it);
              });

              return `
                <div class="bg-white rounded-3xl border-2 ${isOrderReady ? 'border-emerald-400 ring-2 ring-emerald-400/20 shadow-md' : isUrgent ? 'border-red-400' : 'border-slate-200'} p-5 flex flex-col justify-between">
                  <div>
                    <div class="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <div class="flex items-center gap-2">
                          <span class="font-black text-slate-900 text-lg">${order.id}</span>
                          ${order.tableName ? `
                            <span class="text-xs font-black px-2.5 py-0.5 rounded-md bg-orange-100 text-orange-800 border border-orange-200">
                              🍽️ ${order.tableName}
                            </span>
                          ` : `
                            <span class="text-xs font-bold text-slate-500">${order.orderType || 'TAKEOUT'}</span>
                          `}
                        </div>
                        <div class="text-xs text-slate-500 font-semibold mt-0.5">${order.customerName || 'Walk-in Guest'}</div>
                      </div>
                      <div class="text-right">
                        <span class="text-xs font-bold ${isUrgent ? 'text-red-500 animate-pulse' : 'text-slate-400'}">${elapsed}</span>
                        ${BoliOrderStatusBadge({ status: order.status || 'NEW' })}
                      </div>
                    </div>

                    <!-- Station Checklist -->
                    <div class="py-3 space-y-2.5">
                      ${stationItems.BARISTA.length > 0 ? `
                        <div class="bg-blue-50/60 p-2 rounded-xl border border-blue-100 text-xs">
                          <div class="font-bold text-blue-900 flex items-center justify-between mb-1">
                            <span>☕ Barista &amp; Drinks</span>
                            <span class="text-[10px] font-black">${stationItems.BARISTA.length} item(s)</span>
                          </div>
                          <div class="text-[11px] text-blue-800">
                            ${stationItems.BARISTA.map(i => `${i.qty || i.quantity}x ${i.name}`).join(', ')}
                          </div>
                        </div>
                      ` : ''}

                      ${stationItems.KITCHEN.length > 0 ? `
                        <div class="bg-red-50/60 p-2 rounded-xl border border-red-100 text-xs">
                          <div class="font-bold text-red-900 flex items-center justify-between mb-1">
                            <span>🍳 Hot Kitchen</span>
                            <span class="text-[10px] font-black">${stationItems.KITCHEN.length} item(s)</span>
                          </div>
                          <div class="text-[11px] text-red-800">
                            ${stationItems.KITCHEN.map(i => `${i.qty || i.quantity}x ${i.name}`).join(', ')}
                          </div>
                        </div>
                      ` : ''}

                      ${stationItems.BAKERY.length > 0 ? `
                        <div class="bg-amber-50/60 p-2 rounded-xl border border-amber-100 text-xs">
                          <div class="font-bold text-amber-900 flex items-center justify-between mb-1">
                            <span>🥐 Bakery &amp; Pastry</span>
                            <span class="text-[10px] font-black">${stationItems.BAKERY.length} item(s)</span>
                          </div>
                          <div class="text-[11px] text-amber-800">
                            ${stationItems.BAKERY.map(i => `${i.qty || i.quantity}x ${i.name}`).join(', ')}
                          </div>
                        </div>
                      ` : ''}
                    </div>
                  </div>

                  <div class="pt-3 border-t border-slate-100 mt-2 space-y-2">
                    ${isOrderReady ? `
                      <div class="flex items-center gap-2">
                        <button
                          type="button"
                          data-page-server-order-id="${order.id}"
                          data-page-server-table="${order.tableName || 'Expediter Pass'}"
                          class="py-3 px-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-xs flex items-center justify-center gap-1.5 border border-amber-300 transition cursor-pointer active:scale-95 shrink-0"
                          title="Ring two-tone bell to alert servers"
                        >
                          <span>📢 Page Runner</span>
                        </button>
                        <button
                          data-expo-complete-id="${order.id}"
                          data-table-name="${order.tableName || ''}"
                          class="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer transition active:scale-95"
                        >
                          <span>🏃</span>
                          <span>Dispatch Tray ${order.tableName ? `(${order.tableName})` : ''}</span>
                        </button>
                      </div>
                    ` : `
                      <button
                        data-kds-order-id="${order.id}"
                        data-kds-next-status="READY"
                        class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <span>🔔</span>
                        <span>Expediter Mark Ready</span>
                      </button>
                    `}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  };

  // KDS Stats using BoliDesign badges
  const pendingCount = newOrders.length + preparingOrders.length;
  const readyCount = readyOrders.length;

  container.innerHTML = `
    <div class="kds-board-root flex-1 flex flex-col p-6 overflow-y-auto bg-slate-100/60">
      <!-- KDS TOPBAR -->
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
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

          <button id="test-bell-btn" class="h-10 px-3.5 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm" title="Test Kitchen Chime">
            <span>🔔</span>
            <span class="hidden sm:inline">Chime</span>
          </button>

          ${BoliButton({ id: 'refresh-kds-btn', label: 'Refresh', variant: 'secondary', icon: '🔄' })}
        </div>
      </div>

      <!-- STATION ROUTING FILTER BAR -->
      <div class="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
        <span class="text-xs font-black text-slate-400 uppercase tracking-wider px-2">Station:</span>
        ${STATIONS.map(st => `
          <button
            data-kds-station="${st.id}"
            class="px-4 py-2 rounded-2xl text-xs font-black transition cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeStation === st.id
                ? 'bg-slate-900 text-white shadow-md shadow-slate-900/20'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }"
          >
            <span>${st.label}</span>
          </button>
        `).join('')}
      </div>

      <!-- MAIN KDS BOARD: EXPO VIEW VS 4-COLUMN KANBAN -->
      ${activeStation === 'EXPO' ? renderExpoBoardHtml() : `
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
      `}
    </div>
  `;

  // Station filter buttons
  container.querySelectorAll('[data-kds-station]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeStation = btn.getAttribute('data-kds-station');
      renderKitchenComponent(container);
    });
  });

  // Course Firing button
  container.querySelectorAll('[data-fire-course]').forEach(btn => {
    btn.addEventListener('click', () => {
      const course = btn.getAttribute('data-fire-course');
      const orderId = btn.getAttribute('data-order-id');
      const order = (store.orders || []).find(o => o.id === orderId);
      if (order && course) {
        store.fireCourse(orderId, course);
        soundEffects.kitchenBell();
        toast.success(`🔥 Fired ${course} for Table ${order.tableName || order.id}!`);
        renderKitchenComponent(container);
      }
    });
  });

  // Course Hold button
  container.querySelectorAll('[data-hold-course]').forEach(btn => {
    btn.addEventListener('click', () => {
      const course = btn.getAttribute('data-hold-course');
      const orderId = btn.getAttribute('data-order-id');
      const order = (store.orders || []).find(o => o.id === orderId);
      if (order && course) {
        store.holdCourse(orderId, course);
        toast.info(`⏸️ Course ${course} put on hold for Table ${order.tableName || order.id}`);
        renderKitchenComponent(container);
      }
    });
  });

  // Item-level line bumping
  container.querySelectorAll('[data-bump-item-idx]').forEach(el => {
    el.addEventListener('click', (e) => {
      // Don't trigger if user clicked a child button
      if (e.target.closest('button')) return;
      const orderId = el.getAttribute('data-bump-order-id');
      const idx = parseInt(el.getAttribute('data-bump-item-idx'), 10);
      const order = (store.orders || []).find(o => o.id === orderId);
      if (order) {
        if (!order.bumpedItems) order.bumpedItems = {};
        order.bumpedItems[idx] = !order.bumpedItems[idx];
        store.lsSave('bolipos_orders_v1', store.orders);
        try { soundEffects.beep(); } catch (err) {}
        renderKitchenComponent(container);
      }
    });
  });

  // Expediter dispatch button
  container.querySelectorAll('[data-expo-complete-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-expo-complete-id');
      const tableName = btn.getAttribute('data-table-name');
      store.updateOrderStatus(orderId, 'COMPLETED');
      bus.emit(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: 'COMPLETED' });
      soundEffects.kitchenBell();
      toast.success(`Runner dispatched for ${tableName ? `Table ${tableName}` : orderId}!`);
      renderKitchenComponent(container);
    });
  });

  // Page Server / Runner button
  container.querySelectorAll('[data-page-server-order-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const orderId = btn.getAttribute('data-page-server-order-id');
      const tableName = btn.getAttribute('data-page-server-table') || 'Floor Table';
      try {
        playServerPagingChime();
      } catch (err) {}
      bus.emit(EVENTS.KITCHEN_PAGE, {
        orderId,
        tableName,
        station: activeStation,
        timestamp: new Date().toISOString()
      });
      toast.success(`📢 Paged server for ${tableName}!`);
    });
  });

  // Test Bell button
  document.getElementById('test-bell-btn')?.addEventListener('click', () => {
    soundEffects.kitchenBell();
  });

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

  container.querySelectorAll('[data-print-station-chit]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const orderId = btn.getAttribute('data-print-station-chit');
      const station = btn.getAttribute('data-station') || activeStation;
      const order = (store.orders || []).find(o => o.id === orderId);
      if (order) {
        openStationChitModal(order, station);
      }
    });
  });

  document.getElementById('refresh-kds-btn')?.addEventListener('click', () => {
    renderKitchenComponent(container);
  });
}
