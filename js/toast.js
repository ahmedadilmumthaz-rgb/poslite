// BoliFlow POS — Toast Notification System
// Non-blocking notifications for errors, success, sync status

class ToastManager {
  constructor() {
    this.toasts = [];
    this.container = null;
  }

  _ensureContainer() {
    if (this.container) return;
    this.container = document.createElement('div');
    this.container.id = 'toast-container';
    this.container.className = 'fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none';
    document.body.appendChild(this.container);
  }

  show(message, type = 'info', duration = 4000) {
    this._ensureContainer();

    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const colors = {
      success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
      error:   'bg-red-50 border-red-200 text-red-800',
      warning: 'bg-amber-50 border-amber-200 text-amber-800',
      info:    'bg-slate-50 border-slate-200 text-slate-700',
      sync:    'bg-blue-50 border-blue-200 text-blue-700',
    };
    const icons = {
      success: `<svg class="w-4 h-4 text-emerald-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`,
      error:   `<svg class="w-4 h-4 text-red-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>`,
      warning: `<svg class="w-4 h-4 text-amber-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>`,
      info:    `<svg class="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`,
      sync:    `<svg class="w-4 h-4 text-blue-500 shrink-0 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/></svg>`,
    };

    const el = document.createElement('div');
    el.id = id;
    el.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-lg shadow-black/5 animate-slide-down max-w-sm ${colors[type] || colors.info}`;
    el.innerHTML = `
      ${icons[type] || icons.info}
      <span class="text-sm font-semibold leading-snug flex-1">${message}</span>
      <button class="shrink-0 w-5 h-5 rounded-full hover:bg-black/5 flex items-center justify-center text-current opacity-50 hover:opacity-100 transition" onclick="this.closest('.animate-slide-down')?.remove()">✕</button>
    `;
    el.style.animation = 'slide-down 0.3s ease-out';
    this.container.appendChild(el);

    if (duration > 0) {
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(16px)';
        el.style.transition = 'all 0.25s ease-in';
        setTimeout(() => el.remove(), 300);
      }, duration);
    }

    return id;
  }

  success(msg, dur) { return this.show(msg, 'success', dur); }
  error(msg, dur)   { return this.show(msg, 'error', dur || 6000); }
  warning(msg, dur) { return this.show(msg, 'warning', dur); }
  info(msg, dur)    { return this.show(msg, 'info', dur); }
  sync(msg)         { return this.show(msg, 'sync', 8000); }
}

export const toast = new ToastManager();
