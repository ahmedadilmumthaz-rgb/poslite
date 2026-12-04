// BoliFlow POS — Direct ESC/POS Thermal Printer & Cash Drawer Kick Driver
// Supports WebUSB & WebSerial direct hardware communication + ESC/POS binary encoding
// Supports 80mm & 58mm thermal receipt paper rolls and standard RJ11 cash drawer kicks

import { soundEffects } from './scanner.js';
import { toast } from '../toast.js';
import { store } from '../store.js';
import { formatCurrency, formatDate } from './formatters.js';

// ── ESC/POS Command Constants ────────────────────────────────────────────────

const CMD = {
  INIT: [0x1B, 0x40],                    // ESC @ — Initialize printer
  ALIGN_LEFT: [0x1B, 0x61, 0x00],        // ESC a 0
  ALIGN_CENTER: [0x1B, 0x61, 0x01],      // ESC a 1
  ALIGN_RIGHT: [0x1B, 0x61, 0x02],       // ESC a 2
  BOLD_ON: [0x1B, 0x45, 0x01],           // ESC E 1
  BOLD_OFF: [0x1B, 0x45, 0x00],          // ESC E 0
  DOUBLE_HEIGHT_ON: [0x1D, 0x21, 0x01],  // GS ! 1
  DOUBLE_WIDTH_ON: [0x1D, 0x21, 0x10],   // GS ! 16
  DOUBLE_SIZE_ON: [0x1D, 0x21, 0x11],    // GS ! 17
  NORMAL_SIZE: [0x1D, 0x21, 0x00],       // GS ! 0
  FEED_LINES: (n) => [0x1B, 0x64, n],    // ESC d n
  PARTIAL_CUT: [0x1D, 0x56, 0x41, 0x10], // GS V A 16 (feed & cut)
  DRAWER_KICK_PIN2: [0x1B, 0x70, 0x00, 0x19, 0xFA], // ESC p 0 25 250 (50ms pulse to pin 2)
  DRAWER_KICK_PIN5: [0x1B, 0x70, 0x01, 0x19, 0xFA], // ESC p 1 25 250 (50ms pulse to pin 5)
};

// ── ESC/POS Byte Buffer Builder ──────────────────────────────────────────────

export class EscPosBuilder {
  constructor(charWidth = 42) {
    this.charWidth = charWidth; // 42 for 80mm, 32 for 58mm
    this.buffer = [];
  }

  raw(bytes) {
    this.buffer.push(...bytes);
    return this;
  }

  init() {
    return this.raw(CMD.INIT);
  }

  align(type = 'left') {
    if (type === 'center') return this.raw(CMD.ALIGN_CENTER);
    if (type === 'right') return this.raw(CMD.ALIGN_RIGHT);
    return this.raw(CMD.ALIGN_LEFT);
  }

  bold(enable = true) {
    return this.raw(enable ? CMD.BOLD_ON : CMD.BOLD_OFF);
  }

  doubleSize(enable = true) {
    return this.raw(enable ? CMD.DOUBLE_SIZE_ON : CMD.NORMAL_SIZE);
  }

  text(str) {
    const encoder = new TextEncoder();
    this.buffer.push(...encoder.encode(str));
    return this;
  }

  line(str = '') {
    return this.text(str + '\n');
  }

  divider(char = '-') {
    return this.line(char.repeat(this.charWidth));
  }

  row(left, right) {
    const leftStr = String(left || '');
    const rightStr = String(right || '');
    const spaceCount = Math.max(1, this.charWidth - leftStr.length - rightStr.length);
    return this.line(leftStr + ' '.repeat(spaceCount) + rightStr);
  }

  feed(lines = 3) {
    return this.raw(CMD.FEED_LINES(lines));
  }

  cut() {
    return this.raw(CMD.PARTIAL_CUT);
  }

  drawerKick() {
    return this.raw(CMD.DRAWER_KICK_PIN2).raw(CMD.DRAWER_KICK_PIN5);
  }

