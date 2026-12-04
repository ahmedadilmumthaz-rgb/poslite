// BoliFlow POS — Fast 4-Digit PIN Cashier Switch Module
// Rapid counter switching between cashiers, baristas, and managers with numeric PIN pad

import { auth } from '../../core/auth.js';
import { api } from '../../../js/api-client.js';
import { store } from '../../../js/store.js';
import { toast } from '../../../js/toast.js';
import { soundEffects } from '../../../js/utils/scanner.js';
import { shiftManager } from './opening-float.js';
import { openBoliModal, closeBoliModal } from '../../ui/modal.js';
import { openTimeclockModal } from './timeclock-modal.js';

let enteredPin = '';
let targetUserId = null;
let teamMembers = [];

export async function openPinSwitchModal() {
  enteredPin = '';
  targetUserId = null;

  // Load team users (online from API, or from cached localStorage)
  try {
    if (api.isOnline() && api.getToken()) {
      teamMembers = await api.getUsers();
      localStorage.setItem('boliflow_team_users', JSON.stringify(teamMembers));
    } else {
      teamMembers = JSON.parse(localStorage.getItem('boliflow_team_users') || '[]');
    }
  } catch (err) {
    teamMembers = JSON.parse(localStorage.getItem('boliflow_team_users') || '[]');
  }

  const currentUser = auth.getCurrentUser();
  const activeMembers = teamMembers.filter(u => u.active !== false);

  const renderModalHtml = () => {
    const dotsHtml = [0, 1, 2, 3].map(i => {
      const isFilled = i < enteredPin.length;
      return `
        <div class="w-4 h-4 rounded-full border-2 transition-all duration-150 ${
          isFilled 
            ? 'bg-orange-500 border-orange-500 scale-110 shadow-sm shadow-orange-500/40' 
            : 'border-slate-300 bg-white'
        }"></div>
      `;
    }).join('');

    return `
      <div class="space-y-4 max-w-sm mx-auto text-center">
        <!-- CURRENT USER / HEADER -->
        <div class="pt-1">
          <div class="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center font-black text-xl mx-auto shadow-sm">
            🔒
          </div>
          <h3 class="text-lg font-black text-slate-900 mt-2">Switch Cashier / Unlock Register</h3>
          <p class="text-xs text-slate-400 mt-0.5">Enter 4-digit PIN to switch staff on this counter</p>
        </div>

        <!-- QUICK CASHIER AVATAR CHIPS (If team members exist) -->
        ${activeMembers.length > 0 ? `
          <div class="flex items-center justify-center gap-2 overflow-x-auto py-1">
            ${activeMembers.map(u => `
              <button 
                type="button"
                data-select-user-id="${u.id}"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  targetUserId === u.id 
                    ? 'border-orange-500 bg-orange-50 text-orange-700 shadow-sm' 
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }"
              >
                <span class="w-5 h-5 rounded-full bg-slate-200 text-[10px] font-black flex items-center justify-center">
                  ${(u.name || 'U')[0].toUpperCase()}
                </span>
                <span class="truncate max-w-[80px]">${u.name || 'Cashier'}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}

        <!-- PIN DOTS DISPLAY -->
        <div id="pin-dots-container" class="flex items-center justify-center gap-3 py-3">
          ${dotsHtml}
        </div>

        <!-- NUMERIC KEYPAD (3x4) -->
        <div class="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => `
            <button 
              type="button"
              data-pin-key="${num}"
              class="h-14 rounded-2xl bg-slate-100 hover:bg-orange-50 active:bg-orange-100 border border-slate-200/80 text-xl font-black text-slate-800 transition active:scale-95 flex items-center justify-center cursor-pointer shadow-sm select-none"
            >
              ${num}
            </button>
          `).join('')}
          <button 
            type="button"
            data-pin-action="clear"
            class="h-14 rounded-2xl bg-slate-50 hover:bg-slate-200 active:bg-slate-300 border border-slate-200/60 text-xs font-extrabold text-slate-500 transition active:scale-95 flex items-center justify-center cursor-pointer select-none"
          >
            Clear
          </button>
          <button 
            type="button"
            data-pin-key="0"
            class="h-14 rounded-2xl bg-slate-100 hover:bg-orange-50 active:bg-orange-100 border border-slate-200/80 text-xl font-black text-slate-800 transition active:scale-95 flex items-center justify-center cursor-pointer shadow-sm select-none"
          >
            0
          </button>
          <button 
            type="button"
            data-pin-action="backspace"
            class="h-14 rounded-2xl bg-slate-50 hover:bg-slate-200 active:bg-slate-300 border border-slate-200/60 text-lg font-black text-slate-600 transition active:scale-95 flex items-center justify-center cursor-pointer select-none"
          >
            ⌫
          </button>
        </div>

        <div id="pin-error-msg" class="text-xs font-bold text-red-500 hidden pt-1">
          Incorrect PIN. Please try again.
        </div>

        <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <button id="open-timeclock-from-pin-btn" type="button" class="text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1 cursor-pointer">
            <span>⏱️ Staff Timeclock</span>
          </button>
          <button id="cancel-pin-modal-btn" type="button" class="text-slate-400 hover:text-slate-600 font-bold cursor-pointer">
            Cancel
          </button>
        </div>
      </div>
    `;
  };

  openBoliModal({
    id: 'pin-switch-modal',
    title: 'Cashier PIN Lock',
    content: renderModalHtml(),
    size: 'sm'
  });

  const updateDots = () => {
    const dotsContainer = document.getElementById('pin-dots-container');
    if (dotsContainer) {
      dotsContainer.innerHTML = [0, 1, 2, 3].map(i => {
        const isFilled = i < enteredPin.length;
        return `
          <div class="w-4 h-4 rounded-full border-2 transition-all duration-150 ${
            isFilled 
              ? 'bg-orange-500 border-orange-500 scale-110 shadow-sm shadow-orange-500/40' 
              : 'border-slate-300 bg-white'
          }"></div>
        `;
      }).join('');
    }
  };

  const handleDigit = async (digit) => {
    if (enteredPin.length >= 4) return;
    enteredPin += digit;
    updateDots();

    if (enteredPin.length === 4) {
      const pinToVerify = enteredPin;
      try {
        const switchedUser = await auth.switchWithPin(pinToVerify, targetUserId);
        soundEffects.scanSuccess();
        toast.success(`Active cashier: ${switchedUser.name || 'Cashier'} (${switchedUser.role})`);

        // Update shift cashier name if shift is active
        if (shiftManager.isShiftOpen() && shiftManager.currentShift) {
          shiftManager.currentShift.cashierName = switchedUser.name || 'Cashier';
          shiftManager.save();
        }

        closeBoliModal();
      } catch (err) {
        soundEffects.scanError();
        const errEl = document.getElementById('pin-error-msg');
        if (errEl) {
          errEl.textContent = err.message || 'Incorrect PIN. Try again.';
          errEl.classList.remove('hidden');
        }
        const dots = document.getElementById('pin-dots-container');
        dots?.classList.add('animate-shake');
        setTimeout(() => {
          dots?.classList.remove('animate-shake');
          enteredPin = '';
          updateDots();
        }, 500);
      }
    }
  };

  const wireListeners = () => {
    const modalEl = document.getElementById('pin-switch-modal');
    if (!modalEl) return;

    // Keypad numbers
    modalEl.querySelectorAll('[data-pin-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        handleDigit(btn.getAttribute('data-pin-key'));
      });
    });

    // Clear
    modalEl.querySelector('[data-pin-action="clear"]')?.addEventListener('click', () => {
      enteredPin = '';
      updateDots();
      document.getElementById('pin-error-msg')?.classList.add('hidden');
    });

    // Backspace
    modalEl.querySelector('[data-pin-action="backspace"]')?.addEventListener('click', () => {
      if (enteredPin.length > 0) {
        enteredPin = enteredPin.slice(0, -1);
        updateDots();
        document.getElementById('pin-error-msg')?.classList.add('hidden');
      }
    });

    // Target cashier avatar selection
    modalEl.querySelectorAll('[data-select-user-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-select-user-id');
        targetUserId = targetUserId === uid ? null : uid;
        modalEl.querySelectorAll('[data-select-user-id]').forEach(b => {
          const isSelected = b.getAttribute('data-select-user-id') === targetUserId;
          b.className = `px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
            isSelected 
              ? 'border-orange-500 bg-orange-50 text-orange-700 shadow-sm' 
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`;
        });
      });
    });

    // Timeclock launcher from PIN screen
    document.getElementById('open-timeclock-from-pin-btn')?.addEventListener('click', () => {
      closeBoliModal();
      openTimeclockModal();
    });

    document.getElementById('cancel-pin-modal-btn')?.addEventListener('click', closeBoliModal);

    // Physical keyboard input handler
    const keyHandler = (e) => {
      if (!document.getElementById('pin-switch-modal')) {
        window.removeEventListener('keydown', keyHandler);
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        if (enteredPin.length > 0) {
          enteredPin = enteredPin.slice(0, -1);
          updateDots();
        }
      } else if (e.key === 'Escape') {
        closeBoliModal();
        window.removeEventListener('keydown', keyHandler);
      }
    };
    window.addEventListener('keydown', keyHandler);
  };

  setTimeout(wireListeners, 50);
}
