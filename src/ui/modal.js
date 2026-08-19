// BoliFlow Design System — Modal Component

/**
 * Opens a BoliModal.
 * @param {Object} opts
 * @param {string} opts.id - Modal ID for targeting
 * @param {string} opts.title - Modal title
 * @param {string} opts.content - Inner HTML
 * @param {string} [opts.size] - sm | md | lg
 * @param {Function} [opts.onClose] - Callback when closed
 * @returns {void}
 */
export function openBoliModal({ id = 'boli-modal', title = '', content = '', size = 'md', onClose = null }) {
  const container = document.getElementById('modal-container');
  if (!container) return;

  const sizeClass = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl'
  }[size] || 'max-w-lg';

  container.innerHTML = `
    <div id="${id}" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div class="bg-white rounded-3xl ${sizeClass} w-full shadow-2xl animate-scale-up border border-slate-100 max-h-[90vh] flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-5 border-b border-slate-100 shrink-0">
          <h3 class="text-xl font-extrabold text-slate-900">${title}</h3>
          <button id="${id}-close" class="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center transition">✕</button>
        </div>
        <!-- Body -->
        <div class="px-6 py-5 overflow-y-auto flex-1">
          ${content}
        </div>
      </div>
    </div>
  `;

  const closeModal = () => {
    container.innerHTML = '';
    if (onClose) onClose();
  };

  document.getElementById(`${id}-close`)?.addEventListener('click', closeModal);
  container.querySelector(`#${id}`)?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

/**
 * Opens a BoliModal with footer actions.
 */
export function openBoliModalWithFooter({ id = 'boli-modal', title = '', content = '', footer = '', size = 'md', onClose = null }) {
  const container = document.getElementById('modal-container');
  if (!container) return;

  const sizeClass = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl'
  }[size] || 'max-w-lg';

  container.innerHTML = `
    <div id="${id}" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div class="bg-white rounded-3xl ${sizeClass} w-full shadow-2xl animate-scale-up border border-slate-100 max-h-[90vh] flex flex-col">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-5 border-b border-slate-100 shrink-0">
          <h3 class="text-xl font-extrabold text-slate-900">${title}</h3>
          <button id="${id}-close" class="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center transition">✕</button>
        </div>
        <!-- Body -->
        <div class="px-6 py-5 overflow-y-auto flex-1">
          ${content}
        </div>
        <!-- Footer -->
        ${footer ? `
          <div class="px-6 py-4 border-t border-slate-100 shrink-0">
            ${footer}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const closeModal = () => {
    container.innerHTML = '';
    if (onClose) onClose();
  };

  document.getElementById(`${id}-close`)?.addEventListener('click', closeModal);
  container.querySelector(`#${id}`)?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

/**
 * Closes the current BoliModal.
 */
export function closeBoliModal() {
  const container = document.getElementById('modal-container');
  if (container) container.innerHTML = '';
}