  barcode(text) {
    const encoder = new TextEncoder();
    const data = encoder.encode(String(text || ''));
    // GS h 50 (height 50)
    // GS w 2 (width module 2)
    // GS H 2 (human-readable text below)
    // GS k 73 len data (Code 128)
    this.raw([0x1D, 0x68, 50]);
    this.raw([0x1D, 0x77, 2]);
    this.raw([0x1D, 0x48, 2]);
    this.raw([0x1D, 0x6B, 73, data.length, ...data]);
    return this;
  }

  getBytes() {
    return new Uint8Array(this.buffer);
  }
}

// ── Receipt Generator for ESC/POS ────────────────────────────────────────────

export function generateOrderEscPosBytes(order, options = {}) {
  const width = options.width || 42;
  const builder = new EscPosBuilder(width);
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const outlet = (store.outlets || []).find(o => o.id === (order.outletId || settings.activeOutletId)) || {};
  const shopName = outlet.name || settings.shopName || 'BoliFlow Cafe';
  const shopAddress = outlet.address || settings.shopAddress || '';
  const shopPhone = outlet.phone || settings.shopPhone || '';

  builder.init();

  // Kick cash drawer if cash sale
  if (options.kickDrawer) {
    builder.drawerKick();
  }

  // Header
  builder.align('center');
  builder.bold(true).doubleSize(true).line(shopName);
  builder.doubleSize(false).bold(false);
  if (shopAddress) builder.line(shopAddress);
  if (shopPhone) builder.line(`Tel: ${shopPhone}`);
  if (settings.tinNumber) builder.line(`TIN: ${settings.tinNumber}`);
  if (settings.receiptHeader) builder.line(settings.receiptHeader);
  builder.line();

  const modeLabel = order.orderType === 'DINE_IN' ? '*** DINE-IN ***' : order.orderType === 'DELIVERY' ? '*** DELIVERY ***' : '*** TAKEOUT ***';
  builder.bold(true).line(modeLabel).bold(false);
  builder.divider('=');

  // Metadata
  builder.align('left');
  builder.row('Order ID:', order.id || 'N/A');
  if (order.tableName) builder.bold(true).row('Table:', order.tableName).bold(false);
  builder.row('Date:', formatDate(order.timestamp || new Date().toISOString()));
  builder.row('Cashier:', order.cashierName || settings.counterName || 'Cashier');
  if (order.customerName) builder.row('Customer:', order.customerName);
  if (order.customerPhone) builder.row('Phone:', order.customerPhone);
  builder.divider('-');

  // Item List
  builder.bold(true).row('Items & Details', 'Amount').bold(false);
  builder.divider('-');

  (order.items || []).forEach(item => {
    const itemTitle = item.variantName ? `${item.qty}x ${item.name} (${item.variantName})` : `${item.qty}x ${item.name}`;
    const itemTotal = formatCurrency(item.total, symbol);
    builder.bold(true).row(itemTitle, itemTotal).bold(false);

    if (item.modifiers && item.modifiers.length > 0) {
      const modNames = item.modifiers.map(m => `+ ${m.name}`).join(', ');
      builder.line(`  ${modNames}`);
    }
    if (item.prepNotes) {
      builder.line(`  Note: "${item.prepNotes}"`);
    }
  });

  builder.divider('-');

  // Totals
  builder.row('Subtotal:', formatCurrency(order.subtotal || 0, symbol));
  if (order.discount > 0) {
    builder.row('Discount:', `-${formatCurrency(order.discount, symbol)}`);
  }
  if (settings.taxEnabled !== false && order.tax > 0) {
    builder.row(`${settings.taxLabel || 'Tax'} (${settings.taxRate || 0}%):`, formatCurrency(order.tax, symbol));
  }
  if (order.serviceCharge > 0) {
    builder.row(`Service Charge (${settings.serviceChargeRate || 0}%):`, formatCurrency(order.serviceCharge, symbol));
  }
  if (Number(order.tip) > 0) {
    builder.row('Staff Tip:', formatCurrency(order.tip, symbol));
  }

  builder.divider('=');
  builder.bold(true).doubleSize(true);
  builder.row('TOTAL:', formatCurrency(order.total || 0, symbol));
  builder.doubleSize(false).bold(false);

  // FX Dual-Currency on ESC/POS
  const fxCode = order.foreignCurrency || (settings.fxEnabled ? settings.secondaryCurrencyCode : null);
  const fxTotal = order.foreignTotal || (settings.fxEnabled && store.convertToSecondary ? store.convertToSecondary(order.total) : null);
  const fxSym = settings.secondaryCurrencySymbol || '';
  const fxRate = order.exchangeRate || settings.secondaryCurrencyRate;

  if (fxCode && fxTotal) {
    builder.row(`Foreign (${fxCode}):`, `${fxSym}${fxTotal} ${fxCode}`);
    if (fxRate) {
      builder.row('FX Rate:', `1 ${fxCode} = ${fxRate} ${symbol}`);
    }
  }

  builder.divider('=');

  // Tender breakdown
  builder.row('Payment Method:', (order.paymentMethod || 'CASH').toUpperCase());
  if (order.foreignTender) {
    builder.row(`Foreign Paid (${fxCode}):`, `${fxSym}${order.foreignTender}`);
  }
  if (order.amountTendered !== undefined) {
    builder.row('Tendered:', formatCurrency(order.amountTendered, symbol));
    builder.row('Change:', formatCurrency(order.change || 0, symbol));
    if (order.foreignChange) {
      builder.row(`Foreign Change:`, `${fxSym}${order.foreignChange} ${fxCode}`);
    }
  }

  if (order.giftCardNumber) {
    builder.row('Gift Card:', order.giftCardNumber);
    if (order.giftCardAmountDeducted != null) builder.row('Card Redeemed:', `-${formatCurrency(order.giftCardAmountDeducted, symbol)}`);
    if (order.giftCardRemainingBalance != null) builder.row('Card Balance:', formatCurrency(order.giftCardRemainingBalance, symbol));
  }

  // Loyalty points
  if (order.loyaltyPointsEarned > 0 || order.loyaltyPointsRedeemed > 0 || order.loyaltyPointsBalance != null) {
    builder.divider('-');
    if (order.loyaltyPointsRedeemed > 0) {
      builder.row('Loyalty Redeemed:', `-${order.loyaltyPointsRedeemed} pts`);
    }
    if (order.loyaltyPointsEarned > 0) {
      builder.row('Loyalty Earned:', `+${order.loyaltyPointsEarned} pts`);
    }
    if (order.loyaltyPointsBalance != null) {
      builder.row('Loyalty Balance:', `${order.loyaltyPointsBalance} pts`);
    }
  }

  // Footer note
  builder.align('center');
  builder.line();
  builder.line(settings.receiptFooter || 'Thank you for your business!');
  builder.line('Powered by BoliFlow POS');
  builder.feed(3);
  builder.cut();

  return builder.getBytes();
}

