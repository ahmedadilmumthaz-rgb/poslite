import { formatCurrency, formatDate } from './formatters.js';
import { store } from '../store.js';
import { modalClasses } from '../../src/core/theme.js';
import { thermalHardware, generateTsplLabel } from './escpos.js';
import { generateCode128Svg } from './barcode.js';
import { api } from '../api-client.js';
import { toast } from '../toast.js';
import { getItemStation, getItemCourse } from '../components/kitchen.js';

export function generateDigitalReceiptUrl(order) {
  const settings = store.settings || {};
  const outlet = (store.outlets || []).find(o => o.id === (order.outletId || settings.activeOutletId));
  const shopName = outlet?.name || settings.shopName || 'BoliFlow Cafe';
  const symbol = settings.currencySymbol || '$';

  const baseUrl = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, '/receipt.html');
  const params = new URLSearchParams();
  params.set('id', order.id || '');
  if (order.orderNo) params.set('orderNo', order.orderNo);
  params.set('shop', shopName);
  params.set('cur', symbol);
  params.set('sub', order.subtotal || 0);
  if (order.discount > 0) params.set('disc', order.discount);
  if (order.tax > 0) {
    params.set('tax', order.tax);
    params.set('taxLbl', settings.taxLabel || 'Tax');
  }
  if (order.serviceCharge > 0) params.set('sc', order.serviceCharge);
  if (Number(order.tip) > 0) params.set('tip', order.tip);
  params.set('tot', order.total || 0);
  params.set('pay', order.paymentMethod || 'CASH');
  if (order.customerName) params.set('cust', order.customerName);
  if (order.orderType) params.set('mode', order.orderType);
  if (order.tableName) params.set('table', order.tableName);
  if (order.timestamp) params.set('date', order.timestamp);
  if (order.loyaltyPointsEarned > 0) params.set('pts', order.loyaltyPointsEarned);
  if (order.loyaltyPointsBalance != null) params.set('bal', order.loyaltyPointsBalance);

  if (Array.isArray(order.items) && order.items.length > 0) {
    const compactItems = order.items.map(it => ({
      name: it.name,
      var: it.variantName || undefined,
      qty: it.qty,
      price: it.price,
      total: it.total,
      mods: it.modifiers && it.modifiers.length > 0 ? it.modifiers.map(m => m.name).join(', ') : undefined,
    }));
    params.set('items', JSON.stringify(compactItems));
  }

  return `${baseUrl}?${params.toString()}`;
}

