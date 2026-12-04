// BoliFlow Design System — Modal Component

import { modalClasses, modalSizes } from '../core/theme.js';

/**
 * Renders a BoliModal shell into #modal-container and wires close behavior.
 * @param {Object} opts
 * @param {string} [opts.id] - Modal ID for targeting
 * @param {string} [opts.title] - Modal title
 * @param {string} [opts.content] - Inner HTML
 * @param {string} [opts.footer] - Optional footer HTML
 * @param {string} [opts.size] - sm | md | lg | xl
 * @param {Function} [opts.onClose] - Callback when closed
 * @returns {void}
 */
function renderBoliModal({ id = 'boli-modal', title = '', content = '', footer = '', size = 'md', onClose = null }) {
  const container = document.getElementById('modal-container');
  if (!container) return;

  const sizeClass = modalSizes[size] || modalSizes.md;

  container.innerHTML = `
    <div id="${id}" class="${modalClasses.overlay}">
      <div class="${modalClasses.panel} ${sizeClass}">
        <!-- Header -->
        <div class="${modalClasses.header}">
          <h3 class="${modalClasses.title}">${title}</h3>
          <button id="${id}-close" class="${modalClasses.close}">✕</button>
        </div>
        <!-- Body -->
        <div class="${modalClasses.body}">
          ${content}
        </div>
        <!-- Footer -->
        ${footer ? `
          <div class="${modalClasses.footer}">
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
 * Opens a BoliModal.
 * @param {Object} opts
 * @param {string} opts.id - Modal ID for targeting
 * @param {string} opts.title - Modal title
 * @param {string} opts.content - Inner HTML
 * @param {string} [opts.size] - sm | md | lg | xl
 * @param {Function} [opts.onClose] - Callback when closed
 * @returns {void}
 */
export function openBoliModal(opts) {
  renderBoliModal({ ...opts, footer: '' });
}

/**
 * Opens a BoliModal with footer actions.
 * @param {Object} opts
 * @param {string} opts.id - Modal ID for targeting
 * @param {string} opts.title - Modal title
 * @param {string} opts.content - Inner HTML
 * @param {string} [opts.footer] - Footer HTML
 * @param {string} [opts.size] - sm | md | lg | xl
 * @param {Function} [opts.onClose] - Callback when closed
 * @returns {void}
 */
export function openBoliModalWithFooter(opts) {
  renderBoliModal(opts);
}

/**
 * Closes the current BoliModal.
 */
export function closeBoliModal() {
  const container = document.getElementById('modal-container');
  if (container) container.innerHTML = '';
}