// ── Station Kitchen Chit (KOT) Generator for ESC/POS ─────────────────────────

export function generateStationKotEscPosBytes(order, station = 'ALL', options = {}) {
  const width = options.width || 42;
  const builder = new EscPosBuilder(width);

  builder.init();
  builder.align('center');

  const stationLabel = station === 'BARISTA' ? '*** BARISTA STATION CHIT ***'
    : station === 'BAKERY' ? '*** BAKERY STATION CHIT ***'
    : station === 'GRILL' ? '*** GRILL STATION CHIT ***'
    : station === 'PIZZA' ? '*** PIZZA OVEN CHIT ***'
    : station === 'KITCHEN' ? '*** HOT KITCHEN CHIT ***'
    : '*** KITCHEN ORDER TICKET ***';

  builder.bold(true).doubleSize(true).line(stationLabel);
  builder.doubleSize(false).bold(false);
  builder.line(`Mode: ${order.orderType || 'TAKEOUT'}`);
  builder.divider('=');

  builder.align('left');
  builder.row('Ticket #:', order.id || 'N/A');
  if (order.tableName) {
    builder.bold(true).row('TABLE:', order.tableName).bold(false);
  }
  builder.row('Time:', formatDate(order.timestamp || new Date().toISOString()));
  if (order.customerName) {
    builder.row('Customer:', order.customerName);
  }
  builder.divider('-');

  const items = (order.items || []).filter(item => {
    if (station === 'ALL' || station === 'EXPO') return true;
    const prod = (store.products || []).find(p => p.id === item.productId || p.name === item.name);
    const itemStation = (prod?.prepStation || 'KITCHEN').toUpperCase();
    return itemStation === station;
  });

  builder.bold(true).line(`ITEMS (${items.length}):`).bold(false);
  builder.divider('-');

  items.forEach(item => {
    const itemTitle = item.variantName ? `${item.qty}x ${item.name} (${item.variantName})` : `${item.qty}x ${item.name}`;
    builder.bold(true).line(itemTitle).bold(false);
    if (item.modifiers && item.modifiers.length > 0) {
      item.modifiers.forEach(m => builder.line(`  * ${m.name}`));
    }
    if (item.prepNotes) {
      builder.line(`  >> "${item.prepNotes}"`);
    }
    builder.line();
  });

  builder.divider('=');
  builder.align('center');
  builder.line(`*** ${station} COPY ***`);
  builder.feed(3);
  builder.cut();

  return builder.getBytes();
}

