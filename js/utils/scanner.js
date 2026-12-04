// BoliFlow POS — Hardware Barcode Scanner & Audio Chime Engine
// Detects rapid keystrokes from USB / Bluetooth HID barcode scanners
// Synthesizes instant POS audio chimes using the Web Audio API

import { store } from '../store.js';
import { toast } from '../toast.js';
import { formatCurrency } from './formatters.js';
import { openBoliModal, closeBoliModal } from '../../src/ui/modal.js';
import { BoliInput } from '../../src/ui/input.js';
import { BoliButton } from '../../src/ui/button.js';

// ── Web Audio API Chime Synthesizer ──────────────────────────────────────────

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export const soundEffects = {
  // Two-tone high chime (880Hz -> 1320Hz)
  scanSuccess() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      gain1.gain.setValueAtTime(0.15, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.08);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1320, now + 0.08);
      gain2.gain.setValueAtTime(0.18, now + 0.08);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.18);
    } catch (e) {
      console.warn('[Audio] Could not play scan sound:', e);
    }
  },

  // Low buzz for unrecognized barcodes or errors (220Hz saw)
  scanError() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(180, now + 0.1);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {}
  },

  // Mechanical click chime for cash drawer kick
  drawerKick() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.15);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch (e) {}
  },

  // Resonant 2-tone kitchen service order bell (587Hz D5 -> 880Hz A5)
  kitchenBell() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.25, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.12);
      gain2.gain.setValueAtTime(0.3, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.6);
    } catch (e) {}
  },

  // Urgent 3-tone escalating alert for VIP / Rush orders (784Hz -> 1046Hz -> 1318Hz)
  rushAlert() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [783.99, 1046.50, 1318.51].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + (idx * 0.12);
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.32, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    } catch (e) {}
  },

  // Harmonious 2-tone hotel-bell chime for Kitchen Server Paging (880Hz A5 -> 587.33Hz D5)
  serverPaging() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      gain1.gain.setValueAtTime(0.35, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.4);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(587.33, now + 0.16);
      gain2.gain.setValueAtTime(0.4, now + 0.16);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.16);
      osc2.stop(now + 0.7);
    } catch (e) {}
  },

  // Melodic 3-tone doorbell chime for Inbound Delivery Aggregator Orders (C5 -> E5 -> G5)
  aggregatorOrder() {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = now + (idx * 0.1);
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.3, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } catch (e) {}
  }
};

export function playRushAlertChime() {
  soundEffects.rushAlert();
}

export function playServerPagingChime() {
  soundEffects.serverPaging();
}

export function playAggregatorOrderChime() {
  soundEffects.aggregatorOrder();
}

// ── Hardware Barcode Scanner Buffer ──────────────────────────────────────────

let barcodeBuffer = '';
let lastKeyTime = 0;
let scannerInitialized = false;

/**
 * Parses GS1 / EAN-13 / UPC-A variable weight or price embedded barcodes from weigh scales.
 * E.g. Prefix '02' or '20'-'29' (In-store random weight / price measure).
 * Standard format: [2-digit Prefix][4-5 digit Item SKU][5-digit Weight or Price][1-digit Checksum]
 */
export function parseWeightEmbeddedBarcode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!/^\d{12,13}$/.test(code)) return null;

  const paddedCode = code.length === 12 ? '0' + code : code; // Normalize 12-digit UPC to 13-digit EAN
  const prefix = paddedCode.slice(0, 2);

  // In-store variable measure prefixes
  const validPrefixes = ['02', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29'];
  if (!validPrefixes.includes(prefix)) return null;

  const itemCode5 = paddedCode.slice(2, 7);
  const itemCode4 = paddedCode.slice(2, 6);
  const itemCodeNum = String(parseInt(itemCode5, 10));

  const measureRaw = parseInt(paddedCode.slice(7, 12), 10);
  const isPriceEmbedded = prefix === '28' || prefix === '29';

  let weight = 0;
  let price = 0;

  if (isPriceEmbedded) {
    price = measureRaw / 100;
  } else {
    weight = measureRaw / 1000; // Grams to kg / lbs (3 decimal places)
  }

  return {
    rawCode: code,
    prefix,
    itemCode5,
    itemCode4,
    itemCodeNum,
    isPriceEmbedded,
    weight,
    price,
    checkDigit: paddedCode.slice(12, 13)
  };
}

