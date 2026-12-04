// BoliFlow POS — Visual Table & Dine-in Floor Map
// Visual selector for tables, occupancy tracking, and 1-click tab recall

import { store } from '../../../js/store.js';
import { holdOrders } from './hold-orders.js';
import { formatCurrency } from '../../../js/utils/formatters.js';
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';
import { toast } from '../../../js/toast.js';
import { bus, EVENTS } from '../../core/events.js';

export const DEFAULT_TABLES = [
  { id: 'T-1', name: 'Table 1', section: 'Indoor Main', capacity: 2, shape: 'SQUARE', x: 30, y: 30, width: 75, height: 75 },
  { id: 'T-2', name: 'Table 2', section: 'Indoor Main', capacity: 2, shape: 'ROUND', x: 135, y: 30, width: 75, height: 75 },
  { id: 'T-3', name: 'Table 3', section: 'Indoor Main', capacity: 4, shape: 'SQUARE', x: 30, y: 135, width: 85, height: 85 },
  { id: 'T-4', name: 'Table 4', section: 'Indoor Main', capacity: 4, shape: 'ROUND', x: 135, y: 135, width: 85, height: 85 },
  { id: 'T-5', name: 'Table 5', section: 'Indoor Main', capacity: 6, shape: 'RECTANGLE', x: 250, y: 30, width: 135, height: 80 },
  { id: 'T-6', name: 'Booth 1', section: 'Indoor Main', capacity: 6, shape: 'BOOTH', x: 250, y: 135, width: 135, height: 85 },
  { id: 'P-1', name: 'Patio 1', section: 'Patio Terrace', capacity: 2, shape: 'ROUND', x: 30, y: 250, width: 75, height: 75 },
  { id: 'P-2', name: 'Patio 2', section: 'Patio Terrace', capacity: 4, shape: 'SQUARE', x: 135, y: 250, width: 85, height: 85 },
  { id: 'P-3', name: 'Patio 3', section: 'Patio Terrace', capacity: 4, shape: 'ROUND', x: 250, y: 250, width: 85, height: 85 },
  { id: 'B-1', name: 'Bar Seat 1', section: 'Bar Counter', capacity: 1, shape: 'ROUND', x: 415, y: 30, width: 55, height: 55 },
  { id: 'B-2', name: 'Bar Seat 2', section: 'Bar Counter', capacity: 1, shape: 'ROUND', x: 415, y: 100, width: 55, height: 55 },
  { id: 'B-3', name: 'Bar Seat 3', section: 'Bar Counter', capacity: 1, shape: 'ROUND', x: 415, y: 170, width: 55, height: 55 },
];

export function getTablesList() {
  const list = (store.settings && Array.isArray(store.settings.tables) && store.settings.tables.length > 0)
    ? store.settings.tables
    : DEFAULT_TABLES;
  return list.map((t, idx) => ({
    id: t.id || `T-${idx + 1}`,
    name: t.name || `Table ${idx + 1}`,
    section: t.section || 'Indoor Main',
    capacity: Number(t.capacity) || 2,
    shape: t.shape || 'SQUARE',
    x: t.x !== undefined ? Number(t.x) : 30 + (idx % 4) * 110,
    y: t.y !== undefined ? Number(t.y) : 30 + Math.floor(idx / 4) * 110,
    width: t.width ? Number(t.width) : (t.shape === 'RECTANGLE' || t.shape === 'BOOTH' ? 130 : 80),
    height: t.height ? Number(t.height) : 80,
    rotation: t.rotation || 0,
  }));
}