// ── Barcode Label Generator for ESC/POS ──────────────────────────────────────────

export function generateBarcodeLabelEscPosBytes(product, options = {}) {
  const width = options.width || 32; // Default 58mm / 32 chars for compact labels
  const builder = new EscPosBuilder(width);
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const shopName = settings.shopName || 'BoliFlow Cafe';

  builder.init();
  builder.align('center');
  builder.bold(true).line(shopName);
  builder.bold(false);

  // Product Name
  const productName = product.name || 'Product';
  builder.bold(true).doubleSize(true).line(productName);
  builder.doubleSize(false).bold(false);

  // Variant if present
  if (options.variantName) {
    builder.line(`(${options.variantName})`);
  }

  // Price
  const priceVal = options.price !== undefined ? options.price : product.price;
  if (options.showPrice !== false && priceVal !== undefined) {
    builder.bold(true).line(`${formatCurrency(priceVal, symbol)} / ${product.unit || '1 pc'}`).bold(false);
  }

  // Barcode
  const barcodeValue = product.barcode || product.sku || product.id || '10001';
  if (options.showBarcode !== false) {
    builder.barcode(barcodeValue);
  }

  // Dates & Notes
  builder.align('left');
  if (options.showPackedDate !== false) {
    builder.row('Packed:', formatDate(new Date().toISOString()).slice(0, 10));
  }
  if (options.expiryDate) {
    builder.row('Best Before:', options.expiryDate);
  }
  if (options.allergens || product.allergens) {
    builder.line(`Allergens: ${options.allergens || product.allergens}`);
  }

  builder.feed(2);
  builder.cut();

  return builder.getBytes();
}

// ── TSPL Barcode Label Generator (Direct Thermal Label Printers) ─────────────────

export function generateTsplLabel(product, options = {}) {
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const shopName = settings.shopName || 'BoliFlow Cafe';
  const barcodeValue = product.barcode || product.sku || product.id || '10001';
  const priceVal = options.price !== undefined ? options.price : product.price;
  const copies = options.copies || 1;

  let tspl = `SIZE 50 mm, 30 mm\n`;
  tspl += `GAP 3 mm, 0\n`;
  tspl += `DIRECTION 1\n`;
  tspl += `CLS\n`;
  tspl += `TEXT 200, 20, "2", 0, 1, 1, "${shopName.replace(/"/g, '')}"\n`;
  tspl += `TEXT 200, 50, "3", 0, 1, 1, "${(product.name || '').replace(/"/g, '').slice(0, 20)}"\n`;
  if (options.showPrice !== false && priceVal !== undefined) {
    tspl += `TEXT 200, 85, "3", 0, 1, 1, "${formatCurrency(priceVal, symbol)}"\n`;
  }
  if (options.showBarcode !== false) {
    tspl += `BARCODE 40, 120, "128", 50, 1, 0, 2, 2, "${barcodeValue}"\n`;
  }
  tspl += `PRINT ${copies}, 1\n`;

  return tspl;
}

