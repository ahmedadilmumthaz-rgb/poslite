// BoliFlow — Application Entry Point
// Initializes the BoliFlow Design System and boots the application.

import { theme } from './core/theme.js';
import { bus, EVENTS } from './core/events.js';
import { router } from './core/router.js';
import { shiftManager, openOpeningFloatModal } from './modules/pos/index.js';

// Expose theme globally for Tailwind CDN usage
window.BoliFlow = {
  theme,
  bus,
  router,
  shiftManager,
  version: '2.0.0',
  name: 'BoliFlow POS Lite'
};

// Check if a shift is open on startup
document.addEventListener('DOMContentLoaded', () => {
  console.log(`%c✨ BoliFlow POS Lite v${window.BoliFlow.version}`, 'color: #f97316; font-weight: bold; font-size: 14px;');
  
  if (!shiftManager.isShiftOpen()) {
    // Prompt to start shift on first load
    setTimeout(() => {
      openOpeningFloatModal({
        symbol: '$',
        onStart: (shift) => {
          console.log('Shift started:', shift);
        }
      });
    }, 500);
  }
});