export function renderReceiptHtml(order) {
  const settings = store.settings;
  const symbol = settings.currencySymbol || '$';
  
  // Resolve outlet-specific logo or store-level logo
  const outlet = (store.outlets || []).find(o => o.id === (order.outletId || settings.activeOutletId));
  const logoUrl = outlet?.logo || settings.shopLogo || '';
  const shopName = outlet?.name || settings.shopName || 'BoliFlow Cafe';
  const shopAddress = outlet?.address || settings.shopAddress || '';
  const shopPhone = outlet?.phone || settings.shopPhone || '';
  
  const itemsHtml = order.items.map(item => `
    <div class="py-1.5 border-b border-dashed border-slate-200 text-xs">
      <div class="flex justify-between items-start">
        <div class="flex-1 pr-2">
          <div class="font-bold text-slate-800">${item.qty}x ${item.name}${item.variantName ? ` <span class="text-[11px] font-semibold text-blue-700">(${item.variantName})</span>` : ''}</div>
          ${item.modifiers && item.modifiers.length > 0 ? `
            <div class="text-[10px] text-amber-900 font-medium mt-0.5">
              ${item.modifiers.map(m => `+ ${m.name}`).join(', ')}
            </div>
          ` : ''}
          ${item.prepNotes ? `<div class="text-[10px] text-orange-600 italic">"${item.prepNotes}"</div>` : ''}
        </div>
        <div class="font-extrabold text-slate-900">${formatCurrency(item.total, symbol)}</div>
      </div>
    </div>
  `).join('');

  return `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto font-mono text-sm">
      <!-- Header -->
      <div class="text-center pb-4 border-b border-dashed border-slate-300">
        ${logoUrl ? `
          <div class="flex justify-center mb-2.5">
            <img src="${logoUrl}" alt="${shopName}" class="receipt-logo max-h-12 max-w-[140px] object-contain mx-auto" />
          </div>
        ` : ''}
        <div class="text-xl font-extrabold tracking-wider uppercase text-slate-900 mb-1">${shopName}</div>
        ${shopAddress ? `<div class="text-xs text-slate-500">${shopAddress}</div>` : ''}
        ${shopPhone ? `<div class="text-xs text-slate-500">Tel: ${shopPhone}</div>` : ''}
        ${settings.tinNumber ? `<div class="text-xs font-bold text-slate-700 tracking-wider">TIN: ${settings.tinNumber}</div>` : ''}
        ${settings.receiptHeader ? `<div class="text-[11px] text-slate-400 mt-1 italic">${settings.receiptHeader}</div>` : ''}
        <div class="text-xs font-black text-orange-600 mt-2 bg-orange-50 py-1 px-3 rounded-full inline-block uppercase tracking-wider">
          ${order.orderType === 'DINE_IN' ? `🍽️ Dine-In ${order.tableName ? `(${order.tableName})` : ''}` : order.orderType === 'DELIVERY' ? '🛵 Delivery Express' : '🛍️ Takeout Order'}
        </div>
      </div>

      <!-- Metadata -->
      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1 text-slate-600">
        <div class="flex justify-between">
          <span>Order ID:</span>
          <span class="font-bold text-slate-900">${order.id}</span>
        </div>
        ${order.isRush ? `
          <div class="flex justify-between font-black text-red-700 bg-red-100 px-2 py-1 rounded border border-red-300">
            <span>PRIORITY:</span>
            <span>🔥 VIP RUSH ORDER</span>
          </div>
        ` : ''}
        ${order.tableName ? `
          <div class="flex justify-between font-bold text-orange-800 bg-orange-50 px-2 py-0.5 rounded">
            <span>Table:</span>
            <span>🍽️ ${order.tableName}</span>
          </div>
        ` : ''}
        <div class="flex justify-between">
          <span>Date:</span>
          <span>${formatDate(order.timestamp)}</span>
        </div>
        <div class="flex justify-between">
          <span>Customer:</span>
          <span class="font-medium">${order.customerName || 'Walk-in'}</span>
        </div>
        ${order.customerPhone ? `
          <div class="flex justify-between">
            <span>Phone:</span>
            <span class="font-bold">${order.customerPhone}</span>
          </div>
        ` : ''}
        <div class="flex justify-between">
          <span>Register:</span>
          <span>${order.counterName || settings.counterName}</span>
        </div>
      </div>

      <!-- Items Table Header -->
      <div class="py-2 text-xs font-bold uppercase text-slate-400 border-b border-slate-200 flex justify-between">
        <span>Items & Add-ons</span>
        <span>Amount</span>
      </div>

      <!-- Item Rows -->
      <div class="py-1">
        ${itemsHtml}
      </div>

      <!-- Totals Summary -->
      <div class="py-3 border-t border-b border-dashed border-slate-300 space-y-1.5 text-xs">
        <div class="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span>${formatCurrency(order.subtotal, symbol)}</span>
        </div>
        ${order.discount > 0 ? `
          <div class="flex justify-between text-red-500 font-medium">
            <span>Discount</span>
            <span>-${formatCurrency(order.discount, symbol)}</span>
          </div>
        ` : ''}
        ${settings.taxEnabled !== false && order.tax > 0 ? `
          <div class="flex justify-between text-slate-600">
            <span>${settings.taxLabel || 'Tax'} (${settings.taxRate}%)</span>
            <span>${formatCurrency(order.tax, symbol)}</span>
          </div>
        ` : ''}
        ${order.serviceCharge > 0 ? `
          <div class="flex justify-between text-slate-600">
            <span>Service Charge (${settings.serviceChargeRate || 0}%)</span>
            <span>${formatCurrency(order.serviceCharge, symbol)}</span>
          </div>
        ` : ''}
        ${Number(order.tip) > 0 ? `
          <div class="flex justify-between text-slate-700 font-semibold">
            <span>Staff Tip / Gratuity</span>
            <span>${formatCurrency(order.tip, symbol)}</span>
          </div>
        ` : ''}
        <div class="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
          <span>TOTAL</span>
          <span>${formatCurrency(order.total, symbol)}</span>
        </div>
        ${((order.foreignCurrency && order.foreignTotal) || (settings.fxEnabled && store.convertToSecondary)) ? `
          <div class="flex justify-between text-xs font-bold text-slate-700 pt-1">
            <span>Foreign Total (${order.foreignCurrency || settings.secondaryCurrencyCode}):</span>
            <span>${settings.secondaryCurrencySymbol || ''}${order.foreignTotal || (store.convertToSecondary ? store.convertToSecondary(order.total) : '')} ${order.foreignCurrency || settings.secondaryCurrencyCode}</span>
          </div>
          <div class="flex justify-between text-[10px] text-slate-400 italic">
            <span>FX Rate:</span>
            <span>1 ${order.foreignCurrency || settings.secondaryCurrencyCode} = ${order.exchangeRate || settings.secondaryCurrencyRate} ${symbol}</span>
          </div>
        ` : ''}
      </div>

      <!-- Payment Breakdown -->
      <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1 text-slate-600">
        <div class="flex justify-between">
          <span>Payment Method:</span>
          <span class="font-bold uppercase text-slate-800">${order.paymentMethod}</span>
        </div>
        ${order.foreignTender ? `
          <div class="flex justify-between text-xs font-semibold text-orange-900">
            <span>Foreign Tender (${order.foreignCurrency || settings.secondaryCurrencyCode}):</span>
            <span>${settings.secondaryCurrencySymbol || ''}${order.foreignTender}</span>
          </div>
        ` : ''}
        ${order.amountTendered !== undefined ? `
          <div class="flex justify-between">
            <span>Tendered:</span>
            <span>${formatCurrency(order.amountTendered, symbol)}</span>
          </div>
          <div class="flex justify-between font-bold text-slate-900">
            <span>Change Returned:</span>
            <span>${formatCurrency(order.change, symbol)}</span>
          </div>
          ${order.foreignChange ? `
            <div class="flex justify-between text-xs font-bold text-emerald-700">
              <span>Change (${order.foreignCurrency || settings.secondaryCurrencyCode}):</span>
              <span>${settings.secondaryCurrencySymbol || ''}${order.foreignChange}</span>
            </div>
          ` : ''}
        ` : ''}
        ${order.giftCardNumber ? `
          <div class="pt-1.5 border-t border-slate-100 text-xs text-amber-900 space-y-0.5">
            <div class="flex justify-between font-bold">
              <span>🎁 Gift Card:</span>
              <span class="font-mono">${order.giftCardNumber}</span>
            </div>
            ${order.giftCardAmountDeducted != null ? `
              <div class="flex justify-between">
                <span>Card Redeemed:</span>
                <span class="font-bold">-${formatCurrency(order.giftCardAmountDeducted, symbol)}</span>
              </div>
            ` : ''}
            ${order.giftCardRemainingBalance != null ? `
              <div class="flex justify-between font-bold text-emerald-700">
                <span>Remaining Balance:</span>
                <span>${formatCurrency(order.giftCardRemainingBalance, symbol)}</span>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>

      <!-- Loyalty Points (Earned / Balance) -->
      ${(order.loyaltyPointsEarned > 0 || order.loyaltyPointsRedeemed > 0 || order.loyaltyPointsBalance != null || order.loyaltyTier) ? `
        <div class="py-2.5 border-b border-dashed border-slate-300 text-xs text-amber-900 bg-amber-50/60 -mx-6 px-6 space-y-0.5">
          ${order.loyaltyTier ? `
            <div class="flex justify-between font-black">
              <span>⭐ Loyalty Tier:</span>
              <span>${order.loyaltyTier} (${order.loyaltyMultiplier ? order.loyaltyMultiplier + 'x' : '1x'})</span>
            </div>
          ` : ''}
          ${order.loyaltyPointsRedeemed > 0 ? `
            <div class="flex justify-between font-medium">
              <span>⭐ Points Redeemed:</span>
              <span>-${order.loyaltyPointsRedeemed} pts</span>
            </div>
          ` : ''}
          ${order.loyaltyPointsEarned > 0 ? `
            <div class="flex justify-between font-bold">
              <span>⭐ Points Earned:</span>
              <span>+${order.loyaltyPointsEarned} pts</span>
            </div>
          ` : ''}
          ${order.loyaltyPointsBalance != null ? `
            <div class="flex justify-between text-[11px] text-amber-800 font-semibold">
              <span>Loyalty Balance:</span>
              <span>${order.loyaltyPointsBalance} pts</span>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Bank / Transfer Details (only when configured) -->
      ${(outlet.bankAccountName || outlet.bankAccountNumber) ? `
        <div class="py-3 border-b border-dashed border-slate-300 text-xs space-y-1 text-slate-600">
          <div class="font-black uppercase text-slate-400 tracking-wider mb-1">Bank / Transfer Details</div>
          ${outlet.bankAccountName ? `
            <div class="flex justify-between">
              <span>Account Name:</span>
              <span class="font-bold text-slate-800">${outlet.bankAccountName}</span>
            </div>
          ` : ''}
          ${outlet.bankAccountNumber ? `
            <div class="flex justify-between">
              <span>Account Number:</span>
              <span class="font-bold text-slate-800">${outlet.bankAccountNumber}</span>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Barcode / Instant QR Section -->
      <div class="pt-4 text-center">
        <div class="font-barcode text-3xl tracking-widest text-slate-800 select-none">
          ||||| | |||| ||| |||| | |||
        </div>
        <div class="text-[10px] text-slate-400 mt-1 uppercase">${order.id}</div>
        
        <div class="mt-2.5 inline-block p-2 bg-slate-50 border border-slate-200 rounded-xl shadow-xs">
          <canvas id="receipt-paper-qr" class="mx-auto block" style="width: 80px; height: 80px;"></canvas>
          <div class="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">Scan for E-Receipt</div>
        </div>

        <div class="text-xs text-slate-500 mt-2 italic font-sans">${settings.receiptFooter || 'Powered by BoliFlow with ♥'}</div>
      </div>
    </div>
  `;
}

export function renderDigitalReceiptHtml(order) {
  const receiptUrl = generateDigitalReceiptUrl(order);
  const defaultEmail = order.customerEmail || '';

  return `
    <div class="bg-white p-6 rounded-2xl shadow-lg border border-slate-100 max-w-sm mx-auto text-center space-y-4 font-sans">
      <div class="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center text-2xl mx-auto font-black shadow-inner">
        📱
      </div>

      <div>
        <h4 class="text-base font-black text-slate-900">Instant Mobile E-Receipt</h4>
        <p class="text-xs text-slate-500 mt-0.5">Scan with phone camera or send via email</p>
      </div>

      <!-- Scannable QR Code Canvas -->
      <div class="p-4 bg-slate-50 rounded-2xl border-2 border-dashed border-orange-200 flex flex-col items-center justify-center">
        <canvas id="digital-modal-qr" class="w-44 h-44 rounded-xl shadow-xs mx-auto"></canvas>
        <div class="text-[11px] font-bold text-orange-600 mt-2 flex items-center justify-center gap-1">
          <span>📷 Scan with phone camera</span>
        </div>
      </div>

      <!-- Share / Copy Link -->
      <div class="flex gap-2">
        <input 
          id="receipt-link-input" 
          type="text" 
          readonly 
          value="${receiptUrl}" 
          class="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-slate-600 font-mono focus:outline-none"
        />
        <button 
          id="copy-receipt-link-btn" 
          type="button" 
          class="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
        >
          Copy
        </button>
      </div>

      <!-- Email Delivery Section -->
      <div class="pt-3 border-t border-slate-100 text-left space-y-2">
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider">Send via Email</label>
        <div class="flex gap-2">
          <input 
            id="digital-email-input" 
            type="email" 
            placeholder="customer@example.com" 
            value="${defaultEmail}" 
            class="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
          />
          <button 
            id="send-digital-email-btn" 
            type="button" 
            class="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <span>📧 Send</span>
          </button>
        </div>
        <div id="email-send-status" class="text-[11px] text-slate-400 font-medium"></div>
      </div>
    </div>
  `;
}

export function renderKotHtml(order) {
  const itemsHtml = order.items.map(item => `
    <div class="py-2 border-b-2 border-slate-900 text-sm">
      <div class="flex justify-between items-start font-black text-slate-950 text-base">
        <span>${item.qty}x ${item.name}${item.variantName ? ` (${item.variantName})` : ''}</span>
      </div>
      ${item.modifiers && item.modifiers.length > 0 ? `
        <div class="text-xs font-bold text-slate-900 bg-amber-100 p-1.5 rounded-lg mt-1 border border-amber-300">
          ${item.modifiers.map(m => `⚡ ${m.name}`).join('<br/>')}
        </div>
      ` : ''}
      ${item.prepNotes ? `
        <div class="text-xs font-extrabold text-orange-600 italic mt-1">
          📝 "${item.prepNotes}"
        </div>
      ` : ''}
    </div>
  `).join('');

  return `
    <div class="kot-ticket bg-white text-slate-900 p-6 rounded-2xl shadow-lg border-4 border-slate-900 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-3 border-b-2 border-slate-900">
        <div class="text-2xl font-black uppercase text-slate-950 tracking-wider">*** KITCHEN TICKET ***</div>
        <div class="text-xs font-bold text-slate-700 mt-1">MODE: ${order.orderType || 'TAKEOUT'}</div>
      </div>

      <div class="py-3 border-b-2 border-slate-900 text-xs font-bold space-y-1">
        <div class="flex justify-between text-base">
          <span>Ticket #:</span>
          <span class="font-black text-slate-950">${order.id}</span>
        </div>
        ${order.tableName ? `
          <div class="flex justify-between text-base bg-slate-950 text-white px-2 py-1 rounded">
            <span>TABLE:</span>
            <span class="font-black text-amber-300 tracking-wider">🍽️ ${order.tableName}</span>
          </div>
        ` : ''}
        <div class="flex justify-between">
          <span>Customer:</span>
          <span>${order.customerName || 'Takeout'}</span>
        </div>
        <div class="flex justify-between text-slate-500">
          <span>Time:</span>
          <span>${formatDate(order.timestamp)}</span>
        </div>
      </div>

      <div class="py-2 font-black uppercase text-xs text-slate-500 border-b border-slate-300">
        Item Instructions
      </div>

      <div>
        ${itemsHtml}
      </div>

      <div class="pt-4 text-center text-xs font-black uppercase text-slate-500">
        *** BARISTA / KITCHEN COPY ***
      </div>
    </div>
  `;
}

export function renderStationKotHtml(order, station = 'ALL') {
  const stationItems = (order.items || []).filter(item => {
    if (station === 'ALL' || station === 'EXPO') return true;
    return getItemStation(item) === station;
  });

  const stationLabel = station === 'BARISTA' ? '*** BARISTA STATION CHIT ***'
    : station === 'BAKERY' ? '*** BAKERY STATION CHIT ***'
    : station === 'GRILL' ? '*** GRILL STATION CHIT ***'
    : station === 'PIZZA' ? '*** PIZZA OVEN CHIT ***'
    : station === 'KITCHEN' ? '*** HOT KITCHEN CHIT ***'
    : '*** KITCHEN ORDER TICKET ***';

  const itemsByCourse = {};
  stationItems.forEach(item => {
    const course = getItemCourse(item);
    if (!itemsByCourse[course]) itemsByCourse[course] = [];
    itemsByCourse[course].push(item);
  });

  const firedCourses = order.firedCourses || { DRINKS: true, STARTER: true, MAINS: true, DESSERT: true };

  const courseSectionsHtml = Object.keys(itemsByCourse).map(courseKey => {
    const courseItems = itemsByCourse[courseKey];
    const isFired = firedCourses[courseKey] !== false;
    const courseName = courseKey === 'STARTER' ? '🥗 STARTERS'
      : courseKey === 'MAINS' ? '🍽️ MAINS / ENTREES'
      : courseKey === 'DESSERT' ? '🍰 DESSERT'
      : '☕ DRINKS / BAR';
    const statusTag = isFired ? '[FIRED]' : '[ON HOLD - DO NOT PREP]';

    return `
      <div class="mt-2 mb-1 pb-1 border-b-2 border-slate-900">
        <div class="flex justify-between items-center bg-slate-100 px-2 py-0.5 text-xs font-black uppercase text-slate-950">
          <span>${courseName}</span>
          <span class="${isFired ? 'text-slate-900' : 'text-red-700 bg-red-100 px-1 rounded'}">${statusTag}</span>
        </div>
        ${courseItems.map(item => `
          <div class="py-1.5 border-b border-dashed border-slate-300 text-sm last:border-b-0">
            <div class="flex justify-between items-start font-black text-slate-950 text-base">
              <span>${item.qty}x ${item.name}${item.variantName ? ` (${item.variantName})` : ''}</span>
            </div>
            ${item.modifiers && item.modifiers.length > 0 ? `
              <div class="text-xs font-bold text-slate-900 bg-amber-100 p-1 rounded mt-0.5 border border-amber-300">
                ${item.modifiers.map(m => `⚡ ${m.name}`).join('<br/>')}
              </div>
            ` : ''}
            ${item.prepNotes ? `
              <div class="text-xs font-extrabold text-orange-600 italic mt-0.5">
                📝 "${item.prepNotes}"
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }).join('');

  return `
    <div class="kot-ticket bg-white text-slate-900 p-6 rounded-2xl shadow-lg border-4 border-slate-900 max-w-sm mx-auto font-mono text-sm">
      <div class="text-center pb-3 border-b-2 border-slate-900">
        <div class="text-xl font-black uppercase text-slate-950 tracking-wider">${stationLabel}</div>
        <div class="text-xs font-bold text-slate-700 mt-1">MODE: ${order.orderType || 'TAKEOUT'}</div>
      </div>

      <div class="py-3 border-b-2 border-slate-900 text-xs font-bold space-y-1">
        <div class="flex justify-between text-base">
          <span>Ticket #:</span>
          <span class="font-black text-slate-950">${order.id}</span>
        </div>
        ${order.tableName ? `
          <div class="flex justify-between text-base bg-slate-950 text-white px-2 py-1 rounded">
            <span>TABLE:</span>
            <span class="font-black text-amber-300 tracking-wider">🍽️ ${order.tableName}</span>
          </div>
        ` : ''}
        <div class="flex justify-between">
          <span>Customer:</span>
          <span>${order.customerName || 'Takeout'}</span>
        </div>
        <div class="flex justify-between text-slate-500">
          <span>Time:</span>
          <span>${formatDate(order.timestamp)}</span>
        </div>
      </div>

      <div class="py-2 font-black uppercase text-xs text-slate-500 border-b border-slate-300 flex justify-between">
        <span>Station Items</span>
        <span>${stationItems.length} item(s)</span>
      </div>

      <div>
        ${stationItems.length > 0 ? courseSectionsHtml : '<div class="py-6 text-center text-slate-400 font-bold italic">No items for this station in this order</div>'}
      </div>

      <div class="pt-4 text-center text-xs font-black uppercase text-slate-500">
        *** ${station} COPY ***
      </div>
    </div>
  `;
}

export function openStationChitModal(order, initialStation = 'ALL') {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  let currentStation = initialStation;

  const stationButtons = [
    { id: 'ALL', label: 'All' },
    { id: 'BARISTA', label: '☕ Barista' },
    { id: 'KITCHEN', label: '🍳 Kitchen' },
    { id: 'BAKERY', label: '🥐 Bakery' },
    { id: 'GRILL', label: '🔥 Grill' },
    { id: 'PIZZA', label: '🍕 Pizza' },
  ];

  const renderModal = () => `
    <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div class="${modalClasses.base} max-w-lg w-full p-6 flex flex-col max-h-[90vh]">
        <div class="flex justify-between items-center pb-3 border-b border-slate-200">
          <div>
            <h3 class="font-extrabold text-slate-900 text-lg">Station Kitchen Chit</h3>
            <p class="text-xs text-slate-400">Print station-specific tickets for line cooks &amp; baristas</p>
          </div>
          <button id="close-station-chit-btn" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-500 transition">✕</button>
        </div>

        <div class="flex gap-1.5 my-3 p-1 bg-slate-200/70 rounded-2xl flex-wrap">
          ${stationButtons.map(s => `
            <button data-station-chit-tab="${s.id}" class="flex-1 py-1.5 px-2 rounded-xl font-extrabold text-xs transition cursor-pointer ${currentStation === s.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
              ${s.label}
            </button>
          `).join('')}
        </div>

        <div class="flex-1 overflow-y-auto py-2" id="printable-receipt-area">
          ${renderStationKotHtml(order, currentStation)}
        </div>

        <div class="pt-4 border-t border-slate-200 flex gap-2">
          <button id="direct-print-chit-btn" class="flex-1 h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition shadow-md cursor-pointer" title="Print directly to ESC/POS thermal printer">
            <span>⚡ Direct Print</span>
          </button>
          <button id="print-now-chit-btn" class="flex-1 h-11 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition shadow-md cursor-pointer" title="Browser Print">
            <span>🖨️ 80mm</span>
          </button>
          <button id="done-chit-btn" class="h-11 px-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition cursor-pointer">
            Done
          </button>
        </div>
      </div>
    </div>
  `;

  modalContainer.innerHTML = renderModal();

  const attachListeners = () => {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-station-chit-btn')?.addEventListener('click', closeModal);
    document.getElementById('done-chit-btn')?.addEventListener('click', closeModal);

    modalContainer.querySelectorAll('[data-station-chit-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentStation = btn.getAttribute('data-station-chit-tab');
        modalContainer.innerHTML = renderModal();
        attachListeners();
      });
    });

    document.getElementById('direct-print-chit-btn')?.addEventListener('click', async () => {
      try {
        await thermalHardware.printStationChit(order, currentStation);
      } catch (err) {
        toast.info('Direct printer not connected. Using browser print.');
        window.print();
      }
    });

    document.getElementById('print-now-chit-btn')?.addEventListener('click', () => {
      window.print();
    });
  };

  attachListeners();
}

export function renderDriverRunSheetHtml(order) {
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const outlet = (store.outlets || []).find(o => o.id === (order.outletId || settings.activeOutletId)) || {};
  const shopName = outlet.name || settings.shopName || 'BoliFlow Cafe';
  const shopPhone = outlet.phone || settings.shopPhone || '';
  const isPaid = (order.paymentMethod || '').toLowerCase() !== 'cod';

  return `
    <div class="thermal-receipt bg-white text-slate-900 p-6 rounded-2xl shadow-lg border-2 border-slate-900 max-w-md mx-auto font-sans text-xs">
      <!-- Run Sheet Header -->
      <div class="border-b-2 border-slate-900 pb-3 text-center">
        <div class="text-xl font-black uppercase tracking-tight text-slate-950 flex items-center justify-center gap-1.5">
          <span>🛵</span> <span>DRIVER RUN SHEET</span>
        </div>
        <div class="text-[11px] font-bold text-slate-600 mt-0.5">${shopName} ${shopPhone ? `• Tel: ${shopPhone}` : ''}</div>
        <div class="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-black uppercase ${order.deliveryStatus === 'DELIVERED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
          <span>Status: ${order.deliveryStatus || 'PENDING_DISPATCH'}</span>
        </div>
      </div>

      <!-- Dispatch & Driver Info -->
      <div class="py-3 border-b border-dashed border-slate-300 grid grid-cols-2 gap-2 text-slate-700">
        <div>
          <span class="block text-[10px] font-bold text-slate-400 uppercase">Driver</span>
          <span class="font-black text-slate-900 text-sm">${order.driverName || 'Unassigned'}</span>
        </div>
        <div>
          <span class="block text-[10px] font-bold text-slate-400 uppercase">Order #</span>
          <span class="font-black text-slate-900 text-sm">${order.id}</span>
        </div>
        <div>
          <span class="block text-[10px] font-bold text-slate-400 uppercase">Dispatched At</span>
          <span class="font-bold">${order.dispatchedAt ? formatDate(order.dispatchedAt) : 'Ready at Store'}</span>
        </div>
        <div>
          <span class="block text-[10px] font-bold text-slate-400 uppercase">Order Placed</span>
          <span class="font-bold">${formatDate(order.timestamp)}</span>
        </div>
      </div>

      <!-- Customer & Drop-off Location -->
      <div class="py-3 border-b-2 border-slate-900 space-y-1.5 bg-slate-50/80 -mx-6 px-6">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-black uppercase tracking-wider text-slate-400">Customer Drop-off</span>
          ${order.customerPhone ? `<a href="tel:${order.customerPhone}" class="text-[11px] font-extrabold text-blue-600 hover:underline">📞 ${order.customerPhone}</a>` : ''}
        </div>
        <div class="font-black text-slate-900 text-base">${order.customerName || 'Customer'}</div>
        <div class="text-xs font-bold text-slate-800 bg-white p-2.5 rounded-xl border border-slate-200">
          📍 ${order.deliveryAddress || 'No address provided'}
        </div>
        ${order.deliveryNotes ? `
          <div class="text-[11px] font-semibold text-amber-900 bg-amber-50 p-2 rounded-lg border border-amber-200">
            📝 Note: "${order.deliveryNotes}"
          </div>
        ` : ''}
      </div>

      <!-- Items Checklist -->
      <div class="py-3 border-b border-dashed border-slate-300">
        <div class="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">Package Items Checklist</div>
        <div class="space-y-1.5">
          ${(order.items || []).map(item => `
            <div class="flex items-start justify-between text-xs">
              <div class="flex items-start gap-1.5 flex-1 pr-2">
                <span class="font-black text-slate-900">[ ] ${item.qty}x</span>
                <div>
                  <span class="font-bold text-slate-800">${item.name}${item.variantName ? ` (${item.variantName})` : ''}</span>
                  ${item.modifiers && item.modifiers.length > 0 ? `
                    <div class="text-[10px] text-slate-500">${item.modifiers.map(m => m.name).join(', ')}</div>
                  ` : ''}
                </div>
              </div>
              <span class="font-bold text-slate-700 shrink-0">${formatCurrency(item.total, symbol)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Financials & COD -->
      <div class="py-3 border-b-2 border-slate-900 text-xs space-y-1">
        <div class="flex justify-between text-slate-600">
          <span>Items Subtotal</span>
          <span class="font-bold">${formatCurrency(order.subtotal || 0, symbol)}</span>
        </div>
        ${Number(order.deliveryFee) > 0 ? `
          <div class="flex justify-between text-slate-600">
            <span>Delivery Fee</span>
            <span class="font-bold">${formatCurrency(order.deliveryFee, symbol)}</span>
          </div>
        ` : ''}
        <div class="flex justify-between items-center text-sm font-black text-slate-900 pt-1.5 border-t border-slate-200">
          <span>Total Order Value</span>
          <span>${formatCurrency(order.total || 0, symbol)}</span>
        </div>
        <div class="mt-2 p-2.5 rounded-xl border-2 ${isPaid ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-400 bg-amber-50 text-amber-950'} flex items-center justify-between font-black text-xs">
          <span>Payment Terms</span>
          <span>${isPaid ? `✓ PAID IN ADVANCE (${(order.paymentMethod || 'CARD').toUpperCase()})` : `💵 CASH ON DELIVERY: COLLECT ${formatCurrency(order.total || 0, symbol)}`}</span>
        </div>
      </div>

      <!-- Recipient Signature -->
      <div class="pt-4 pb-2">
        <div class="text-[10px] font-black uppercase text-slate-400 mb-6">Customer Delivery Confirmation:</div>
        <div class="border-b-2 border-slate-400 border-dashed mb-1"></div>
        <div class="flex justify-between text-[10px] font-bold text-slate-400">
          <span>Recipient Signature</span>
          <span>Date &amp; Time</span>
        </div>
      </div>
    </div>
  `;
}

export function openDriverRunSheetModal(order) {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  const renderModal = () => `
    <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div class="${modalClasses.base} max-w-lg w-full p-6 flex flex-col max-h-[90vh]">
        <div class="flex justify-between items-center pb-3 border-b border-slate-200">
          <div>
            <h3 class="font-extrabold text-slate-900 text-lg flex items-center gap-2">
              <span>🛵</span> <span>Driver Run Sheet Manifest</span>
            </h3>
            <p class="text-xs text-slate-400">Delivery dispatch documentation for courier &amp; customer sign-off</p>
          </div>
          <button id="close-run-sheet-btn" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-500 transition">✕</button>
        </div>

        <div class="flex-1 overflow-y-auto py-3" id="printable-receipt-area">
          ${renderDriverRunSheetHtml(order)}
        </div>

        <div class="pt-4 border-t border-slate-200 flex gap-2">
          <button id="print-run-sheet-btn" class="flex-1 h-11 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-orange-500/25 cursor-pointer">
            <span>🖨️ Print Manifest</span>
          </button>
          <button id="copy-run-sheet-btn" class="h-11 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs flex items-center gap-1.5 transition cursor-pointer" title="Copy text for SMS/WhatsApp to driver">
            <span>📋 Copy Details</span>
          </button>
          <button id="done-run-sheet-btn" class="h-11 px-4 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition cursor-pointer">
            Done
          </button>
        </div>
      </div>
    </div>
  `;

  modalContainer.innerHTML = renderModal();

  const attachListeners = () => {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-run-sheet-btn')?.addEventListener('click', closeModal);
    document.getElementById('done-run-sheet-btn')?.addEventListener('click', closeModal);

    document.getElementById('print-run-sheet-btn')?.addEventListener('click', () => {
      window.print();
    });

    document.getElementById('copy-run-sheet-btn')?.addEventListener('click', () => {
      const text = [
        `🛵 DELIVERY RUN SHEET — ${order.id}`,
        `Customer: ${order.customerName || 'Customer'}`,
        `Phone: ${order.customerPhone || 'N/A'}`,
        `Address: ${order.deliveryAddress || 'N/A'}`,
        order.deliveryNotes ? `Notes: ${order.deliveryNotes}` : '',
        `Total: $${order.total} (${order.paymentMethod === 'cash' ? 'COLLECT CASH' : 'PAID'})`,
        `Driver: ${order.driverName || 'Unassigned'}`
      ].filter(Boolean).join('\n');

      navigator.clipboard.writeText(text).then(() => {
        toast.success('Delivery details copied to clipboard!');
      }).catch(() => {
        toast.info('Delivery details ready');
      });
    });
  };

  attachListeners();
}

export function openReceiptModal(order) {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  let currentTab = 'customer'; // 'customer' or 'kot'

  // Inject thermal print CSS if not already present
  if (!document.getElementById('thermal-print-css')) {
    const style = document.createElement('style');
    style.id = 'thermal-print-css';
    style.textContent = `
      @media print {
        body * { visibility: hidden !important; }
        #printable-receipt-area, #printable-receipt-area * { visibility: visible !important; }
        #printable-receipt-area {
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          width: 80mm !important;
          margin: 0 !important;
          padding: 2mm !important;
          background: white !important;
          box-shadow: none !important;
          border: none !important;
          border-radius: 0 !important;
          max-height: none !important;
          overflow: visible !important;
        }
        .thermal-receipt {
          width: 80mm !important;
          max-width: 80mm !important;
          min-width: 80mm !important;
          padding: 2mm 3mm !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          font-size: 11px !important;
          line-height: 1.3 !important;
          color: #000 !important;
          background: white !important;
        }
        .thermal-receipt .receipt-logo {
          max-height: 14mm !important;
          max-width: 38mm !important;
          object-fit: contain !important;
          display: block !important;
          margin: 0 auto 2mm auto !important;
          filter: grayscale(100%) contrast(120%);
        }
        .thermal-receipt .text-xl { font-size: 14px !important; }
        .thermal-receipt .text-base { font-size: 12px !important; }
        .thermal-receipt .text-xs { font-size: 9px !important; }
        .thermal-receipt .text-\[10px\] { font-size: 8px !important; }
        .thermal-receipt .pb-4 { padding-bottom: 2mm !important; }
        .thermal-receipt .py-1 { padding-top: 1mm !important; padding-bottom: 1mm !important; }
        .thermal-receipt .py-1\.5 { padding-top: 1mm !important; padding-bottom: 1mm !important; }
        .thermal-receipt .py-2 { padding-top: 1.5mm !important; padding-bottom: 1.5mm !important; }
        .thermal-receipt .py-3 { padding-top: 2mm !important; padding-bottom: 2mm !important; }
        .thermal-receipt .py-4 { padding-top: 2mm !important; padding-bottom: 2mm !important; }
        .thermal-receipt .pt-4 { padding-top: 2mm !important; }
        .thermal-receipt .p-6 { padding: 2mm 3mm !important; }
        .thermal-receipt .rounded-2xl { border-radius: 0 !important; }
        .thermal-receipt .shadow-lg { box-shadow: none !important; }
        .thermal-receipt .border { border: none !important; }
        .thermal-receipt .border-dashed { border-style: none !important; }
        .thermal-receipt .inline-block { display: inline !important; }
        .thermal-receipt .mb-1 { margin-bottom: 0.5mm !important; }
        .thermal-receipt .mt-1 { margin-top: 0.5mm !important; }
        .thermal-receipt .mt-2 { margin-top: 1mm !important; }
        .thermal-receipt .mt-3 { margin-top: 1.5mm !important; }
        .thermal-receipt .pt-2 { padding-top: 1.5mm !important; }
        .thermal-receipt .py-1\.5 > .flex { gap: 1mm !important; }
        .thermal-receipt .bg-orange-50 { background: transparent !important; }
        .thermal-receipt .py-1\.5 { border-bottom: 0.5px dashed #999 !important; }
      }
    `;
    document.head.appendChild(style);
  }

  const renderModal = () => `
    <div class="${modalClasses.overlay}">
      <div class="bg-slate-100 rounded-3xl p-6 max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl animate-scale-up">
        <!-- Header -->
        <div class="flex items-center justify-between pb-4 border-b border-slate-200">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold">
              🧾
            </div>
            <div>
              <h3 class="font-bold text-slate-900">Receipt</h3>
              <p class="text-xs text-slate-500">Order ${order.id}</p>
            </div>
          </div>
          <button id="close-receipt-btn" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-500 transition">✕</button>
        </div>

        <!-- Ticket Type Tabs -->
        <div class="flex gap-2 my-3 p-1 bg-slate-200/70 rounded-2xl">
          <button id="tab-cust-receipt" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition ${currentTab === 'customer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
            📄 Receipt
          </button>
          <button id="tab-digital-receipt" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition ${currentTab === 'digital' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
            📱 Mobile / QR
          </button>
          <button id="tab-kot-receipt" class="flex-1 py-2 rounded-xl font-extrabold text-xs transition ${currentTab === 'kot' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">
            👨‍🍳 Kitchen
          </button>
        </div>

        <!-- Printable View -->
        <div class="flex-1 overflow-y-auto py-2" id="printable-receipt-area">
          ${currentTab === 'customer' ? renderReceiptHtml(order) : currentTab === 'kot' ? renderKotHtml(order) : renderDigitalReceiptHtml(order)}
        </div>

        <!-- Actions -->
        <div class="pt-4 border-t border-slate-200 flex flex-wrap gap-2">
          <button id="direct-print-btn" class="flex-1 min-w-[110px] h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition shadow-md cursor-pointer" title="Print directly to USB/Serial ESC/POS thermal printer">
            <span>⚡ Direct</span>
          </button>
          <button id="print-now-btn" class="flex-1 min-w-[100px] h-11 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-orange-500/25 cursor-pointer" title="Browser Print Dialog">
            <span>🖨️ 80mm</span>
          </button>
          <button id="open-digital-tab-btn" class="h-11 px-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 font-extrabold text-xs flex items-center gap-1 transition cursor-pointer" title="Mobile QR / Email">
            <span>📱 Digital</span>
          </button>
          <button id="kick-drawer-btn" class="h-11 px-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold text-xs flex items-center gap-1 transition cursor-pointer" title="Trigger cash drawer kick pulse">
            <span>💵 Drawer</span>
          </button>
          <button id="download-jpg-btn" class="h-11 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1 transition cursor-pointer" title="Download receipt as JPG image">
            <span>📥 JPG</span>
          </button>
          <button id="done-receipt-btn" class="h-11 px-3.5 rounded-2xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs hover:bg-slate-50 transition cursor-pointer">
            Done
          </button>
        </div>
      </div>
    </div>
  `;

  modalContainer.innerHTML = renderModal();

  const attachListeners = () => {
    const closeModal = () => { modalContainer.innerHTML = ''; };
    document.getElementById('close-receipt-btn')?.addEventListener('click', closeModal);
    document.getElementById('done-receipt-btn')?.addEventListener('click', closeModal);

    document.getElementById('tab-cust-receipt')?.addEventListener('click', () => {
      currentTab = 'customer';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    document.getElementById('tab-digital-receipt')?.addEventListener('click', () => {
      currentTab = 'digital';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    document.getElementById('open-digital-tab-btn')?.addEventListener('click', () => {
      currentTab = 'digital';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    document.getElementById('tab-kot-receipt')?.addEventListener('click', () => {
      currentTab = 'kot';
      modalContainer.innerHTML = renderModal();
      attachListeners();
    });

    // Render real QR codes on paper receipt canvas and digital modal canvas
    const drawQRCodes = () => {
      const receiptUrl = generateDigitalReceiptUrl(order);
      const paperCanvas = document.getElementById('receipt-paper-qr');
      const digitalCanvas = document.getElementById('digital-modal-qr');

      if (typeof QRCode !== 'undefined' && QRCode.toCanvas) {
        if (paperCanvas) {
          QRCode.toCanvas(paperCanvas, receiptUrl, { width: 80, margin: 1 }, (err) => {
            if (err) console.warn('Paper QR error:', err);
          });
        }
        if (digitalCanvas) {
          QRCode.toCanvas(digitalCanvas, receiptUrl, { width: 176, margin: 1 }, (err) => {
            if (err) console.warn('Digital QR error:', err);
          });
        }
      } else {
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(receiptUrl)}`;
        if (digitalCanvas && digitalCanvas.parentElement) {
          digitalCanvas.parentElement.innerHTML = `<img src="${qrImgUrl}" alt="Receipt QR" class="w-44 h-44 rounded-xl shadow-xs mx-auto" /><div class="text-[11px] font-bold text-orange-600 mt-2 flex items-center justify-center gap-1"><span>📷 Scan with phone camera</span></div>`;
        }
        if (paperCanvas && paperCanvas.parentElement) {
          paperCanvas.parentElement.innerHTML = `<img src="${qrImgUrl}" alt="Receipt QR" class="w-20 h-20 mx-auto block" /><div class="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">Scan for E-Receipt</div>`;
        }
      }
    };

    setTimeout(drawQRCodes, 10);

    // Copy digital receipt link
    document.getElementById('copy-receipt-link-btn')?.addEventListener('click', async () => {
      const input = document.getElementById('receipt-link-input');
      if (input) {
        input.select();
        try {
          await navigator.clipboard.writeText(input.value);
          const btn = document.getElementById('copy-receipt-link-btn');
          const orig = btn.textContent;
          btn.textContent = 'Copied!';
          btn.classList.add('bg-emerald-600');
          toast.success('Digital receipt link copied to clipboard!');
          setTimeout(() => {
            btn.textContent = orig;
            btn.classList.remove('bg-emerald-600');
          }, 2000);
        } catch {
          document.execCommand('copy');
          toast.success('Link copied!');
        }
      }
    });

    // Send digital receipt via email
    document.getElementById('send-digital-email-btn')?.addEventListener('click', async () => {
      const emailInput = document.getElementById('digital-email-input');
      const statusEl = document.getElementById('email-send-status');
      const sendBtn = document.getElementById('send-digital-email-btn');
      const email = (emailInput?.value || '').trim();

      if (!email || !email.includes('@')) {
        alert('Please enter a valid email address.');
        emailInput?.focus();
        return;
      }

      sendBtn.disabled = true;
      const origBtn = sendBtn.innerHTML;
      sendBtn.innerHTML = '<span>Sending...</span>';
      if (statusEl) statusEl.textContent = 'Contacting mail server...';

      try {
        let sent = false;
        if (api.getToken() && api.isOnline()) {
          try {
            const res = await api.emailReceipt(order.id, email, order.customerName);
            if (res && res.success) sent = true;
          } catch (e) {
            console.warn('[Receipt] Backend email service error, fallback to mailto:', e);
          }
        }

        if (sent) {
          if (statusEl) statusEl.innerHTML = `<span class="text-emerald-600 font-bold">✓ Digital receipt sent to ${email}!</span>`;
          toast.success(`Digital receipt emailed to ${email}`);
        } else {
          const receiptUrl = generateDigitalReceiptUrl(order);
          const subject = encodeURIComponent(`Receipt from ${store.settings?.shopName || 'BoliFlow'} - Order #${order.id}`);
          const body = encodeURIComponent(`Hello ${order.customerName || 'Valued Customer'},\n\nThank you for your visit! Here is your digital receipt:\n${receiptUrl}\n\nTotal Paid: ${formatCurrency(order.total, store.settings?.currencySymbol || '$')}\n\nHave a great day!`);
          window.open(`mailto:${email}?subject=${subject}&body=${body}`, '_blank');
          if (statusEl) statusEl.innerHTML = `<span class="text-blue-600 font-medium">Opened mail app with digital receipt for ${email}</span>`;
          toast.info('Opened mail app with receipt details');
        }
      } catch (err) {
        alert('Could not send email: ' + err.message);
      } finally {
        sendBtn.disabled = false;
        sendBtn.innerHTML = origBtn;
      }
    });

    // Direct ESC/POS Print
    document.getElementById('direct-print-btn')?.addEventListener('click', async () => {
      try {
        if (!thermalHardware.isConnected()) {
          const useUsb = confirm('Connect to USB Thermal Printer? (Click OK for USB, Cancel for Serial)');
          if (useUsb) {
            await thermalHardware.connectWebUSB();
          } else {
            await thermalHardware.connectWebSerial();
          }
        }
        await thermalHardware.printDirect(order);
      } catch (err) {
        if (err.name !== 'NotFoundError' && !err.message.includes('cancelled')) {
          alert('Direct print error: ' + err.message + '\nFalling back to browser print.');
          window.print();
        }
      }
    });

    // Hardware Cash Drawer Kick
    document.getElementById('kick-drawer-btn')?.addEventListener('click', async () => {
      await thermalHardware.kickDrawer();
    });

    // Print (80mm thermal)
    document.getElementById('print-now-btn')?.addEventListener('click', () => {
      window.print();
    });

    // Download as JPG
    document.getElementById('download-jpg-btn')?.addEventListener('click', async () => {
      const area = document.getElementById('printable-receipt-area');
      if (!area || typeof html2canvas === 'undefined') {
        alert('JPG export not available. Please try again.');
        return;
      }
      const btn = document.getElementById('download-jpg-btn');
      const origText = btn.innerHTML;
      btn.innerHTML = '<span class="animate-pulse">Generating JPG...</span>';
      btn.disabled = true;
      try {
        const canvas = await html2canvas(area.querySelector('.thermal-receipt') || area, {
          scale: 3,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
        });
        const link = document.createElement('a');
        link.download = `BoliFlow_Receipt_${order.id || Date.now()}.jpg`;
        link.href = canvas.toDataURL('image/jpeg', 0.95);
        link.click();
      } catch (err) {
        console.error('[Receipt] JPG export failed:', err);
        alert('Failed to generate JPG. Please try again.');
      } finally {
        btn.innerHTML = origText;
        btn.disabled = false;
      }
    });
  };

  attachListeners();
}

// ── Automated Barcode / Label Printing ──────────────────────────────────────────

export function renderBarcodeLabelHtml(product, options = {}) {
  const settings = store.settings || {};
  const symbol = settings.currencySymbol || '$';
  const shopName = settings.shopName || 'BoliFlow Cafe';
  const barcodeValue = product.barcode || product.sku || product.id || '10001';
  const priceVal = options.price !== undefined ? options.price : product.price;
  const showPrice = options.showPrice !== false;
  const showBarcode = options.showBarcode !== false;
  const showPackedDate = options.showPackedDate !== false;
  const expiryDate = options.expiryDate || '';
  const allergens = options.allergens || product.allergens || '';
  const unit = product.unit || '1 pc';

  const barcodeSvg = showBarcode ? generateCode128Svg(barcodeValue, {
    height: 36,
    moduleWidth: 1.4,
    quietZone: 4,
    includeText: true,
    fontSize: 9
  }) : '';

  return `
    <div class="barcode-sticker bg-white text-slate-900 border-2 border-dashed border-slate-300 rounded-xl p-3 w-[220px] max-w-[220px] mx-auto shadow-sm font-sans text-left select-none relative overflow-hidden">
      <!-- Header / Store -->
      <div class="flex items-center justify-between border-b border-slate-100 pb-1 mb-1.5">
        <span class="text-[10px] font-black uppercase tracking-wider text-slate-500 truncate max-w-[130px]">${shopName}</span>
        <span class="text-[9px] font-bold text-slate-400">🏷️ Shelf Tag</span>
      </div>

      <!-- Product Title -->
      <div class="mb-1">
        <div class="font-extrabold text-slate-900 text-xs leading-tight line-clamp-2">${product.name}</div>
        ${options.variantName ? `<div class="text-[10px] font-semibold text-blue-700">Size: ${options.variantName}</div>` : ''}
      </div>

      <!-- Price Block -->
      ${showPrice && priceVal !== undefined ? `
        <div class="flex items-baseline justify-between bg-slate-50 px-2 py-1 rounded-lg border border-slate-200/60 mb-2">
          <span class="text-[10px] font-bold text-slate-400 uppercase">Unit Price</span>
          <span class="text-sm font-black text-slate-950">${formatCurrency(priceVal, symbol)} <span class="text-[10px] text-slate-500 font-normal">/ ${unit}</span></span>
        </div>
      ` : ''}

      <!-- Barcode Graphic -->
      ${showBarcode ? `
        <div class="my-1.5 flex justify-center bg-white p-1 rounded border border-slate-100">
          ${barcodeSvg}
        </div>
      ` : ''}

      <!-- Dates & Allergens Footer -->
      <div class="text-[9px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100">
        <div class="flex justify-between items-center">
          ${showPackedDate ? `<span>Packed: <strong>${formatDate(new Date().toISOString()).slice(0, 10)}</strong></span>` : '<span></span>'}
          ${expiryDate ? `<span class="text-amber-800 font-bold">Exp: ${expiryDate}</span>` : ''}
        </div>
        ${allergens ? `
          <div class="text-[8px] text-amber-900 font-semibold truncate" title="${allergens}">⚠️ ${allergens}</div>
        ` : ''}
      </div>
    </div>
  `;
}

export function openBarcodeLabelModal(productOrList) {
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) return;

  const productList = Array.isArray(productOrList)
    ? productOrList
    : (productOrList ? [productOrList] : (store.products || []));

  if (productList.length === 0) {
    toast.error('No products available for label printing');
    return;
  }

  let selectedProductId = productList[0].id;
  let labelCopies = 1;
  let showPrice = true;
  let showBarcode = true;
  let showPackedDate = true;
  let expiryDays = 7;
  let customAllergens = '';

  const getActiveProduct = () => productList.find(p => p.id === selectedProductId) || productList[0];

  const getExpiryDateStr = (days) => {
    if (!days || days <= 0) return '';
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  };

  const renderModal = () => {
    const product = getActiveProduct();
    const expiryStr = getExpiryDateStr(expiryDays);
    const labelOptions = {
      showPrice,
      showBarcode,
      showPackedDate,
      expiryDate: expiryStr,
      allergens: customAllergens || product.allergens || ''
    };

    modalContainer.innerHTML = `
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
        <div class="${modalClasses.base} max-w-xl w-full p-6 flex flex-col max-h-[92vh]">
          <!-- Modal Header -->
          <div class="flex justify-between items-center pb-3 border-b border-slate-200">
            <div>
              <h3 class="font-extrabold text-slate-900 text-lg flex items-center gap-2">
                <span>🏷️</span> <span>Automated Barcode Label Printing</span>
              </h3>
              <p class="text-xs text-slate-400">Generate 50x30mm retail shelf tags, bakery labels &amp; TSPL thermal stickers</p>
            </div>
            <button id="close-label-modal-btn" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-500 transition cursor-pointer">✕</button>
          </div>

          <!-- Body: Controls & Live Preview -->
          <div class="flex-1 overflow-y-auto py-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Left: Settings & Options -->
            <div class="space-y-3.5 text-left text-xs">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Target Product</label>
                <select
                  id="label-product-select"
                  class="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                >
                  ${productList.map(p => `
                    <option value="${p.id}" ${p.id === selectedProductId ? 'selected' : ''}>
                      ${p.name} (${p.sku || p.barcode || 'No SKU'})
                    </option>
                  `).join('')}
                </select>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block font-bold text-slate-700 mb-1">Print Copies</label>
                  <input
                    id="label-copies-input"
                    type="number"
                    min="1"
                    max="100"
                    value="${labelCopies}"
                    class="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label class="block font-bold text-slate-700 mb-1">Expiry Shelf Life</label>
                  <select
                    id="label-expiry-select"
                    class="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white"
                  >
                    <option value="0" ${expiryDays === 0 ? 'selected' : ''}>None</option>
                    <option value="3" ${expiryDays === 3 ? 'selected' : ''}>+3 Days (Fresh Bakery)</option>
                    <option value="7" ${expiryDays === 7 ? 'selected' : ''}>+7 Days (Pastry / Deli)</option>
                    <option value="14" ${expiryDays === 14 ? 'selected' : ''}>+14 Days (Vacuum Pack)</option>
                    <option value="30" ${expiryDays === 30 ? 'selected' : ''}>+30 Days (Ambient)</option>
                  </select>
                </div>
              </div>

              <div class="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2">
                <span class="block font-extrabold text-[11px] text-slate-700 uppercase tracking-wider">Sticker Elements</span>
                <label class="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="label-toggle-price" ${showPrice ? 'checked' : ''} class="w-4 h-4 rounded text-orange-600" />
                  <span>Include Price (${store.settings?.currencySymbol || '$'})</span>
                </label>
                <label class="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="label-toggle-barcode" ${showBarcode ? 'checked' : ''} class="w-4 h-4 rounded text-orange-600" />
                  <span>Include Vector Barcode (Code 128)</span>
                </label>
                <label class="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="label-toggle-packed" ${showPackedDate ? 'checked' : ''} class="w-4 h-4 rounded text-orange-600" />
                  <span>Include Packed Date</span>
                </label>
              </div>

              <div>
                <label class="block font-bold text-slate-700 mb-1">Allergen / Warning Notice</label>
                <input
                  id="label-allergens-input"
                  type="text"
                  placeholder="e.g. Contains: Wheat, Dairy, Nuts"
                  value="${customAllergens || product.allergens || ''}"
                  class="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <!-- Right: Interactive Live Preview -->
            <div class="flex flex-col items-center justify-center p-4 bg-slate-100/70 border border-slate-200 rounded-2xl text-center">
              <span class="text-[10px] font-black uppercase text-slate-400 mb-3 tracking-wider">Live Sticker Preview (50×30mm)</span>
              <div id="label-preview-wrapper" class="bg-white p-2 rounded-2xl shadow-sm border border-slate-200">
                ${renderBarcodeLabelHtml(product, labelOptions)}
              </div>
              <div class="text-[11px] text-slate-400 mt-2 font-mono">
                SKU: ${product.sku || product.barcode || 'N/A'} · Barcode 128
              </div>
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="pt-3 border-t border-slate-200 flex flex-wrap gap-2 justify-end">
            <button
              id="copy-tspl-btn"
              type="button"
              class="px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Copy raw TSPL commands for Zebra / Xprinter"
            >
              <span>📋</span> <span>Copy TSPL</span>
            </button>
            <button
              id="print-hardware-label-btn"
              type="button"
              class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-extrabold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              title="Send direct raw ESC/POS / TSPL bytes to USB/Serial Thermal Label Printer"
            >
              <span>⚡</span> <span>Hardware Thermal Print</span>
            </button>
            <button
              id="print-browser-label-btn"
              type="button"
              class="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-orange-500/25"
            >
              <span>🖨️</span> <span>Print Labels Sheet (${labelCopies}x)</span>
            </button>
          </div>
        </div>
      </div>
    `;

    attachListeners();
  };

  const attachListeners = () => {
    document.getElementById('close-label-modal-btn')?.addEventListener('click', () => {
      modalContainer.innerHTML = '';
    });

    document.getElementById('label-product-select')?.addEventListener('change', (e) => {
      selectedProductId = e.target.value;
      customAllergens = '';
      renderModal();
    });

    document.getElementById('label-copies-input')?.addEventListener('input', (e) => {
      labelCopies = Math.max(1, parseInt(e.target.value, 10) || 1);
      const printBtn = document.getElementById('print-browser-label-btn');
      if (printBtn) printBtn.innerHTML = `<span>🖨️</span> <span>Print Labels Sheet (${labelCopies}x)</span>`;
    });

    document.getElementById('label-expiry-select')?.addEventListener('change', (e) => {
      expiryDays = parseInt(e.target.value, 10) || 0;
      renderModal();
    });

    document.getElementById('label-toggle-price')?.addEventListener('change', (e) => {
      showPrice = e.target.checked;
      renderModal();
    });

    document.getElementById('label-toggle-barcode')?.addEventListener('change', (e) => {
      showBarcode = e.target.checked;
      renderModal();
    });

    document.getElementById('label-toggle-packed')?.addEventListener('change', (e) => {
      showPackedDate = e.target.checked;
      renderModal();
    });

    document.getElementById('label-allergens-input')?.addEventListener('input', (e) => {
      customAllergens = e.target.value;
      const previewWrapper = document.getElementById('label-preview-wrapper');
      if (previewWrapper) {
        previewWrapper.innerHTML = renderBarcodeLabelHtml(getActiveProduct(), {
          showPrice,
          showBarcode,
          showPackedDate,
          expiryDate: getExpiryDateStr(expiryDays),
          allergens: customAllergens
        });
      }
    });

    // Copy TSPL code
    document.getElementById('copy-tspl-btn')?.addEventListener('click', () => {
      const product = getActiveProduct();
      const tspl = generateTsplLabel(product, {
        copies: labelCopies,
        showPrice,
        showBarcode,
        expiryDate: getExpiryDateStr(expiryDays),
        allergens: customAllergens
      });
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(tspl).then(() => {
          toast.success('Copied TSPL barcode label commands to clipboard!');
        }).catch(() => {
          prompt('TSPL Label Commands:', tspl);
        });
      } else {
        prompt('TSPL Label Commands:', tspl);
      }
    });

    // Direct hardware print
    document.getElementById('print-hardware-label-btn')?.addEventListener('click', async () => {
      const product = getActiveProduct();
      try {
        await thermalHardware.printBarcodeLabel(product, {
          showPrice,
          showBarcode,
          showPackedDate,
          expiryDate: getExpiryDateStr(expiryDays),
          allergens: customAllergens
        });
      } catch (err) {
        toast.info('Direct printer not connected. Using browser label print sheet.');
        document.getElementById('print-browser-label-btn')?.click();
      }
    });

    // Browser label sheet print
    document.getElementById('print-browser-label-btn')?.addEventListener('click', () => {
      const product = getActiveProduct();
      const stickerHtml = renderBarcodeLabelHtml(product, {
        showPrice,
        showBarcode,
        showPackedDate,
        expiryDate: getExpiryDateStr(expiryDays),
        allergens: customAllergens
      });

      const printWin = window.open('', '_blank', 'width=700,height=800');
      if (!printWin) {
        toast.error('Pop-up blocked. Please allow pop-ups to print label stickers.');
        return;
      }

      const stickers = Array(labelCopies).fill(stickerHtml).join('\n');

      printWin.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Labels — ${product.name}</title>
          <style>
            @page { size: auto; margin: 5mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              margin: 0;
              padding: 10px;
              background: #fff;
            }
            .labels-grid {
              display: flex;
              flex-wrap: wrap;
              gap: 8px;
              justify-content: flex-start;
            }
            .barcode-sticker {
              width: 50mm;
              height: 30mm;
              border: 1px dashed #cbd5e1;
              border-radius: 6px;
              padding: 3mm;
              box-sizing: border-box;
              page-break-inside: avoid;
              background: #fff;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            @media print {
              .barcode-sticker { border: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="labels-grid">
            ${stickers}
          </div>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
        </html>
      `);
      printWin.document.close();
    });
  };

  renderModal();
}