// ── Hardware WebUSB / WebSerial Connection Manager ───────────────────────────

class ThermalHardwareManager {
  constructor() {
    this.usbDevice = null;
    this.serialPort = null;
    this.writer = null;
    this.connected = false;
  }

  isSupported() {
    return !!(navigator.usb || navigator.serial);
  }

  isConnected() {
    return this.connected;
  }

  async connectWebUSB() {
    if (!navigator.usb) throw new Error('WebUSB is not supported in this browser (Chrome / Edge recommended).');
    
    // Standard ESC/POS printer USB class filters
    const filters = [
      { classCode: 7 } // USB Printer Class
    ];

    const device = await navigator.usb.requestDevice({ filters });
    await device.open();
    if (device.configuration === null) {
      await device.selectConfiguration(1);
    }
    await device.claimInterface(0);

    this.usbDevice = device;
    this.connected = true;
    toast.success(`Connected to USB Printer: ${device.productName || 'Thermal Printer'}`);
    return device;
  }

  async connectWebSerial() {
    if (!navigator.serial) throw new Error('WebSerial is not supported in this browser.');
    
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    this.serialPort = port;
    this.writer = port.writable.getWriter();
    this.connected = true;
    toast.success('Connected to Serial Thermal Printer');
    return port;
  }

  async sendRaw(bytes) {
    if (!this.connected) {
      throw new Error('No thermal printer connected. Use browser print or connect hardware printer.');
    }

    if (this.usbDevice) {
      // Find output bulk endpoint
      const endpoint = this.usbDevice.configuration.interfaces[0].alternates[0].endpoints.find(e => e.direction === 'out');
      if (!endpoint) throw new Error('No output endpoint found on USB printer.');
      await this.usbDevice.transferOut(endpoint.endpointNumber, bytes);
      return true;
    }

    if (this.writer) {
      await this.writer.write(bytes);
      return true;
    }

    return false;
  }

  async printDirect(order, options = {}) {
    const bytes = generateOrderEscPosBytes(order, options);
    try {
      await this.sendRaw(bytes);
      soundEffects.scanSuccess();
      toast.success('Receipt sent directly to thermal printer');
      return true;
    } catch (err) {
      console.warn('[Thermal] Direct print failed, falling back:', err);
      throw err;
    }
  }

  async printStationChit(order, station = 'ALL', options = {}) {
    const bytes = generateStationKotEscPosBytes(order, station, options);
    try {
      await this.sendRaw(bytes);
      soundEffects.scanSuccess();
      toast.success(`${station} chit sent to kitchen printer`);
      return true;
    } catch (err) {
      console.warn('[Thermal] Chit print failed:', err);
      throw err;
    }
  }

  async printBarcodeLabel(product, options = {}) {
    const bytes = generateBarcodeLabelEscPosBytes(product, options);
    try {
      await this.sendRaw(bytes);
      soundEffects.scanSuccess();
      toast.success(`Label printed for ${product.name}`);
      return true;
    } catch (err) {
      console.warn('[Thermal] Label print failed:', err);
      throw err;
    }
  }

  async kickDrawer() {
    soundEffects.drawerKick();
    const builder = new EscPosBuilder();
    builder.drawerKick();
    const bytes = builder.getBytes();

    if (this.connected) {
      try {
        await this.sendRaw(bytes);
        toast.success('Cash drawer opened');
        return true;
      } catch (err) {
        toast.error(`Could not open drawer: ${err.message}`);
      }
    } else {
      toast.info('Cash drawer pulse triggered (Connect USB/Serial printer for hardware RJ11 kick).');
    }
    return false;
  }
}

export const thermalHardware = new ThermalHardwareManager();