export function handleScannedBarcode(rawCode) {
  const code = (rawCode || '').trim();
  if (!code) return false;

  const products = store.products || [];
  const normalizedCode = code.toLowerCase();
  const symbol = store.settings?.currencySymbol || '$';

  // 1. First attempt exact match by SKU, exact ID, or barcode property
  const matchedProduct = products.find(p => {
    if (!p.active) return false;
    if (p.sku && String(p.sku).trim().toLowerCase() === normalizedCode) return true;
    if (p.id && String(p.id).trim().toLowerCase() === normalizedCode) return true;
    if (p.barcode && String(p.barcode).trim().toLowerCase() === normalizedCode) return true;
    return false;
  });

  if (matchedProduct) {
    store.addToCart(matchedProduct.id, 1);
    soundEffects.scanSuccess();
    toast.success(`Scanned: ${matchedProduct.name} (+1)`);
    return true;
  }

  // 2. Variable weight / price scale barcode parsing (EAN-13 / UPC-A embedded)
  const scaleData = parseWeightEmbeddedBarcode(code);
  if (scaleData) {
    const scaleProduct = products.find(p => {
      if (!p.active) return false;
      const sku = String(p.sku || '').trim().toLowerCase();
      const id = String(p.id || '').trim().toLowerCase();
      const barcode = String(p.barcode || '').trim().toLowerCase();
      const plu = p.plu ? String(p.plu).trim().toLowerCase() : '';

      return (
        sku === scaleData.itemCode5.toLowerCase() ||
        sku === scaleData.itemCode4.toLowerCase() ||
        sku === scaleData.itemCodeNum.toLowerCase() ||
        barcode.includes(scaleData.itemCode5) ||
        barcode.includes(scaleData.itemCode4) ||
        id === scaleData.itemCode5 ||
        id === scaleData.itemCodeNum ||
        id.endsWith(scaleData.itemCodeNum) ||
        plu === scaleData.itemCodeNum
      );
    });

    if (scaleProduct) {
      let qty = 1;
      let totalCost = 0;

      if (!scaleData.isPriceEmbedded && scaleData.weight > 0) {
        qty = scaleData.weight;
        totalCost = Math.round(qty * (scaleProduct.price || 0) * 100) / 100;
      } else if (scaleData.isPriceEmbedded && scaleData.price > 0) {
        totalCost = scaleData.price;
        const unitPrice = Number(scaleProduct.price) || 1;
        qty = Math.round((totalCost / unitPrice) * 1000) / 1000;
      }

      store.addToCart(scaleProduct.id, qty);
      soundEffects.scanSuccess();
      toast.success(`⚖️ Scale: ${scaleProduct.name} (${qty.toFixed(3)} ${scaleProduct.unit || 'kg'} = ${formatCurrency(totalCost, symbol)})`);
      return true;
    }
  }

  soundEffects.scanError();
  toast.error(`Barcode not recognized: "${code}"`);
  return false;
}

export function initBarcodeScanner() {
  if (scannerInitialized) return;
  scannerInitialized = true;

  window.addEventListener('keydown', (e) => {
    const now = Date.now();
    const isEnter = e.key === 'Enter';
    const timeDiff = now - lastKeyTime;
    lastKeyTime = now;

    // Determine if focus is inside an active text input or textarea
    const activeEl = document.activeElement;
    const isInputField = activeEl && (
      activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'TEXTAREA' ||
      activeEl.isContentEditable
    );

    // If focused on an input field and the user is typing slowly (>100ms), it's manual user typing
    if (isInputField && !isEnter && timeDiff > 80 && barcodeBuffer.length > 0) {
      barcodeBuffer = '';
    }

    if (isEnter) {
      // Scanners typically enter 4+ chars very rapidly (<50ms avg between keys)
      if (barcodeBuffer.length >= 2) {
        // Intercept scanner Enter
        const code = barcodeBuffer;
        barcodeBuffer = '';
        const handled = handleScannedBarcode(code);
        if (handled) {
          e.preventDefault();
          e.stopPropagation();
          // If focus was in an input, clear it
          if (isInputField && activeEl.value.includes(code)) {
            activeEl.value = activeEl.value.replace(code, '').trim();
          }
        }
      } else {
        barcodeBuffer = '';
      }
      return;
    }

    // Only buffer printable characters
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      // If timeDiff is large (>100ms) and NOT focused in an input, start fresh buffer
      if (!isInputField) {
        if (timeDiff > 150) barcodeBuffer = '';
        barcodeBuffer += e.key;
      } else {
        // In input field: only buffer if typing bursts happen at hardware scanner speeds (<60ms)
        if (timeDiff <= 60) {
          barcodeBuffer += e.key;
        } else {
          barcodeBuffer = e.key;
        }
      }
    }
  }, true);
}

