// BoliFlow POS — Opening Float Module
// Records the opening cash amount at the start of a shift.
// Uses BoliDesign System components.

import { Persistence, STORAGE_KEYS } from '../../core/persistence.js';
import { bus, EVENTS } from '../../core/events.js';
import { BoliInput } from '../../ui/input.js';
import { BoliButton } from '../../ui/button.js';
import { BoliCard } from '../../ui/card.js';
import { openBoliModalWithFooter, closeBoliModal } from '../../ui/modal.js';

const shiftPersistence = new Persistence(STORAGE_KEYS.SHIFTS);

class ShiftManager {
  constructor() {
    this.shifts = shiftPersistence.load([]);
    this.currentShift = this.getCurrentShift();
  }

  startShift({ openingFloat = 0, cashierName = 'Cashier', counterName = 'Register 01' }) {
    if (this.currentShift && this.currentShift.status === 'OPEN') {
      console.warn('A shift is already open. Close it first.');
      return null;
    }

    const shift = {
      id: `SHIFT-${Date.now().toString(36).toUpperCase()}`,
      cashierName,
      counterName,
      openingFloat,
      status: 'OPEN',
      startedAt: new Date().toISOString(),
      closedAt: null,
      closingFloat: null,
      variance: null,
      notes: '',
      salesSummary: null
    };

    this.shifts.unshift(shift);
    this.currentShift = shift;
    this.save();
    bus.emit(EVENTS.SHIFT_STARTED, { shift });
    return shift;
  }

  closeShift({ closingFloat = 0, notes = '', salesSummary = null }) {
    if (!this.currentShift || this.currentShift.status !== 'OPEN') return null;

    this.currentShift.status = 'CLOSED';
    this.currentShift.closedAt = new Date().toISOString();
    this.currentShift.closingFloat = closingFloat;
    this.currentShift.variance = Math.round((closingFloat - this.currentShift.openingFloat) * 100) / 100;
    this.currentShift.notes = notes;
    this.currentShift.salesSummary = salesSummary;
    this.currentShift = null;

    this.save();
    bus.emit(EVENTS.SHIFT_ENDED, { shift: this.shifts[0] });
    return this.shifts[0];
  }

  getCurrentShift() {
    return this.shifts.find(s => s.status === 'OPEN') || null;
  }

  isShiftOpen() {
    return this.currentShift !== null;
  }

  getShifts() {
    return [...this.shifts];
  }

  getShiftHistory() {
    return this.shifts.filter(s => s.status === 'CLOSED');
  }

  save() {
    shiftPersistence.save(this.shifts);
  }
}

export const shiftManager = new ShiftManager();

/**
 * Renders the Opening Float modal using BoliDesign components.
 */
export function openOpeningFloatModal({ symbol = '$', onStart = null }) {
  const content = `
    <div class="space-y-4">
      ${BoliInput({ id: 'cashier-name-input', label: 'Cashier Name', value: 'Cashier' })}
      ${BoliInput({ id: 'counter-name-input', label: 'Counter / Register', value: 'Express Register 01' })}

      ${BoliCard({
        className: 'p-4 bg-emerald-50/50 border-emerald-100 space-y-3',
        content: `
          <label class="block text-xs font-extrabold text-emerald-900 uppercase tracking-wider">
            Opening Cash Float
          </label>
          <div class="flex items-center gap-2">
            <span class="text-xl font-extrabold text-slate-500 pl-2">${symbol}</span>
            ${BoliInput({ id: 'opening-float-input', label: '', value: '5000', type: 'number', className: 'flex-1 text-lg font-extrabold' })}
          </div>
          <p class="text-[11px] text-emerald-700 font-medium">Required for accurate Z-report and cash drawer reconciliation</p>
        `
      })}
    </div>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-float-btn', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'start-shift-btn', label: 'Start Shift →', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'opening-float-modal',
    title: 'Start Shift',
    content,
    footer,
    size: 'md'
  });

  setTimeout(() => {
    document.getElementById('cancel-float-btn')?.addEventListener('click', closeBoliModal);

    document.getElementById('start-shift-btn')?.addEventListener('click', () => {
      const cashierName = document.getElementById('cashier-name-input')?.value || 'Cashier';
      const counterName = document.getElementById('counter-name-input')?.value || 'Register 01';
      const openingFloat = parseFloat(document.getElementById('opening-float-input')?.value) || 0;

      const shift = shiftManager.startShift({ openingFloat, cashierName, counterName });
      if (shift) {
        closeBoliModal();
        if (onStart) onStart(shift);
      }
    });
  }, 0);
}
