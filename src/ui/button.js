// BoliFlow Design System — Button Component

import { btnClasses } from '../core/theme.js';

const variants = {
  primary: btnClasses.primary,
  secondary: btnClasses.secondary,
  danger: btnClasses.danger,
  ghost: btnClasses.ghost,
  icon: btnClasses.icon,
  iconDanger: btnClasses.iconDanger
};

/**
 * Renders a BoliButton.
 * @param {Object} opts
 * @param {string} opts.label - Button text
 * @param {string} opts.variant - primary | secondary | danger | ghost | icon | iconDanger
 * @param {string} [opts.icon] - SVG or emoji to prepend
 * @param {string} [opts.iconRight] - SVG or emoji to append
 * @param {boolean} [opts.disabled]
 * @param {boolean} [opts.loading] - Show spinner and disable while true
 * @param {string} [opts.id] - Element ID for event binding
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliButton({ label = '', variant = 'primary', icon = '', iconRight = '', disabled = false, loading = false, id = '', className = '' }) {
  const base = variants[variant] || variants.primary;
  const isDisabled = disabled || loading;
  const disabledClass = isDisabled ? 'opacity-60 cursor-not-allowed pointer-events-none' : '';
  const spinner = `
    <svg class="animate-spin h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
    </svg>`;
  return `
    <button 
      id="${id}" 
      class="${base} ${disabledClass} ${className}"
      ${isDisabled ? 'disabled' : ''}
      ${loading ? 'aria-busy="true"' : ''}
    >
      ${loading
        ? spinner
        : `${icon ? `<span>${icon}</span>` : ''}<span>${label}</span>${iconRight ? `<span>${iconRight}</span>` : ''}`}
    </button>
  `;
}

/**
 * Creates a BoliButton element in the DOM.
 */
export function createBoliButton(opts) {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = BoliButton(opts);
  return wrapper.firstElementChild;
}