export function openTableSelectorModal(options = {}) {
  const onSelect = options.onSelect || (() => {});
  let tables = getTablesList();
  const heldList = holdOrders.getHeldOrders();
  const symbol = store.settings.currencySymbol || '$';
  let activeSection = 'ALL';
  let activeView = 'FLOOR'; // 'FLOOR' | 'WAITLIST' | 'RESERVATIONS'
  let floorMode = 'MAP'; // 'MAP' | 'GRID' | 'DESIGNER'
  let selectedDesignerTableId = null;
  let designerTables = JSON.parse(JSON.stringify(tables));
  let selectedResDate = new Date().toISOString().slice(0, 10);
  let activeResStatus = 'ALL';

  function getTableStatus(table) {
    if (store.cart.tableId === table.id || store.cart.tableName === table.name) {
      return { status: 'CURRENT', label: 'Selected in Cart', color: 'orange', heldOrder: null };
    }

    const tState = store.getTableState ? store.getTableState(table.id) : null;
    if (tState && tState.status === 'DIRTY') {
      return {
        status: 'DIRTY',
        label: 'Dirty / Bussing',
        color: 'rose',
        heldOrder: null,
        dirtyAt: tState.dirtyAt
      };
    }

    if (tState && tState.status === 'BILL_PRINTED') {
      const held = heldList.find(h => 
        h.tableId === table.id || 
        h.tableName === table.name || 
        (h.label && h.label.toLowerCase() === table.name.toLowerCase())
      );
      return {
        status: 'BILL_PRINTED',
        label: 'Bill Printed',
        color: 'indigo',
        heldOrder: held || null
      };
    }

    const held = heldList.find(h => 
      h.tableId === table.id || 
      h.tableName === table.name || 
      (h.label && h.label.toLowerCase() === table.name.toLowerCase())
    );

    const activeOrder = (store.orders || []).find(o => 
      o.status !== 'COMPLETED' && 
      (o.tableId === table.id || o.tableName === table.name)
    );
    const sourceOrder = held || activeOrder;

    if (sourceOrder) {
      const diffMs = Date.now() - (sourceOrder.heldAt || new Date(sourceOrder.timestamp || Date.now()).getTime());
      const mins = Math.max(1, Math.round(diffMs / 60000));
      
      const firedCourses = sourceOrder.firedCourses || { DRINKS: true, STARTER: true, MAINS: true, DESSERT: true };
      const items = sourceOrder.items || [];
      const hasDrinks = items.some(it => (it.course || '').toUpperCase() === 'DRINKS' || /coffee|drink|tea|latte|beverage/i.test(it.name));
      const hasStarters = items.some(it => (it.course || '').toUpperCase() === 'STARTER' || /starter|salad|soup|bread/i.test(it.name));
      const hasMains = items.some(it => (it.course || '').toUpperCase() === 'MAINS' || !it.course || /main|steak|burger|tenderloin|croissant/i.test(it.name));
      const hasDesserts = items.some(it => (it.course || '').toUpperCase() === 'DESSERT' || /dessert|waffle|gelato|cake/i.test(it.name));

      let currentCourse = 'DRINKS';
      let nextCourseToFire = null;

      if (hasDesserts && firedCourses.DESSERT) {
        currentCourse = 'DESSERT';
      } else if (hasMains && firedCourses.MAINS) {
        currentCourse = 'MAINS';
        if (hasDesserts && !firedCourses.DESSERT) nextCourseToFire = 'DESSERT';
      } else if (hasStarters && firedCourses.STARTER) {
        currentCourse = 'STARTER';
        if (hasMains && !firedCourses.MAINS) nextCourseToFire = 'MAINS';
        else if (hasDesserts && !firedCourses.DESSERT) nextCourseToFire = 'DESSERT';
      } else if (hasDrinks && firedCourses.DRINKS) {
        currentCourse = 'DRINKS';
        if (hasStarters && !firedCourses.STARTER) nextCourseToFire = 'STARTER';
        else if (hasMains && !firedCourses.MAINS) nextCourseToFire = 'MAINS';
      }

      const pacing = mins >= 60 ? 'SLOW' : mins >= 30 ? 'NORMAL' : 'FAST';

      return {
        status: tState && tState.status === 'BILL_PRINTED' ? 'BILL_PRINTED' : 'DINING',
        label: `Dining (${mins}m)`,
        color: tState && tState.status === 'BILL_PRINTED' ? 'indigo' : 'amber',
        heldOrder: held,
        activeOrder,
        orderId: sourceOrder.id,
        mins,
        currentCourse,
        nextCourseToFire,
        pacing
      };
    }

    const upcoming = store.getUpcomingTableReservation ? store.getUpcomingTableReservation(table.id) : null;
    if (upcoming || (tState && tState.status === 'RESERVED')) {
      return {
        status: 'RESERVED',
        label: upcoming ? `Res: ${upcoming.startTime}` : 'Reserved',
        color: 'purple',
        heldOrder: null,
        reservation: upcoming
      };
    }

    return { status: 'AVAILABLE', label: 'Vacant', color: 'emerald', heldOrder: null };
  }

  function renderModal() {
    tables = getTablesList();
    const sections = ['ALL', ...new Set(tables.map(t => t.section || 'General'))];
    const filteredTables = activeSection === 'ALL'
      ? tables
      : tables.filter(t => (t.section || 'General') === activeSection);

    const counts = {
      total: tables.length,
      available: 0,
      occupied: 0,
      billPrinted: 0,
      dirty: 0,
      reserved: 0,
      current: 0,
    };

    tables.forEach(t => {
      const s = getTableStatus(t).status;
      if (s === 'CURRENT') counts.current++;
      else if (s === 'DIRTY') counts.dirty++;
      else if (s === 'BILL_PRINTED') counts.billPrinted++;
      else if (s === 'RESERVED') counts.reserved++;
      else if (s === 'DINING' || s === 'OCCUPIED' || s === 'SEATED') counts.occupied++;
      else counts.available++;
    });

    const waitlist = store.waitlist || [];
    const activeWaitlist = waitlist.filter(p => p.status === 'WAITING' || p.status === 'NOTIFIED');

    const todayStr = new Date().toISOString().slice(0, 10);
    const reservations = store.reservations || [];
    const todayReservations = reservations.filter(r => (r.reservationDate || '').slice(0, 10) === todayStr && r.status !== 'CANCELLED');
    const selectedDateReservations = reservations.filter(r => (r.reservationDate || '').slice(0, 10) === selectedResDate);
    const filteredReservations = activeResStatus === 'ALL'
      ? selectedDateReservations
      : selectedDateReservations.filter(r => r.status === activeResStatus);

    const topNavigationHtml = `
      <div class="flex items-center justify-between border-b border-slate-200/80 pb-3 mb-4">
        <div class="flex items-center gap-2">
          <button
            id="modal-view-floor-btn"
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              activeView === 'FLOOR'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }"
          >
            <span>🗺️ Floor Plan</span>
            <span class="px-1.5 py-0.5 rounded-full text-[10px] ${activeView === 'FLOOR' ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'}">${tables.length}</span>
          </button>
          <button
            id="modal-view-waitlist-btn"
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              activeView === 'WAITLIST'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }"
          >
            <span>📋 Hostess Waitlist</span>
            ${activeWaitlist.length > 0 ? `
              <span class="px-1.5 py-0.5 rounded-full text-[10px] ${activeView === 'WAITLIST' ? 'bg-orange-700 text-white' : 'bg-orange-100 text-orange-700 font-extrabold'}">${activeWaitlist.length}</span>
            ` : ''}
          </button>
          <button
            id="modal-view-reservations-btn"
            type="button"
            class="px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
              activeView === 'RESERVATIONS'
                ? 'bg-purple-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }"
          >
            <span>📅 Reservations</span>
            ${todayReservations.length > 0 ? `
              <span class="px-1.5 py-0.5 rounded-full text-[10px] ${activeView === 'RESERVATIONS' ? 'bg-purple-900 text-white' : 'bg-purple-100 text-purple-700 font-extrabold'}">${todayReservations.length}</span>
            ` : ''}
          </button>
        </div>
        ${activeView === 'WAITLIST' ? `
          <button
            id="add-waitlist-party-btn"
            type="button"
            class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer flex items-center gap-1 shadow-xs"
          >
            <span>➕ Add Party</span>
          </button>
        ` : activeView === 'RESERVATIONS' ? `
          <button
            id="add-reservation-btn"
            type="button"
            class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-purple-600 hover:bg-purple-700 text-white transition cursor-pointer flex items-center gap-1 shadow-xs"
          >
            <span>➕ Book Table</span>
          </button>
        ` : ''}
      </div>
    `;

    let bodyHtml = '';

    if (activeView === 'WAITLIST') {
      bodyHtml = `
        <div class="space-y-4">
          <div class="flex items-center justify-between p-3.5 bg-orange-50/70 border border-orange-200/80 rounded-2xl text-xs">
            <div class="flex items-center gap-3">
              <span class="text-base">🛎️</span>
              <div>
                <span class="font-extrabold text-orange-950">Active Waiting Parties: ${activeWaitlist.length}</span>
                <p class="text-[11px] text-orange-800">Seat guests to available tables or track wait duration alerts.</p>
              </div>
            </div>
            <div class="text-right text-[11px] font-bold text-orange-900">
              ${activeWaitlist.length > 0 ? `Longest wait: ${Math.max(...activeWaitlist.map(p => Math.round((Date.now() - new Date(p.joinedAt).getTime()) / 60000)))}m` : 'Queue Clear'}
            </div>
          </div>

          ${activeWaitlist.length === 0 ? `
            <div class="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-3xl">
              <div class="text-4xl mb-2">🎉</div>
              <h4 class="font-bold text-slate-800 text-sm">No Parties Waiting</h4>
              <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">All guests are currently seated or waitlist is empty. Tap "+ Add Party" above to record a new walk-in group.</p>
            </div>
          ` : `
            <div class="space-y-2.5 max-h-[420px] overflow-y-auto p-1">
              ${activeWaitlist.map(party => {
                const waitMins = Math.max(1, Math.round((Date.now() - new Date(party.joinedAt).getTime()) / 60000));
                const isOverdue = waitMins >= 15;
                const isNotified = party.status === 'NOTIFIED';

                return `
                  <div class="p-3.5 bg-white border ${isOverdue ? 'border-red-300 ring-2 ring-red-100' : 'border-slate-200'} rounded-2xl shadow-xs hover:border-slate-300 transition flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex items-center gap-2">
                        <span class="font-black text-slate-900 text-sm">${party.guestName}</span>
                        <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">👥 ${party.partySize} guests</span>
                        <span class="text-[10px] font-black px-2 py-0.5 rounded-full ${
                          isNotified
                            ? 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                            : isOverdue
                              ? 'bg-red-100 text-red-800 border border-red-300'
                              : 'bg-emerald-100 text-emerald-800'
                        }">
                          ${isNotified ? '🔔 Table Ready' : `⏳ ${waitMins}m wait`}
                        </span>
                      </div>
                      <div class="text-xs text-slate-500 flex items-center gap-3">
                        ${party.phone ? `<span>📞 ${party.phone}</span>` : ''}
                        <span>📍 Prefers: <strong class="text-slate-700">${party.sectionPreference || 'Any'}</strong></span>
                        ${party.notes ? `<span class="italic text-slate-600">"${party.notes}"</span>` : ''}
                      </div>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      <select
                        data-seat-party-select="${party.id}"
                        class="text-xs font-extrabold bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl px-2.5 py-1.5 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <option value="">Seat at Table ➔</option>
                        ${tables.map(t => {
                          const s = getTableStatus(t);
                          const isAvail = s.status === 'AVAILABLE';
                          return `<option value="${t.id}" ${!isAvail ? 'disabled' : ''}>${t.name} (${t.capacity}p) ${isAvail ? '✓ Free' : '• ' + s.label}</option>`;
                        }).join('')}
                      </select>

                      <button
                        type="button"
                        data-notify-party-id="${party.id}"
                        class="text-xs font-bold px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 transition cursor-pointer"
                        title="Alert / Notify Guest table is ready"
                      >
                        🔔 Alert
                      </button>

                      <button
                        type="button"
                        data-cancel-party-id="${party.id}"
                        class="text-xs font-bold px-2 py-1.5 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 transition cursor-pointer"
                        title="Cancel waitlist party"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    } else if (activeView === 'RESERVATIONS') {
      const confirmedCount = selectedDateReservations.filter(r => r.status === 'CONFIRMED').length;
      const seatedCount = selectedDateReservations.filter(r => r.status === 'SEATED').length;
      const totalGuests = selectedDateReservations.reduce((sum, r) => sum + (r.partySize || 0), 0);
      const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

      bodyHtml = `
        <div class="space-y-4">
          <!-- Calendar Date Filter & Summary -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-2xl gap-3">
            <div class="flex items-center gap-2">
              <span class="text-xl">📅</span>
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-extrabold text-purple-950 text-sm">Table Booking Schedule</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-200/80 text-purple-900">${selectedDateReservations.length} Bookings</span>
                </div>
                <p class="text-[11px] text-purple-800">${confirmedCount} confirmed · ${seatedCount} seated · 👥 ${totalGuests} expected guests</p>
              </div>
            </div>

            <!-- Date Selector Controls -->
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                id="res-today-btn"
                class="px-2.5 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${selectedResDate === todayStr ? 'bg-purple-700 text-white shadow-xs' : 'bg-white border border-purple-200 text-purple-800 hover:bg-purple-100'}"
              >
                Today
              </button>
              <button
                type="button"
                id="res-tomorrow-btn"
                class="px-2.5 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${selectedResDate === tomorrowStr ? 'bg-purple-700 text-white shadow-xs' : 'bg-white border border-purple-200 text-purple-800 hover:bg-purple-100'}"
              >
                Tomorrow
              </button>
              <input
                type="date"
                id="res-date-input"
                value="${selectedResDate}"
                class="px-2.5 py-1 text-xs font-bold bg-white border border-purple-300 rounded-xl text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
              />
            </div>
          </div>

          <!-- Status Filter Tabs -->
          <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
            ${['ALL', 'CONFIRMED', 'SEATED', 'CANCELLED'].map(st => `
              <button
                type="button"
                data-res-status-filter="${st}"
                class="px-3 py-1 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                  activeResStatus === st
                    ? 'bg-purple-900 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }"
              >
                ${st === 'ALL' ? `🌟 All (${selectedDateReservations.length})` : 
                  st === 'CONFIRMED' ? `✓ Confirmed (${selectedDateReservations.filter(r => r.status === 'CONFIRMED').length})` :
                  st === 'SEATED' ? `💺 Seated (${selectedDateReservations.filter(r => r.status === 'SEATED').length})` :
                  `✕ Cancelled (${selectedDateReservations.filter(r => r.status === 'CANCELLED').length})`
                }
              </button>
            `).join('')}
          </div>

          <!-- Reservations List -->
          ${filteredReservations.length === 0 ? `
            <div class="text-center py-12 px-4 border-2 border-dashed border-purple-200 rounded-3xl bg-purple-50/20">
              <div class="text-4xl mb-2">🍽️</div>
              <h4 class="font-bold text-slate-800 text-sm">No Reservations Scheduled</h4>
              <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto">There are no reservations scheduled for ${selectedResDate}. Tap "+ Book Table" to create a new reservation.</p>
              <button
                type="button"
                id="res-empty-book-btn"
                class="mt-4 px-4 py-2 rounded-xl text-xs font-extrabold bg-purple-600 hover:bg-purple-700 text-white transition cursor-pointer shadow-sm"
              >
                ➕ Book Table
              </button>
            </div>
          ` : `
            <div class="space-y-2.5 max-h-[420px] overflow-y-auto p-1">
              ${filteredReservations.map(res => {
                const isSeated = res.status === 'SEATED';
                const isCancelled = res.status === 'CANCELLED';
                const assignedTable = tables.find(t => t.id === res.tableId);

                return `
                  <div class="p-3.5 bg-white border ${isSeated ? 'border-blue-200 bg-blue-50/20' : isCancelled ? 'border-slate-200 opacity-60' : 'border-purple-200/80 shadow-xs hover:border-purple-300'} rounded-2xl transition flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-black text-slate-900 text-sm">${res.guestName}</span>
                        <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">👥 ${res.partySize} guests</span>
                        <span class="text-xs font-black px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200">⏰ ${res.startTime} (${res.durationMinutes}m)</span>
                        <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          isSeated ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                          isCancelled ? 'bg-slate-100 text-slate-500' :
                          res.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                          'bg-amber-100 text-amber-800'
                        }">
                          ${isSeated ? '💺 Seated' : res.status}
                        </span>
                        ${res.depositAmount > 0 ? `
                          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${res.depositPaid ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">
                            💵 ${formatCurrency(res.depositAmount, symbol)} ${res.depositPaid ? 'Deposit Paid' : 'Deposit Unpaid'}
                          </span>
                        ` : ''}
                      </div>

                      <div class="text-xs text-slate-500 flex items-center gap-3 flex-wrap">
                        ${res.guestPhone ? `<span>📞 ${res.guestPhone}</span>` : ''}
                        ${res.guestEmail ? `<span>✉️ ${res.guestEmail}</span>` : ''}
                        <span>🍽️ Table: <strong class="${res.tableId ? 'text-purple-900 font-extrabold' : 'text-amber-600 font-bold'}">${res.tableName || (assignedTable ? assignedTable.name : 'Unassigned')}</strong></span>
                        ${res.notes ? `<span class="italic text-slate-600">"${res.notes}"</span>` : ''}
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
                      ${!isSeated && !isCancelled ? `
                        <button
                          type="button"
                          data-seat-res-id="${res.id}"
                          class="text-xs font-black px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer flex items-center gap-1 shadow-xs"
                          title="Seat guests immediately into active table cart"
                        >
                          <span>💺 Seat Guest</span>
                        </button>
                      ` : ''}

                      <button
                        type="button"
                        data-confirm-sms-id="${res.id}"
                        class="text-xs font-bold px-2.5 py-1.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 transition cursor-pointer flex items-center gap-1"
                        title="Copy polite SMS / WhatsApp reservation confirmation message"
                      >
                        <span>📱 Confirm SMS</span>
                      </button>

                      ${!isCancelled ? `
                        <button
                          type="button"
                          data-cancel-res-id="${res.id}"
                          class="text-xs font-bold px-2 py-1.5 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 transition cursor-pointer"
                          title="Cancel reservation"
                        >
                          ✕
                        </button>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      `;
    } else {
      // Floor Plan View
      const selectedDesignerTable = designerTables.find(t => t.id === selectedDesignerTableId) || designerTables[0] || null;

      const subNavHtml = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-200/70 mb-3">
          <!-- View Switcher -->
          <div class="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              id="floor-mode-map-btn"
              class="px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                floorMode === 'MAP' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }"
            >
              <span>🗺️ 2D Canvas Map</span>
            </button>
            <button
              type="button"
              id="floor-mode-grid-btn"
              class="px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                floorMode === 'GRID' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }"
            >
              <span>📋 Table Cards</span>
            </button>
            <button
              type="button"
              id="floor-mode-designer-btn"
              class="px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                floorMode === 'DESIGNER' ? 'bg-orange-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }"
            >
              <span>✏️ Designer Mode</span>
            </button>
          </div>

          <!-- 6-State Legend Counts -->
          <div class="flex items-center gap-2.5 text-[11px] font-extrabold overflow-x-auto pb-0.5">
            <span class="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200" title="Vacant / Clean & Ready">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>${counts.available} Vacant</span>
            </span>
            <span class="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200" title="Guests currently dining">
              <span class="w-2 h-2 rounded-full bg-amber-500"></span>
              <span>${counts.occupied} Dining</span>
            </span>
            <span class="flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200" title="Bill printed, payment pending">
              <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
              <span>${counts.billPrinted} Bill</span>
            </span>
            <span class="flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 animate-pulse" title="Meal finished, needs sanitization / bussing">
              <span class="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>${counts.dirty} Dirty</span>
            </span>
            <span class="flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200" title="Upcoming reservation">
              <span class="w-2 h-2 rounded-full bg-purple-500"></span>
              <span>${counts.reserved} Res</span>
            </span>
            ${store.cart.tableName ? `
              <button id="clear-table-btn" type="button" class="text-xs font-bold text-red-500 hover:text-red-700 px-2 py-0.5 rounded-md hover:bg-red-50 transition cursor-pointer ml-auto" title="Clear current cart table">
                ✕ Clear (${store.cart.tableName})
              </button>
            ` : ''}
          </div>
        </div>
      `;

      let mainFloorContent = '';

      if (floorMode === 'MAP') {
        // ── 2D Interactive Graphical Canvas Map ──
        mainFloorContent = `
          <div class="space-y-3">
            <!-- Section Tabs -->
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
              ${sections.map(sec => `
                <button
                  type="button"
                  data-table-section="${sec}"
                  class="px-3 py-1 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                    activeSection === sec
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }"
                >
                  ${sec === 'ALL' ? `🌟 All (${tables.length})` : sec}
                </button>
              `).join('')}
            </div>

            <!-- Floor 2D Canvas Container -->
            <div class="relative w-full h-[450px] bg-slate-950 rounded-2xl border border-slate-800 overflow-auto shadow-inner p-3 select-none" style="background-image: radial-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px); background-size: 20px 20px;">
              <div class="relative w-[640px] h-[420px]">
                ${filteredTables.map(table => {
                  const info = getTableStatus(table);
                  const isCurrent = info.status === 'CURRENT';
                  const isDirty = info.status === 'DIRTY';
                  const isBill = info.status === 'BILL_PRINTED';
                  const isDining = info.status === 'DINING';
                  const isReserved = info.status === 'RESERVED';

                  let shapeRadius = '14px';
                  let shapeExtra = '';
                  if (table.shape === 'ROUND') {
                    shapeRadius = '9999px';
                  } else if (table.shape === 'BOOTH') {
                    shapeRadius = '16px';
                    shapeExtra = 'border-t-4 border-t-amber-400';
                  }

                  let colorClass = 'bg-slate-800/90 border-2 border-emerald-500/80 text-emerald-300 shadow-md shadow-emerald-950/40 hover:border-emerald-400';
                  let statusBadge = '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-700/60">✓ Free</span>';

                  if (isCurrent) {
                    colorClass = 'bg-orange-950/70 border-2 border-orange-500 text-orange-200 ring-2 ring-orange-500/50 shadow-lg';
                    statusBadge = '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-orange-600 text-white">Cart</span>';
                  } else if (isDirty) {
                    colorClass = 'bg-rose-950/80 border-2 border-rose-500 text-rose-200 shadow-lg shadow-rose-950/50 animate-pulse';
                    statusBadge = '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-600 text-white">Dirty</span>';
                  } else if (isBill) {
                    colorClass = 'bg-indigo-950/80 border-2 border-indigo-500 text-indigo-200 shadow-lg shadow-indigo-950/50';
                    statusBadge = '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-600 text-white">Bill</span>';
                  } else if (isDining) {
                    colorClass = 'bg-amber-950/80 border-2 border-amber-500 text-amber-200 shadow-lg shadow-amber-950/50';
                    statusBadge = `<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-600 text-white">${info.mins ? info.mins + 'm' : 'Dining'}</span>`;
                  } else if (isReserved) {
                    colorClass = 'bg-purple-950/80 border-2 border-purple-500 text-purple-200 shadow-lg shadow-purple-950/50';
                    statusBadge = '<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-600 text-white">Res</span>';
                  }

                  return `
                    <div
                      data-table-id="${table.id}"
                      data-table-name="${table.name}"
                      data-table-status="${info.status}"
                      style="position: absolute; left: ${table.x}px; top: ${table.y}px; width: ${table.width}px; height: ${table.height}px; border-radius: ${shapeRadius};"
                      class="table-canvas-card flex flex-col items-center justify-between p-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 ${colorClass} ${shapeExtra} group"
                    >
                      <div class="flex items-center justify-between w-full px-1">
                        <span class="font-black text-xs tracking-tight truncate">${table.name}</span>
                        <span class="text-[9px] opacity-75 font-bold">👥${table.capacity}</span>
                      </div>

                      <div class="flex flex-col items-center justify-center my-auto">
                        ${isDining && (info.heldOrder || info.activeOrder) ? `
                          <span class="text-[10px] font-black text-amber-300">${symbol}${(info.heldOrder || info.activeOrder).total || 0}</span>
                        ` : ''}
                        <div class="flex items-center gap-1">
                          ${statusBadge}
                          ${isDining && info.currentCourse ? `
                            <span class="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-slate-900/90 text-amber-300 border border-amber-500/40">
                              ${info.currentCourse === 'STARTER' ? '🥗' : info.currentCourse === 'MAINS' ? '🍽️' : info.currentCourse === 'DESSERT' ? '🍰' : '☕'}
                            </span>
                          ` : ''}
                        </div>
                        ${isDining && info.nextCourseToFire ? `
                          <button
                            type="button"
                            data-fire-table-course="${info.nextCourseToFire}"
                            data-fire-order-id="${info.orderId}"
                            data-fire-table-name="${table.name}"
                            class="px-1.5 py-0.5 text-[8px] font-black bg-orange-600 hover:bg-orange-500 text-white rounded shadow-xs transition mt-1 z-10 cursor-pointer"
                            title="Fire next course: ${info.nextCourseToFire}"
                          >
                            🔥 Fire ${info.nextCourseToFire}
                          </button>
                        ` : ''}
                      </div>

                      <div class="w-full flex items-center justify-center gap-1">
                        ${isDirty ? `
                          <button
                            type="button"
                            data-mark-clean-table-id="${table.id}"
                            class="px-2 py-0.5 text-[9px] font-black bg-rose-600 hover:bg-rose-500 text-white rounded-md shadow-xs transition"
                            title="1-Click Sanitize & Mark Clean"
                          >
                            🧹 Clean
                          </button>
                        ` : `
                          <span class="text-[8px] opacity-60 font-medium truncate">${table.shape}</span>
                        `}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="text-[11px] text-slate-500 flex items-center justify-between px-1">
              <span>💡 Tap a table to assign to cart, recall dining tab, or click <strong>🧹 Clean</strong> on bussing tables.</span>
              <span>Coordinates & shapes live active</span>
            </div>
          </div>
        `;
      } else if (floorMode === 'DESIGNER') {
        // ── 2D Interactive Graphical Floor Plan Designer ──
        mainFloorContent = `
          <div class="space-y-3">
            <div class="flex items-center justify-between p-2.5 bg-orange-50 border border-orange-200 rounded-xl text-xs">
              <div class="flex items-center gap-2 text-orange-950 font-bold">
                <span>✏️ Click any table to reposition or adjust its shape, capacity, and dimensions.</span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  id="designer-add-table-btn"
                  class="px-2.5 py-1 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition cursor-pointer flex items-center gap-1 shadow-xs"
                >
                  ➕ Add Table
                </button>
                <button
                  type="button"
                  id="designer-reset-btn"
                  class="px-2.5 py-1 text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg transition cursor-pointer"
                >
                  🔄 Reset Defaults
                </button>
                <button
                  type="button"
                  id="designer-save-btn"
                  class="px-3 py-1 text-xs font-black bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition cursor-pointer flex items-center gap-1 shadow-xs"
                >
                  💾 Save Floor Layout
                </button>
              </div>
            </div>

            <!-- Designer Canvas -->
            <div id="designer-canvas-box" class="relative w-full h-[370px] bg-slate-900 rounded-2xl border-2 border-dashed border-orange-400/50 overflow-auto p-2 select-none" style="background-image: radial-gradient(rgba(251, 146, 60, 0.2) 1px, transparent 1px); background-size: 20px 20px;">
              <div class="relative w-[640px] h-[350px]">
                ${designerTables.map(t => {
                  const isSelected = selectedDesignerTableId === t.id;
                  let shapeRadius = '14px';
                  let shapeExtra = '';
                  if (t.shape === 'ROUND') shapeRadius = '9999px';
                  if (t.shape === 'BOOTH') {
                    shapeRadius = '16px';
                    shapeExtra = 'border-t-4 border-t-amber-400';
                  }

                  const borderClass = isSelected
                    ? 'border-2 border-orange-400 ring-4 ring-orange-500/30 bg-orange-600/30 text-white shadow-lg'
                    : 'border border-slate-600 bg-slate-800/90 text-slate-200 hover:border-slate-400';

                  return `
                    <div
                      data-designer-table-id="${t.id}"
                      style="position: absolute; left: ${t.x}px; top: ${t.y}px; width: ${t.width}px; height: ${t.height}px; border-radius: ${shapeRadius};"
                      class="flex flex-col items-center justify-center p-1 cursor-pointer transition-shadow select-none ${borderClass} ${shapeExtra}"
                    >
                      <span class="text-xs font-black truncate">${t.name}</span>
                      <span class="text-[10px] text-slate-300">👥 ${t.capacity} · ${t.shape}</span>
                      <span class="text-[9px] text-slate-400">(${t.x}, ${t.y})</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Inspector Panel -->
            ${selectedDesignerTable ? `
              <div class="p-3 bg-white border border-slate-200 rounded-xl shadow-xs text-xs space-y-2">
                <div class="flex items-center justify-between border-b pb-1.5">
                  <span class="font-black text-slate-900">Editing Table: <span class="text-orange-600">${selectedDesignerTable.name}</span> (${selectedDesignerTable.id})</span>
                  <button
                    type="button"
                    id="designer-delete-table-btn"
                    data-table-id="${selectedDesignerTable.id}"
                    class="text-xs font-bold text-red-600 hover:text-red-800 hover:bg-red-50 px-2 py-0.5 rounded cursor-pointer transition"
                  >
                    🗑️ Delete Table
                  </button>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Table Name</label>
                    <input type="text" id="designer-prop-name" value="${selectedDesignerTable.name}" class="w-full px-2 py-1 text-xs border rounded-lg focus:ring-1 focus:ring-orange-500 font-bold" />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Dining Section</label>
                    <input type="text" id="designer-prop-section" value="${selectedDesignerTable.section || 'Indoor Main'}" class="w-full px-2 py-1 text-xs border rounded-lg focus:ring-1 focus:ring-orange-500 font-bold" />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Table Shape</label>
                    <select id="designer-prop-shape" class="w-full px-2 py-1 text-xs border rounded-lg bg-white font-bold">
                      <option value="SQUARE" ${selectedDesignerTable.shape === 'SQUARE' ? 'selected' : ''}>Square (4-Seat)</option>
                      <option value="ROUND" ${selectedDesignerTable.shape === 'ROUND' ? 'selected' : ''}>Round (2-4 Seat)</option>
                      <option value="RECTANGLE" ${selectedDesignerTable.shape === 'RECTANGLE' ? 'selected' : ''}>Rectangle (6-8 Seat)</option>
                      <option value="BOOTH" ${selectedDesignerTable.shape === 'BOOTH' ? 'selected' : ''}>Booth (Cozy)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Guest Capacity</label>
                    <input type="number" id="designer-prop-capacity" min="1" max="20" value="${selectedDesignerTable.capacity}" class="w-full px-2 py-1 text-xs border rounded-lg focus:ring-1 focus:ring-orange-500 font-bold" />
                  </div>
                </div>
                <div class="grid grid-cols-4 gap-2">
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">X Position (px)</label>
                    <input type="number" id="designer-prop-x" step="10" min="0" max="580" value="${selectedDesignerTable.x}" class="w-full px-2 py-1 text-xs border rounded-lg font-bold" />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Y Position (px)</label>
                    <input type="number" id="designer-prop-y" step="10" min="0" max="360" value="${selectedDesignerTable.y}" class="w-full px-2 py-1 text-xs border rounded-lg font-bold" />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Width (px)</label>
                    <input type="number" id="designer-prop-w" step="5" min="40" max="220" value="${selectedDesignerTable.width}" class="w-full px-2 py-1 text-xs border rounded-lg font-bold" />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Height (px)</label>
                    <input type="number" id="designer-prop-h" step="5" min="40" max="220" value="${selectedDesignerTable.height}" class="w-full px-2 py-1 text-xs border rounded-lg font-bold" />
                  </div>
                </div>
              </div>
            ` : `
              <div class="text-center py-2 text-xs text-slate-500 italic bg-slate-50 rounded-xl border border-slate-200">
                Click any table above on the canvas to configure properties or adjust its placement.
              </div>
            `}
          </div>
        `;
      } else {
        // ── Table Cards Grid ──
        mainFloorContent = `
          <div class="space-y-4">
            <!-- Section Filters -->
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
              ${sections.map(sec => `
                <button
                  type="button"
                  data-table-section="${sec}"
                  class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                    activeSection === sec
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }"
                >
                  ${sec === 'ALL' ? `🌟 All (${tables.length})` : sec}
                </button>
              `).join('')}
            </div>

            <!-- Tables Grid -->
            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto p-1">
              ${filteredTables.map(table => {
                const info = getTableStatus(table);
                const isCurrent = info.status === 'CURRENT';
                const isOccupied = info.status === 'DINING';
                const isDirty = info.status === 'DIRTY';
                const isBill = info.status === 'BILL_PRINTED';

                let cardBg = 'border border-slate-200 bg-white text-slate-800 hover:border-emerald-500 hover:shadow-md';
                let badgeBg = 'bg-emerald-50 text-emerald-700 border border-emerald-200';

                if (isCurrent) {
                  cardBg = 'border-2 border-orange-500 bg-orange-50/70 text-orange-950 ring-2 ring-orange-400/20 shadow-md';
                  badgeBg = 'bg-orange-500 text-white';
                } else if (isDirty) {
                  cardBg = 'border-2 border-rose-300 bg-rose-50/80 text-rose-950 shadow-sm animate-pulse';
                  badgeBg = 'bg-rose-600 text-white';
                } else if (isBill) {
                  cardBg = 'border-2 border-indigo-300 bg-indigo-50/80 text-indigo-950 shadow-sm';
                  badgeBg = 'bg-indigo-600 text-white';
                } else if (isOccupied) {
                  cardBg = 'border-2 border-amber-300 bg-amber-50/60 text-amber-950 hover:border-amber-400 shadow-sm';
                  badgeBg = 'bg-amber-500 text-white';
                }

                return `
                  <div
                    data-table-id="${table.id}"
                    data-table-name="${table.name}"
                    data-table-status="${info.status}"
                    class="table-grid-card ${cardBg} rounded-2xl p-3.5 flex flex-col justify-between cursor-pointer transition active:scale-95 text-left relative overflow-hidden"
                  >
                    <div>
                      <div class="flex items-center justify-between mb-1.5">
                        <span class="font-black text-base">${table.name}</span>
                        <div class="flex items-center gap-1">
                          <button
                            type="button"
                            data-table-qr-id="${table.id}"
                            class="text-[10px] px-1.5 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold transition shadow-2xs cursor-pointer"
                            title="View & Print Table QR Code"
                          >
                            📱 QR
                          </button>
                          <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${badgeBg}">
                            ${info.label}
                          </span>
                        </div>
                      </div>

                      <div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1.5">
                        <span>👥 ${table.capacity || 2} seats</span>
                        <span>•</span>
                        <span class="truncate">${table.section || 'General'}</span>
                        <span>•</span>
                        <span class="text-[10px] text-slate-400 font-mono">${table.shape}</span>
                      </div>

                      ${(() => {
                        const upcoming = store.getUpcomingTableReservation ? store.getUpcomingTableReservation(table.id) : null;
                        if (!upcoming) return '';
                        return `
                          <div class="mt-2 px-2 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-900 text-[10px] font-bold flex items-center justify-between" title="Reserved at ${upcoming.startTime} for ${upcoming.guestName}">
                            <span class="flex items-center gap-1">
                              <span>📅</span>
                              <span>Res: ${upcoming.startTime}</span>
                            </span>
                            <span class="truncate max-w-[90px] font-extrabold text-purple-800">${upcoming.guestName.split(' ')[0]} (${upcoming.partySize}p)</span>
                          </div>
                        `;
                      })()}
                    </div>

                    <div class="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                      ${isDirty ? `
                        <button
                          type="button"
                          data-mark-clean-table-id="${table.id}"
                          class="w-full text-center text-xs font-black text-white bg-rose-600 hover:bg-rose-700 py-1.5 rounded-xl shadow-xs transition cursor-pointer"
                        >
                          🧹 Mark Clean &amp; Vacant
                        </button>
                      ` : isOccupied || isBill ? `
                        <div class="w-full">
                          <div class="flex justify-between items-center text-[11px] font-extrabold text-amber-900 mb-1">
                            <span>Tab: ${info.heldOrder || info.activeOrder ? formatCurrency((info.heldOrder || info.activeOrder).total || 0, symbol) : '$0.00'}</span>
                            <span class="flex items-center gap-1">
                              <span class="text-[9px] px-1.5 py-0.2 rounded font-black ${info.pacing === 'SLOW' ? 'bg-red-100 text-red-800 animate-pulse' : info.pacing === 'NORMAL' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}">
                                ${info.mins || 1}m seated
                              </span>
                            </span>
                          </div>
                          ${info.currentCourse ? `
                            <div class="mb-1.5 flex items-center justify-between bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-lg text-[10px]">
                              <span class="font-extrabold text-amber-900">
                                Course: ${info.currentCourse === 'STARTER' ? '🥗 Starters' : info.currentCourse === 'MAINS' ? '🍽️ Mains' : info.currentCourse === 'DESSERT' ? '🍰 Dessert' : '☕ Drinks'}
                              </span>
                              <span class="text-emerald-700 font-bold">✓ Active</span>
                            </div>
                          ` : ''}
                          ${info.nextCourseToFire ? `
                            <button
                              type="button"
                              data-fire-table-course="${info.nextCourseToFire}"
                              data-fire-order-id="${info.orderId}"
                              data-fire-table-name="${table.name}"
                              class="w-full mb-1.5 py-1 px-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-black text-[10px] flex items-center justify-center gap-1 shadow-xs transition cursor-pointer"
                              title="Fire next course: ${info.nextCourseToFire}"
                            >
                              🔥 Fire Next: ${info.nextCourseToFire}
                            </button>
                          ` : ''}
                          <div class="grid grid-cols-3 gap-1 mt-1">
                            <button
                              type="button"
                              data-table-recall-id="${table.id}"
                              class="col-span-1 text-[10px] text-amber-800 bg-amber-100/90 hover:bg-amber-200 font-black py-1 px-1 rounded-lg text-center transition cursor-pointer"
                              title="Recall tab into cart"
                            >
                              📥 Recall
                            </button>
                            <button
                              type="button"
                              data-table-move-id="${table.id}"
                              class="col-span-1 text-[10px] text-blue-800 bg-blue-100/90 hover:bg-blue-200 font-black py-1 px-1 rounded-lg text-center transition cursor-pointer"
                              title="Move tab to another table"
                            >
                              🔀 Move
                            </button>
                            <button
                              type="button"
                              data-table-merge-id="${table.id}"
                              class="col-span-1 text-[10px] text-purple-800 bg-purple-100/90 hover:bg-purple-200 font-black py-1 px-1 rounded-lg text-center transition cursor-pointer"
                              title="Merge this table with another occupied table"
                            >
                              🔗 Merge
                            </button>
                          </div>
                        </div>
                      ` : isCurrent ? `
                        <div class="w-full text-center text-[10px] font-black text-orange-600 bg-orange-100/80 py-1 rounded-lg">
                          ✓ Active in Cart
                        </div>
                      ` : `
                        <div class="w-full text-center text-[10px] font-extrabold text-emerald-700 bg-emerald-50 py-1 rounded-lg">
                          + Assign to Cart
                        </div>
                      `}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      bodyHtml = `
        <div class="space-y-3">
          ${subNavHtml}
          ${mainFloorContent}
        </div>
      `;
    }

    const content = `
      <div>
        ${topNavigationHtml}
        ${bodyHtml}
      </div>
    `;

    openBoliModal({
      id: 'table-selector-modal',
      title: '🍽️ Dine-In Floor Plan & Hostess Stand',
      content,
      size: 'xl',
    });

    attachListeners();
  }

  function openAddWaitlistPartyModal() {
    const sections = ['Indoor Main', 'Patio Terrace', 'Bar Counter', 'Any'];
    const content = `
      <form id="add-waitlist-form" class="space-y-3.5 text-left">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Guest / Party Name <span class="text-red-500">*</span></label>
          <input
            id="wl-guest-name"
            type="text"
            required
            placeholder="e.g. The Rodriguez Family"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Party Size (Guests)</label>
            <input
              id="wl-party-size"
              type="number"
              min="1"
              max="30"
              value="2"
              required
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Contact Phone</label>
            <input
              id="wl-phone"
              type="tel"
              placeholder="(555) 012-3456"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Seating Preference</label>
          <select
            id="wl-section"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
          >
            ${sections.map(s => `<option value="${s}">${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Special Requests / Notes</label>
          <textarea
            id="wl-notes"
            rows="2"
            placeholder="e.g. High chair needed, anniversary celebration"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
          ></textarea>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            id="cancel-add-waitlist-btn"
            class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Back
          </button>
          <button
            type="submit"
            class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer shadow-sm"
          >
            Add to Queue
          </button>
        </div>
      </form>
    `;

    openBoliModal({
      id: 'add-waitlist-modal',
      title: '🛎️ Add Party to Waitlist Queue',
      content,
      size: 'sm'
    });

    document.getElementById('cancel-add-waitlist-btn')?.addEventListener('click', () => {
      renderModal();
    });

    document.getElementById('add-waitlist-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const guestName = document.getElementById('wl-guest-name')?.value?.trim();
      const partySize = document.getElementById('wl-party-size')?.value;
      const phone = document.getElementById('wl-phone')?.value?.trim();
      const sectionPreference = document.getElementById('wl-section')?.value;
      const notes = document.getElementById('wl-notes')?.value?.trim();

      if (!guestName) {
        toast.error('Please enter a party or guest name');
        return;
      }

      store.addWaitlistParty({ guestName, partySize, phone, sectionPreference, notes });
      toast.success(`Added ${guestName} (Party of ${partySize}) to waitlist!`);
      activeView = 'WAITLIST';
      renderModal();
    });
  }

  function openAddReservationModal() {
    const timeSlots = [
      '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
      '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00'
    ];

    const content = `
      <form id="add-reservation-form" class="space-y-3.5 text-left">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Guest / Party Name <span class="text-red-500">*</span></label>
          <input
            id="res-guest-name"
            type="text"
            required
            placeholder="e.g. Dr. Catherine Morgan"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Contact Phone <span class="text-red-500">*</span></label>
            <input
              id="res-phone"
              type="tel"
              required
              placeholder="(555) 012-3456"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Email Address</label>
            <input
              id="res-email"
              type="email"
              placeholder="guest@example.com"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Date <span class="text-red-500">*</span></label>
            <input
              id="res-date"
              type="date"
              required
              value="${selectedResDate}"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
            />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Time Slot <span class="text-red-500">*</span></label>
            <select
              id="res-time"
              required
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white font-bold"
            >
              ${timeSlots.map(t => `<option value="${t}" ${t === '19:30' ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Party Size <span class="text-red-500">*</span></label>
            <input
              id="res-party-size"
              type="number"
              min="1"
              max="40"
              value="2"
              required
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Assigned Table</label>
            <select
              id="res-table-select"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white font-bold"
            >
              <option value="">Auto / Assign upon arrival</option>
              ${tables.map(t => `<option value="${t.id}">${t.name} (${t.capacity}p · ${t.section || 'General'})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Duration</label>
            <select
              id="res-duration"
              class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
            >
              <option value="60">60 Minutes (1 Hour)</option>
              <option value="90" selected>90 Minutes (1.5 Hours)</option>
              <option value="120">120 Minutes (2 Hours)</option>
              <option value="180">180 Minutes (3 Hours)</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3 p-3 bg-purple-50/40 border border-purple-200/60 rounded-2xl">
          <div>
            <label class="block text-xs font-bold text-purple-950 mb-1">Booking Deposit (${symbol})</label>
            <input
              id="res-deposit-amount"
              type="number"
              min="0"
              step="5"
              value="0"
              placeholder="0.00"
              class="w-full px-3 py-2 text-xs border border-purple-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none font-bold bg-white"
            />
          </div>
          <div class="flex items-center pt-5">
            <label class="flex items-center gap-2 text-xs font-bold text-purple-950 cursor-pointer">
              <input id="res-deposit-paid" type="checkbox" class="w-4 h-4 rounded text-purple-600 focus:ring-purple-500" />
              <span>Deposit Collected</span>
            </label>
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Special Occasion / Notes</label>
          <textarea
            id="res-notes"
            rows="2"
            placeholder="e.g. Window booth, birthday candles, high chair required"
            class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none"
          ></textarea>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            id="cancel-add-reservation-btn"
            class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Back
          </button>
          <button
            type="submit"
            class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-purple-600 hover:bg-purple-700 text-white transition cursor-pointer shadow-sm"
          >
            Confirm Reservation
          </button>
        </div>
      </form>
    `;

    openBoliModal({
      id: 'add-reservation-modal',
      title: '📅 Book Table Reservation',
      content,
      size: 'md'
    });

    document.getElementById('cancel-add-reservation-btn')?.addEventListener('click', () => {
      renderModal();
    });

    document.getElementById('add-reservation-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const guestName = document.getElementById('res-guest-name')?.value?.trim();
      const guestPhone = document.getElementById('res-phone')?.value?.trim();
      const guestEmail = document.getElementById('res-email')?.value?.trim();
      const reservationDate = document.getElementById('res-date')?.value;
      const startTime = document.getElementById('res-time')?.value;
      const partySize = Number(document.getElementById('res-party-size')?.value) || 2;
      const tableId = document.getElementById('res-table-select')?.value || null;
      const tableObj = tables.find(t => t.id === tableId);
      const tableName = tableObj ? tableObj.name : null;
      const durationMinutes = Number(document.getElementById('res-duration')?.value) || 90;
      const depositAmount = parseFloat(document.getElementById('res-deposit-amount')?.value) || 0;
      const depositPaid = document.getElementById('res-deposit-paid')?.checked || false;
      const notes = document.getElementById('res-notes')?.value?.trim();

      if (!guestName || !guestPhone) {
        toast.error('Please enter guest name and phone number');
        return;
      }

      store.addReservation({
        guestName,
        guestPhone,
        guestEmail,
        reservationDate,
        startTime,
        partySize,
        tableId,
        tableName,
        durationMinutes,
        depositAmount,
        depositPaid,
        notes,
        status: 'CONFIRMED'
      });

      selectedResDate = reservationDate;
      activeView = 'RESERVATIONS';
      toast.success(`Booked reservation for ${guestName} (Party of ${partySize})!`);
      renderModal();
    });
  }

  function openMoveTableModal(sourceTable, heldOrder) {
    const availableTables = tables.filter(t => {
      const s = getTableStatus(t);
      return s.status === 'AVAILABLE' && t.id !== sourceTable.id;
    });

    const content = `
      <div class="space-y-4 text-left">
        <div class="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-2xl">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-blue-950 text-sm">Transferring from: ${sourceTable.name}</span>
            <span class="text-xs font-bold text-blue-900">${heldOrder.items?.length || 0} items (${formatCurrency(heldOrder.total || 0, symbol)})</span>
          </div>
          <p class="text-[11px] text-blue-800 mt-1">Select an open destination table. The active tab and kitchen tickets will move to the selected table.</p>
        </div>

        ${availableTables.length === 0 ? `
          <div class="text-center py-6 text-slate-500 text-xs font-bold">
            ⚠️ No available tables to move to. All tables are currently occupied.
          </div>
        ` : `
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Destination Table <span class="text-red-500">*</span></label>
            <select
              id="move-dest-table-select"
              class="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
            >
              ${availableTables.map(t => `
                <option value="${t.id}">${t.name} (${t.capacity || 2} seats, ${t.section || 'General'})</option>
              `).join('')}
            </select>
          </div>
        `}

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            id="cancel-move-table-btn"
            class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>
          ${availableTables.length > 0 ? `
            <button
              type="button"
              id="confirm-move-table-btn"
              class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer shadow-sm"
            >
              Confirm Move
            </button>
          ` : ''}
        </div>
      </div>
    `;

    openBoliModal({
      id: 'move-table-modal',
      title: `🔀 Move Table Tab — ${sourceTable.name}`,
      content,
      size: 'sm'
    });

    document.getElementById('cancel-move-table-btn')?.addEventListener('click', () => {
      renderModal();
    });

    document.getElementById('confirm-move-table-btn')?.addEventListener('click', () => {
      const destId = document.getElementById('move-dest-table-select')?.value;
      const destTable = tables.find(t => t.id === destId);
      if (!destTable) return;

      holdOrders.moveTable(heldOrder.id || heldOrder.heldId, destTable.id, destTable.name);
      if (store.cart.tableId === sourceTable.id) {
        store.setCartTable(destTable.id, destTable.name);
      }
      toast.success(`Tab transferred from ${sourceTable.name} to ${destTable.name}!`);
      renderModal();
    });
  }

  function openMergeTableModal(sourceTable, heldOrder) {
    const otherOccupied = tables.filter(t => {
      if (t.id === sourceTable.id) return false;
      const s = getTableStatus(t);
      return s.status === 'OCCUPIED' && s.heldOrder;
    });

    const content = `
      <div class="space-y-4 text-left">
        <div class="p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-2xl">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-purple-950 text-sm">Merging: ${sourceTable.name}</span>
            <span class="text-xs font-bold text-purple-900">${heldOrder.items?.length || 0} items (${formatCurrency(heldOrder.total || 0, symbol)})</span>
          </div>
          <p class="text-[11px] text-purple-800 mt-1">Select the target table to merge into. All line items from ${sourceTable.name} will combine with the target check, and ${sourceTable.name} will become available.</p>
        </div>

        ${otherOccupied.length === 0 ? `
          <div class="text-center py-6 text-slate-500 text-xs font-bold">
            ⚠️ No other occupied tables found to merge with.
          </div>
        ` : `
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Target Table (Merge Into) <span class="text-red-500">*</span></label>
            <select
              id="merge-target-table-select"
              class="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none bg-white"
            >
              ${otherOccupied.map(t => {
                const s = getTableStatus(t);
                return `<option value="${t.id}">${t.name} (Has ${s.heldOrder?.items?.length || 0} items • ${formatCurrency(s.heldOrder?.total || 0, symbol)})</option>`;
              }).join('')}
            </select>
          </div>
        `}

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            id="cancel-merge-table-btn"
            class="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>
          ${otherOccupied.length > 0 ? `
            <button
              type="button"
              id="confirm-merge-table-btn"
              class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-purple-600 hover:bg-purple-700 text-white transition cursor-pointer shadow-sm"
            >
              Combine & Merge
            </button>
          ` : ''}
        </div>
      </div>
    `;

    openBoliModal({
      id: 'merge-table-modal',
      title: `🔗 Merge Tables — ${sourceTable.name}`,
      content,
      size: 'sm'
    });

    document.getElementById('cancel-merge-table-btn')?.addEventListener('click', () => {
      renderModal();
    });

    document.getElementById('confirm-merge-table-btn')?.addEventListener('click', () => {
      const targetId = document.getElementById('merge-target-table-select')?.value;
      const targetTable = tables.find(t => t.id === targetId);
      const targetInfo = targetTable ? getTableStatus(targetTable) : null;
      if (!targetTable || !targetInfo?.heldOrder) return;

      const merged = holdOrders.mergeTables(heldOrder.id || heldOrder.heldId, targetInfo.heldOrder.id || targetInfo.heldOrder.heldId);
      if (merged) {
        if (store.cart.tableId === sourceTable.id) {
          store.clearCartTable();
        }
        toast.success(`Merged ${sourceTable.name} into ${targetTable.name}! Total: ${formatCurrency(merged.total, symbol)}`);
      }
      renderModal();
    });
  }

  function attachListeners() {
    // Tab switching
    document.getElementById('modal-view-floor-btn')?.addEventListener('click', () => {
      activeView = 'FLOOR';
      renderModal();
    });

    document.getElementById('modal-view-waitlist-btn')?.addEventListener('click', () => {
      activeView = 'WAITLIST';
      renderModal();
    });

    document.getElementById('modal-view-reservations-btn')?.addEventListener('click', () => {
      activeView = 'RESERVATIONS';
      renderModal();
    });

    document.getElementById('add-waitlist-party-btn')?.addEventListener('click', () => {
      openAddWaitlistPartyModal();
    });

    document.getElementById('add-reservation-btn')?.addEventListener('click', () => {
      openAddReservationModal();
    });

    document.getElementById('res-empty-book-btn')?.addEventListener('click', () => {
      openAddReservationModal();
    });

    document.getElementById('res-today-btn')?.addEventListener('click', () => {
      selectedResDate = todayStr;
      renderModal();
    });

    document.getElementById('res-tomorrow-btn')?.addEventListener('click', () => {
      selectedResDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      renderModal();
    });

    document.getElementById('res-date-input')?.addEventListener('change', (e) => {
      selectedResDate = e.target.value;
      renderModal();
    });

    document.querySelectorAll('[data-res-status-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeResStatus = btn.getAttribute('data-res-status-filter');
        renderModal();
      });
    });

    // Seat reservation into cart
    document.querySelectorAll('[data-seat-res-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const resId = btn.getAttribute('data-seat-res-id');
        const res = (store.reservations || []).find(r => r.id === resId);
        if (!res) return;

        let tableId = res.tableId;
        let tableName = res.tableName;

        if (!tableId) {
          const openTable = tables.find(t => getTableStatus(t).status === 'AVAILABLE');
          if (openTable) {
            tableId = openTable.id;
            tableName = openTable.name;
          } else {
            toast.error('No free tables available right now. Please free up a table first.');
            return;
          }
        }

        store.seatReservation(res.id, tableId, tableName);
        store.setCartTable(tableId, tableName);
        store.setOrderType('DINE_IN');
        if (res.guestName) {
          store.cart.customerName = res.guestName;
        }

        toast.success(`Seated ${res.guestName} at ${tableName}!`);
        closeBoliModal();
        onSelect({ id: tableId, name: tableName });
        bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
      });
    });

    // Confirm SMS / WhatsApp formatted copy
    document.querySelectorAll('[data-confirm-sms-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const resId = btn.getAttribute('data-confirm-sms-id');
        const res = (store.reservations || []).find(r => r.id === resId);
        if (!res) return;

        const shopName = store.settings?.storeName || store.settings?.shopName || 'BoliFlow Bistro';
        const tblInfo = res.tableName ? ` (${res.tableName})` : '';
        const msg = `Hi ${res.guestName}! Your reservation at ${shopName} for ${res.partySize} guest(s) on ${res.reservationDate} at ${res.startTime}${tblInfo} is confirmed. We look forward to welcoming you!`;

        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(msg).then(() => {
            toast.success(`Reservation confirmation copied to clipboard!`);
          }).catch(() => {
            prompt('Copy Confirmation Message:', msg);
          });
        } else {
          prompt('Copy Confirmation Message:', msg);
        }
      });
    });

    // Cancel reservation
    document.querySelectorAll('[data-cancel-res-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const resId = btn.getAttribute('data-cancel-res-id');
        if (confirm('Cancel this table reservation?')) {
          store.cancelReservation(resId);
          toast.info('Reservation marked as cancelled');
          renderModal();
        }
      });
    });

    // Seat party dropdown
    document.querySelectorAll('[data-seat-party-select]').forEach(select => {
      select.addEventListener('change', (e) => {
        const tableId = e.target.value;
        if (!tableId) return;
        const partyId = select.getAttribute('data-seat-party-select');
        const table = tables.find(t => t.id === tableId);
        const party = (store.waitlist || []).find(p => p.id === partyId);

        if (!table) return;

        store.seatWaitlistParty(partyId, table.id, table.name);
        store.setCartTable(table.id, table.name);
        store.setOrderType('DINE_IN');
        if (party && party.guestName) {
          store.cart.customerName = party.guestName;
        }

        toast.success(`Seated ${party?.guestName || 'Party'} at ${table.name}!`);
        closeBoliModal();
        onSelect({ id: table.id, name: table.name });
        bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
      });
    });

    // Notify party button
    document.querySelectorAll('[data-notify-party-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const partyId = btn.getAttribute('data-notify-party-id');
        const p = store.updateWaitlistParty(partyId, { status: 'NOTIFIED' });
        toast.success(`Notified ${p?.guestName || 'Party'}: Table is ready!`);
        renderModal();
      });
    });

    // Cancel party button
    document.querySelectorAll('[data-cancel-party-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const partyId = btn.getAttribute('data-cancel-party-id');
        store.cancelWaitlistParty(partyId);
        toast.info('Party removed from waitlist');
        renderModal();
      });
    });

    // Clear current table
    document.getElementById('clear-table-btn')?.addEventListener('click', () => {
      store.clearCartTable();
      toast.info('Table unassigned');
      closeBoliModal();
      onSelect(null);
      bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
    });

    // Floor Submode Switcher Buttons
    document.getElementById('floor-mode-map-btn')?.addEventListener('click', () => {
      floorMode = 'MAP';
      renderModal();
    });

    document.getElementById('floor-mode-grid-btn')?.addEventListener('click', () => {
      floorMode = 'GRID';
      renderModal();
    });

    document.getElementById('floor-mode-designer-btn')?.addEventListener('click', () => {
      floorMode = 'DESIGNER';
      designerTables = JSON.parse(JSON.stringify(tables));
      if (!selectedDesignerTableId && designerTables.length > 0) {
        selectedDesignerTableId = designerTables[0].id;
      }
      renderModal();
    });

    // 1-Click Clean Table Button
    document.querySelectorAll('[data-mark-clean-table-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tableId = btn.getAttribute('data-mark-clean-table-id');
        const table = tables.find(t => t.id === tableId);
        store.markTableClean(tableId);
        toast.success(`Table ${table?.name || tableId} sanitized & marked clean!`);
        renderModal();
      });
    });

    // Designer Mode table click
    document.querySelectorAll('[data-designer-table-id]').forEach(el => {
      el.addEventListener('click', () => {
        selectedDesignerTableId = el.getAttribute('data-designer-table-id');
        renderModal();
      });
    });

    // Designer Mode Property Inputs
    const selTable = designerTables.find(t => t.id === selectedDesignerTableId);
    if (selTable) {
      document.getElementById('designer-prop-name')?.addEventListener('input', (e) => {
        selTable.name = e.target.value.trim() || selTable.name;
      });
      document.getElementById('designer-prop-section')?.addEventListener('input', (e) => {
        selTable.section = e.target.value.trim() || 'Indoor Main';
      });
      document.getElementById('designer-prop-shape')?.addEventListener('change', (e) => {
        selTable.shape = e.target.value;
        renderModal();
      });
      document.getElementById('designer-prop-capacity')?.addEventListener('input', (e) => {
        selTable.capacity = Number(e.target.value) || 2;
      });
      document.getElementById('designer-prop-x')?.addEventListener('input', (e) => {
        selTable.x = Number(e.target.value) || 0;
        renderModal();
      });
      document.getElementById('designer-prop-y')?.addEventListener('input', (e) => {
        selTable.y = Number(e.target.value) || 0;
        renderModal();
      });
      document.getElementById('designer-prop-w')?.addEventListener('input', (e) => {
        selTable.width = Number(e.target.value) || 80;
        renderModal();
      });
      document.getElementById('designer-prop-h')?.addEventListener('input', (e) => {
        selTable.height = Number(e.target.value) || 80;
        renderModal();
      });
      document.getElementById('designer-delete-table-btn')?.addEventListener('click', () => {
        if (designerTables.length <= 1) {
          toast.error('Dining room layout must contain at least 1 table');
          return;
        }
        designerTables = designerTables.filter(t => t.id !== selectedDesignerTableId);
        selectedDesignerTableId = designerTables[0]?.id || null;
        toast.info('Table deleted from designer layout');
        renderModal();
      });
    }

    // Designer Action Buttons
    document.getElementById('designer-add-table-btn')?.addEventListener('click', () => {
      const newNum = designerTables.length + 1;
      const newId = `T-${Date.now().toString().slice(-4)}`;
      designerTables.push({
        id: newId,
        name: `Table ${newNum}`,
        section: 'Indoor Main',
        capacity: 4,
        shape: 'SQUARE',
        x: 40 + (designerTables.length % 4) * 80,
        y: 40 + Math.floor(designerTables.length / 4) * 80,
        width: 85,
        height: 85,
        rotation: 0
      });
      selectedDesignerTableId = newId;
      toast.success(`Added new table to layout!`);
      renderModal();
    });

    document.getElementById('designer-reset-btn')?.addEventListener('click', () => {
      if (confirm('Reset floor plan layout to factory defaults?')) {
        designerTables = JSON.parse(JSON.stringify(DEFAULT_TABLES));
        selectedDesignerTableId = designerTables[0]?.id || null;
        toast.info('Layout reset to defaults');
        renderModal();
      }
    });

    document.getElementById('designer-save-btn')?.addEventListener('click', () => {
      store.updateSettings({ tables: designerTables });
      tables = getTablesList();
      floorMode = 'MAP';
      toast.success('Floor plan designer layout saved & published!');
      renderModal();
    });

    // Section filters
    document.querySelectorAll('[data-table-section]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSection = btn.getAttribute('data-table-section');
        renderModal();
      });
    });

    // Table click (in 2D Canvas Map & Grid)
    document.querySelectorAll('[data-table-id]').forEach(el => {
      el.addEventListener('click', () => {
        const tableId = el.getAttribute('data-table-id');
        const tableName = el.getAttribute('data-table-name');
        const tableStatus = el.getAttribute('data-table-status');

        if (tableStatus === 'DIRTY') {
          const cleanNow = confirm(`Table "${tableName}" is marked DIRTY (needs sanitizing / bussing).\n\nMark table clean and available now?`);
          if (cleanNow) {
            store.markTableClean(tableId);
            toast.success(`Table ${tableName} marked clean & vacant!`);
            renderModal();
          }
          return;
        }

        if (tableStatus === 'DINING' || tableStatus === 'OCCUPIED' || tableStatus === 'BILL_PRINTED') {
          // Recall held tab for this table
          const held = heldList.find(h => 
            h.tableId === tableId || 
            h.tableName === tableName || 
            (h.label && h.label.toLowerCase() === tableName.toLowerCase())
          );
          if (held) {
            const proceed = confirm(`Table "${tableName}" has a dining order tab with ${held.items?.length || 0} items (${symbol}${held.total || 0}). Recall tab into cart?`);
            if (proceed) {
              holdOrders.recallOrder(held.heldId || held.id);
              store.setCartTable(tableId, tableName);
              store.setOrderType('DINE_IN');
              toast.success(`Recalled tab for ${tableName}`);
              closeBoliModal();
              onSelect({ id: tableId, name: tableName });
              bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
              return;
            }
          }
        }

        // Assign to current cart
        store.setCartTable(tableId, tableName);
        store.setOrderType('DINE_IN');
        toast.success(`Table assigned: ${tableName}`);
        closeBoliModal();
        onSelect({ id: tableId, name: tableName });
        bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
      });
    });

    // Recall tab button
    document.querySelectorAll('[data-table-recall-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tableId = btn.getAttribute('data-table-recall-id');
        const table = tables.find(t => t.id === tableId);
        const held = heldList.find(h => 
          h.tableId === tableId || 
          h.tableName === table?.name || 
          (h.label && h.label.toLowerCase() === table?.name.toLowerCase())
        );
        if (held && table) {
          holdOrders.recallOrder(held.heldId || held.id);
          store.setCartTable(table.id, table.name);
          store.setOrderType('DINE_IN');
          toast.success(`Recalled tab for ${table.name}`);
          closeBoliModal();
          onSelect({ id: table.id, name: table.name });
          bus.emit(EVENTS.CART_UPDATED, { cart: store.cart });
        }
      });
    });

    // Move table button
    document.querySelectorAll('[data-table-move-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tableId = btn.getAttribute('data-table-move-id');
        const table = tables.find(t => t.id === tableId);
        const held = heldList.find(h => 
          h.tableId === tableId || 
          h.tableName === table?.name || 
          (h.label && h.label.toLowerCase() === table?.name.toLowerCase())
        );
        if (table && held) {
          openMoveTableModal(table, held);
        }
      });
    });

    // Merge tables button
    document.querySelectorAll('[data-table-merge-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tableId = btn.getAttribute('data-table-merge-id');
        const table = tables.find(t => t.id === tableId);
        const held = heldList.find(h => 
          h.tableId === tableId || 
          h.tableName === table?.name || 
          (h.label && h.label.toLowerCase() === table?.name.toLowerCase())
        );
        if (table && held) {
          openMergeTableModal(table, held);
        }
      });
    });

    // Fire Table Course button
    document.querySelectorAll('[data-fire-table-course]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const course = btn.getAttribute('data-fire-table-course');
        const orderId = btn.getAttribute('data-fire-order-id');
        const tableName = btn.getAttribute('data-fire-table-name') || 'Table';
        if (orderId && course) {
          store.fireCourse(orderId, course);
          toast.success(`🔥 Fired ${course} for ${tableName}!`);
          renderModal();
          attachListeners();
        }
      });
    });

    // QR Code button click
    document.querySelectorAll('[data-table-qr-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tableId = btn.getAttribute('data-table-qr-id');
        const table = tables.find(t => t.id === tableId);
        if (table) {
          openTableQrModal(table);
        }
      });
    });
  }

  renderModal();
}

