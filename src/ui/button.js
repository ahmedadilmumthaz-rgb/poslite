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
 * @param {string} [opts.id] - Element ID for event binding
 * @param {string} [opts.className] - Additional classes
 * @returns {string} HTML string
 */
export function BoliButton({ label = '', variant = 'primary', icon = '', iconRight = '', disabled = false, id = '', className = '' }) {
  const base = variants[variant] || variants.primary;
  const disabledClass = disabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : '';
  return `
    <button 
      id="${id}" 
      class="${base} ${disabledClass} ${className}"
      ${disabled ? 'disabled' : ''}
    >
      ${icon ? `<span>${icon}</span>` : ''}
      <span>${label}</span>
      ${iconRight ? `<span>${iconRight}</span>` : ''}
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