// ── Manual Barcode / Camera Scan Modal ───────────────────────────────────────

export function openManualBarcodeModal() {
  const content = `
    <div class="space-y-4">
      <div class="p-4 bg-orange-50/60 rounded-2xl border border-orange-100 text-center">
        <div class="text-3xl mb-1">🏷️</div>
        <div class="text-sm font-extrabold text-slate-800">Scan or Enter Product Barcode / SKU</div>
        <div class="text-xs text-slate-500 mt-0.5">Use your hardware scanner gun, camera, or type manually below.</div>
      </div>

      <div class="space-y-2">
        <label class="block text-xs font-bold text-slate-700">Barcode / SKU Number</label>
        <div class="flex gap-2">
          <input 
            id="manual-barcode-input" 
            type="text" 
            autofocus
            placeholder="e.g. 10001, CROIS-01, SKU..." 
            class="flex-1 h-12 px-4 rounded-xl border border-slate-200 text-base font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500" 
          />
          <button 
            id="manual-barcode-submit-btn" 
            class="h-12 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs transition shadow-md cursor-pointer shrink-0"
          >
            Add to Cart
          </button>
        </div>
      </div>

      <!-- Live Camera Scanner (if supported) -->
      <div id="camera-scan-section" class="pt-2 border-t border-slate-100">
        <button id="toggle-camera-btn" class="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer">
          <span>📷</span>
          <span>Open Camera Scanner</span>
        </button>
        <div id="camera-video-container" class="hidden mt-3 text-center">
          <video id="barcode-video" class="w-full h-48 bg-black rounded-xl object-cover border border-slate-300"></video>
          <div class="text-[11px] text-slate-400 mt-1">Point your camera at a barcode</div>
        </div>
      </div>
    </div>
  `;

  openBoliModal({
    id: 'manual-barcode-modal',
    title: 'Barcode Scanner',
    content,
    size: 'sm'
  });

  setTimeout(() => {
    const input = document.getElementById('manual-barcode-input');
    input?.focus();

    const doSubmit = () => {
      const code = input?.value?.trim();
      if (!code) return;
      const ok = handleScannedBarcode(code);
      if (ok) closeBoliModal();
    };

    document.getElementById('manual-barcode-submit-btn')?.addEventListener('click', doSubmit);
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doSubmit();
      }
    });

    // Camera Barcode Scanning using BarcodeDetector if available
    let stream = null;
    let animId = null;
    const cameraBtn = document.getElementById('toggle-camera-btn');
    const videoContainer = document.getElementById('camera-video-container');
    const videoEl = document.getElementById('barcode-video');

    cameraBtn?.addEventListener('click', async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast.error('Camera access is not supported on this browser.');
        return;
      }
      if (stream) {
        // Stop camera
        stream.getTracks().forEach(t => t.stop());
        stream = null;
        if (animId) cancelAnimationFrame(animId);
        videoContainer?.classList.add('hidden');
        cameraBtn.innerHTML = '<span>📷</span><span>Open Camera Scanner</span>';
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoEl) {
          videoEl.srcObject = stream;
          videoEl.play();
        }
        videoContainer?.classList.remove('hidden');
        cameraBtn.innerHTML = '<span>✕</span><span>Close Camera</span>';

        if ('BarcodeDetector' in window) {
          const barcodeDetector = new window.BarcodeDetector();
          const detectLoop = async () => {
            if (!stream) return;
            try {
              const barcodes = await barcodeDetector.detect(videoEl);
              if (barcodes.length > 0) {
                const code = barcodes[0].rawValue;
                if (code) {
                  stream.getTracks().forEach(t => t.stop());
                  stream = null;
                  closeBoliModal();
                  handleScannedBarcode(code);
                  return;
                }
              }
            } catch (err) {}
            animId = requestAnimationFrame(detectLoop);
          };
          detectLoop();
        } else {
          toast.info('Barcode auto-detection not supported in this browser. Please type barcode.');
        }
      } catch (err) {
        toast.error('Camera access denied or unavailable.');
      }
    });
  }, 50);
}