export function openTableQrModal(table) {
  const shopName = store.settings?.storeName || 'BoliFlow Cafe';
  const baseUrl = window.location.href.split('?')[0].replace(/index\.html$/, '');
  const orderUrl = `${baseUrl}order.html?table=${encodeURIComponent(table.name)}&tableId=${encodeURIComponent(table.id)}`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(orderUrl)}`;

  const content = `
    <div class="space-y-4 text-center">
      <div class="p-6 bg-slate-50 border border-slate-200/80 rounded-3xl max-w-xs mx-auto">
        <div class="text-xs font-black uppercase tracking-wider text-orange-600 mb-2">Scan &amp; Order Dine-In</div>
        <img
          src="${qrImgUrl}"
          alt="QR Code for ${table.name}"
          class="w-52 h-52 mx-auto rounded-2xl border border-slate-200 shadow-md bg-white p-2"
        />
        <div class="mt-3">
          <div class="font-black text-slate-900 text-lg">${table.name}</div>
          <div class="text-xs font-semibold text-slate-500">${table.section || 'General Section'} • ${shopName}</div>
        </div>
      </div>

      <div class="space-y-2 text-left">
        <label class="block text-xs font-black uppercase text-slate-400">Direct Self-Ordering URL</label>
        <div class="flex items-center gap-2">
          <input
            id="table-qr-url-input"
            type="text"
            readonly
            value="${orderUrl}"
            class="flex-1 px-3 py-2 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none"
          />
          <button
            id="copy-table-qr-link-btn"
            type="button"
            class="px-3 py-2 text-xs font-extrabold bg-slate-900 hover:bg-black text-white rounded-xl transition cursor-pointer"
          >
            📋 Copy
          </button>
        </div>
        <p class="text-[11px] text-slate-400">Place this QR code on the table tent. Guests scan with their phone camera to open the menu and order directly to the kitchen.</p>
      </div>
    </div>
  `;

  const footer = `
    <div class="flex items-center justify-between w-full">
      <button id="close-qr-modal-btn" type="button" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer">
        Close
      </button>
      <button
        id="print-table-tent-btn"
        type="button"
        class="px-4 py-2 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-orange-500/20"
      >
        <span>🖨️</span>
        <span>Print Table Tent</span>
      </button>
    </div>
  `;

  openBoliModalWithFooter({
    id: 'table-qr-modal',
    title: `📱 Table QR Self-Ordering — ${table.name}`,
    content,
    footer,
    size: 'md'
  });

  document.getElementById('copy-table-qr-link-btn')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(orderUrl).then(() => {
      toast.success(`Copied self-ordering link for ${table.name}`);
    }).catch(() => {
      const input = document.getElementById('table-qr-url-input');
      input?.select();
      document.execCommand('copy');
      toast.success(`Copied link!`);
    });
  });

  document.getElementById('close-qr-modal-btn')?.addEventListener('click', () => {
    closeBoliModal();
  });

  document.getElementById('print-table-tent-btn')?.addEventListener('click', () => {
    const printWin = window.open('', '_blank', 'width=600,height=700');
    if (!printWin) {
      toast.error('Pop-up blocked. Please allow pop-ups to print table tent.');
      return;
    }
    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Table Tent — ${table.name}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; padding: 40px; margin: 0; }
          .card { border: 3px solid #f97316; border-radius: 24px; padding: 32px; max-width: 380px; margin: 0 auto; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
          h1 { margin: 0 0 4px 0; font-size: 26px; color: #0f172a; font-weight: 900; }
          .table-title { font-size: 32px; font-weight: 900; color: #ea580c; margin: 8px 0; }
          p { margin: 4px 0 16px 0; color: #64748b; font-size: 14px; }
          img { width: 220px; height: 220px; border-radius: 16px; margin: 12px 0; border: 1px solid #e2e8f0; padding: 8px; }
          .instructions { background: #fff7ed; border-radius: 12px; padding: 12px; font-size: 13px; font-weight: 700; color: #9a3412; margin-top: 16px; }
        </style>
      </head>
      <body>
        <div class="card">
          <h1>${shopName}</h1>
          <p>${table.section || 'Dine-In'}</p>
          <div class="table-title">${table.name}</div>
          <img src="${qrImgUrl}" alt="QR" />
          <div class="instructions">
            📱 Point your camera to scan &amp; order directly from your phone!
          </div>
        </div>
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  });
}
