// BoliFlow POS — Staff Timeclock & Attendance Modal
// 4-Digit PIN Clock-In, Break, and Clock-Out management

import { store } from '../../../js/store.js';
import { api } from '../../../js/api-client.js';
import { toast } from '../../../js/toast.js';
import { modalClasses } from '../../core/theme.js';

export function openTimeclockModal() {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  let currentPin = '';
  let selectedUser = null;
  let activeStatus = null; // null | { isClockedIn, status, entry }
  let checkingStatus = false;

  function renderModal() {
    return `
      <div class="${modalClasses.overlay}">
        <div class="bg-white rounded-3xl p-6 max-w-sm w-full flex flex-col shadow-2xl animate-scale-up">
          <!-- Header -->
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-black text-lg shadow-inner">
                ⏱️
              </div>
              <div>
                <h3 class="font-extrabold text-sm text-slate-900">Staff Timeclock</h3>
                <p class="text-[11px] text-slate-400">Clock In, Take Break, or Clock Out</p>
              </div>
            </div>
            <button id="close-timeclock-btn" class="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition">✕</button>
          </div>

          <!-- Body -->
          <div class="py-4 space-y-4">
            ${selectedUser && activeStatus ? `
              <!-- USER STATUS CARD -->
              <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <div class="w-12 h-12 rounded-full bg-slate-900 text-white font-black text-base flex items-center justify-center mx-auto shadow-md">
                  ${selectedUser.name ? selectedUser.name.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <div class="font-black text-base text-slate-900">${selectedUser.name}</div>
                  <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">${selectedUser.role || 'Staff'}</div>
                </div>

                <div class="pt-2">
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                    activeStatus.status === 'ACTIVE' 
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                      : activeStatus.status === 'ON_BREAK'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-slate-200 text-slate-700'
                  }">
                    <span class="w-2 h-2 rounded-full ${activeStatus.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : activeStatus.status === 'ON_BREAK' ? 'bg-amber-500' : 'bg-slate-400'}"></span>
                    <span>${activeStatus.status === 'ACTIVE' ? 'Clocked In' : activeStatus.status === 'ON_BREAK' ? 'On Break' : 'Clocked Out'}</span>
                  </span>
                </div>

                ${activeStatus.entry ? `
                  <div class="text-[11px] text-slate-500 pt-1">
                    Clocked in at: <strong>${new Date(activeStatus.entry.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                    ${activeStatus.entry.breakMinutes > 0 ? ` · Break: ${activeStatus.entry.breakMinutes}m` : ''}
                  </div>
                ` : ''}
              </div>

              <!-- ACTION BUTTONS -->
              <div class="space-y-2">
                ${activeStatus.status === 'CLOCKED_OUT' ? `
                  <button id="action-clock-in-btn" class="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm transition shadow-lg shadow-emerald-600/25 cursor-pointer flex items-center justify-center gap-2">
                    <span>▶ Clock In Now</span>
                  </button>
                ` : activeStatus.status === 'ACTIVE' ? `
                  <div class="grid grid-cols-2 gap-2">
                    <button id="action-start-break-btn" class="h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs transition shadow-md shadow-amber-500/20 cursor-pointer flex items-center justify-center gap-1.5">
                      <span>⏸ Take Break</span>
                    </button>
                    <button id="action-clock-out-btn" class="h-12 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs transition shadow-md shadow-red-600/20 cursor-pointer flex items-center justify-center gap-1.5">
                      <span>⏹ Clock Out</span>
                    </button>
                  </div>
                ` : `
                  <!-- ON BREAK -->
                  <div class="space-y-2">
                    <button id="action-end-break-btn" class="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition shadow-md shadow-emerald-600/20 cursor-pointer flex items-center justify-center gap-1.5">
                      <span>▶ End Break (Resume Shift)</span>
                    </button>
                    <button id="action-clock-out-btn" class="w-full h-10 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition cursor-pointer">
                      <span>Clock Out Directly</span>
                    </button>
                  </div>
                `}

                <button id="switch-timeclock-pin-btn" class="w-full py-2 text-xs font-bold text-slate-400 hover:text-slate-600 transition">
                  ← Switch Employee PIN
                </button>
              </div>
            ` : `
              <!-- PIN ENTRY NUMPAD -->
              <div class="text-center">
                <div class="text-xs font-bold text-slate-500 mb-2">Enter your 4-digit staff PIN</div>
                
                <!-- PIN dots -->
                <div class="flex justify-center gap-3 my-3">
                  ${[0, 1, 2, 3].map(i => `
                    <div class="w-4 h-4 rounded-full border-2 transition-all ${currentPin.length > i ? 'bg-orange-500 border-orange-500 scale-110' : 'border-slate-300'}"></div>
                  `).join('')}
                </div>
              </div>

              <!-- Keypad -->
              <div class="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
                ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `
                  <button type="button" data-tc-key="${n}" class="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-orange-100 active:text-orange-600 font-extrabold text-base text-slate-800 transition cursor-pointer flex items-center justify-center">
                    ${n}
                  </button>
                `).join('')}
                <button type="button" data-tc-key="clear" class="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 font-bold text-xs transition cursor-pointer flex items-center justify-center">
                  C
                </button>
                <button type="button" data-tc-key="0" class="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-orange-100 active:text-orange-600 font-extrabold text-base text-slate-800 transition cursor-pointer flex items-center justify-center">
                  0
                </button>
                <button type="button" data-tc-key="backspace" class="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 font-bold text-xs transition cursor-pointer flex items-center justify-center">
                  ⌫
                </button>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    modalContainer.innerHTML = renderModal();
    attachListeners();
  }

  async function checkPinStatus(pin) {
    if (checkingStatus) return;
    checkingStatus = true;

    try {
      if (api.getToken() && api.isOnline()) {
        const res = await api.getTimeclockStatus(pin);
        selectedUser = res.user;
        activeStatus = {
          isClockedIn: res.isClockedIn,
          status: res.status,
          entry: res.entry,
        };
      } else {
        // Offline simulation / local user check
        const localUsers = store.lsLoad('boliflow_users', []);
        const matched = localUsers.find(u => u.pin === pin) || { id: 'local-user', name: 'Cashier Staff', role: 'CASHIER' };
        selectedUser = matched;
        const localShift = store.lsLoad(`timeclock_${matched.id}`, null);
        activeStatus = localShift || { isClockedIn: false, status: 'CLOCKED_OUT', entry: null };
      }
      render();
    } catch (err) {
      toast.error('Invalid PIN or employee not found.');
      currentPin = '';
      render();
    } finally {
      checkingStatus = false;
    }
  }

  function attachListeners() {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-timeclock-btn')?.addEventListener('click', closeModal);

    // Switch employee PIN
    document.getElementById('switch-timeclock-pin-btn')?.addEventListener('click', () => {
      selectedUser = null;
      activeStatus = null;
      currentPin = '';
      render();
    });

    // Keypad numbers
    document.querySelectorAll('[data-tc-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-tc-key');
        if (key === 'clear') {
          currentPin = '';
          render();
        } else if (key === 'backspace') {
          currentPin = currentPin.slice(0, -1);
          render();
        } else if (currentPin.length < 4) {
          currentPin += key;
          render();
          if (currentPin.length === 4) {
            checkPinStatus(currentPin);
          }
        }
      });
    });

    // Clock In Action
    document.getElementById('action-clock-in-btn')?.addEventListener('click', async () => {
      try {
        if (api.getToken() && api.isOnline()) {
          const res = await api.timeclockClockIn(currentPin);
          activeStatus = { isClockedIn: true, status: 'ACTIVE', entry: res.entry };
        } else {
          const localEntry = {
            id: `tc_${Date.now()}`,
            userId: selectedUser.id,
            clockIn: new Date().toISOString(),
            status: 'ACTIVE',
            breakMinutes: 0,
          };
          store.lsSave(`timeclock_${selectedUser.id}`, { isClockedIn: true, status: 'ACTIVE', entry: localEntry });
          activeStatus = { isClockedIn: true, status: 'ACTIVE', entry: localEntry };
        }
        toast.success(`Welcome, ${selectedUser.name}! Clocked in.`);
        closeModal();
      } catch (err) {
        toast.error('Clock-in failed: ' + err.message);
      }
    });

    // Start Break Action
    document.getElementById('action-start-break-btn')?.addEventListener('click', async () => {
      try {
        if (api.getToken() && api.isOnline()) {
          const res = await api.timeclockBreak(currentPin, 'START');
          activeStatus = { isClockedIn: true, status: 'ON_BREAK', entry: res.entry };
        } else {
          activeStatus.status = 'ON_BREAK';
          store.lsSave(`timeclock_${selectedUser.id}`, activeStatus);
        }
        toast.info(`${selectedUser.name} is now on break.`);
        render();
      } catch (err) {
        toast.error('Break start failed: ' + err.message);
      }
    });

    // End Break Action
    document.getElementById('action-end-break-btn')?.addEventListener('click', async () => {
      try {
        if (api.getToken() && api.isOnline()) {
          const res = await api.timeclockBreak(currentPin, 'END');
          activeStatus = { isClockedIn: true, status: 'ACTIVE', entry: res.entry };
        } else {
          activeStatus.status = 'ACTIVE';
          activeStatus.entry.breakMinutes = (activeStatus.entry.breakMinutes || 0) + 15;
          store.lsSave(`timeclock_${selectedUser.id}`, activeStatus);
        }
        toast.success(`${selectedUser.name} resumed shift.`);
        render();
      } catch (err) {
        toast.error('End break failed: ' + err.message);
      }
    });

    // Clock Out Action
    document.getElementById('action-clock-out-btn')?.addEventListener('click', async () => {
      try {
        let workedHours = 0;
        if (api.getToken() && api.isOnline()) {
          const res = await api.timeclockClockOut(currentPin);
          workedHours = res.workedHours || 0;
        } else {
          const clockInTime = new Date(activeStatus.entry.clockIn).getTime();
          const elapsed = (Date.now() - clockInTime) / 3600000;
          workedHours = Math.round(elapsed * 100) / 100;
          store.lsSave(`timeclock_${selectedUser.id}`, { isClockedIn: false, status: 'CLOCKED_OUT', entry: null });
        }
        toast.success(`Goodbye ${selectedUser.name}! Clocked out (${workedHours}h shift).`);
        closeModal();
      } catch (err) {
        toast.error('Clock out failed: ' + err.message);
      }
    });
  }

  render();
}
