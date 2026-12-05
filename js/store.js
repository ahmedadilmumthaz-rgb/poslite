import { INITIAL_PRODUCTS, INITIAL_CATEGORIES, INITIAL_CUSTOMERS, INITIAL_SETTINGS, MODIFIER_GROUPS, INITIAL_OUTLETS, INITIAL_TENANTS, INITIAL_SUPPLIERS, INITIAL_PURCHASE_ORDERS, INITIAL_STOCK_TRANSFERS, INITIAL_GIFT_CARDS, INITIAL_WAITLIST, INITIAL_DRIVERS, INITIAL_SAMPLE_ORDERS, INITIAL_RESERVATIONS, LOYALTY_TIERS, INITIAL_COMBOS } from './sampleData.js';
import { api } from './api-client.js';
import { offlineDB } from './offline-db.js';
import { bus, EVENTS } from '../src/core/events.js';

const LS = {
  PRODUCTS: 'bolipos_products_v1',
  CATEGORIES: 'bolipos_categories_v1',
  CUSTOMERS: 'bolipos_customers_v1',
  ORDERS: 'bolipos_orders_v1',
  SETTINGS: 'bolipos_settings_v1',
  CLOSINGS: 'bolipos_closings_v1',
  CART: 'bolipos_cart_v1',
  OUTLETS: 'bolipos_outlets_v1',
  TENANTS: 'bolipos_tenants_v1',
  MODIFIER_GROUPS: 'bolipos_modgroups_v1',
  PAYMENTS: 'bolipos_payments_v1',
  CREDITS: 'bolipos_credits_v1',
  EXPENSES: 'bolipos_expenses_v1',
  SUPPLIERS: 'bolipos_suppliers_v1',
  PURCHASE_ORDERS: 'bolipos_purchase_orders_v1',
  TRANSFERS: 'bolipos_transfers_v1',
  GIFT_CARDS: 'bolipos_gift_cards_v1',
  WAITLIST: 'bolipos_waitlist_v1',
  DRIVERS: 'bolipos_drivers_v1',
  RESERVATIONS: 'bolipos_reservations_v1',
  TABLE_STATES: 'bolipos_tablestates_v1',
  CARD_BATCHES: 'bolipos_card_batches_v1',
  AGGREGATOR_ORDERS: 'bolipos_aggregator_orders_v1',
  COMBOS: 'bolipos_combos_v1',
};

const PAYMENT_METHOD_IDS = {
  cash: 'Cash',
  card: 'Card',
  qr: 'QR Pay',
  bankTransfer: 'Bank Transfer',
  account: 'Customer Account',
  giftCard: 'Gift Card',
};

const DEFAULT_PAYMENT_METHODS = {
  cash: true,
  card: true,
  qr: true,
  bankTransfer: true,
  account: true,
  giftCard: true,
};

// Normalize frontend payment method -> backend PaymentMethod enum
const PAYMENT_METHOD_MAP = {
  cash: 'CASH',
  card: 'CARD',
  qr: 'QR_PAY',
  'qr_pay': 'QR_PAY',
  'bank_transfer': 'BANK_TRANSFER',
  bankTransfer: 'BANK_TRANSFER',
  bank: 'BANK_TRANSFER',
  account: 'ACCOUNT',
  'customer_account': 'ACCOUNT',
  giftCard: 'GIFT_CARD',
  'gift_card': 'GIFT_CARD',
  other: 'OTHER',
  split: 'OTHER',
};

function normalizePaymentMethod(method) {
  const key = String(method || 'cash').toLowerCase();
  return PAYMENT_METHOD_MAP[key] || 'CASH';
}

function isUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

const cfdChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('boliflow_cfd') : null;

class Store {
  constructor() {
    this.listeners = [];
    this._ready = false;
    this.init();
  }

  init() {
    this.products = this.lsLoad(LS.PRODUCTS, INITIAL_PRODUCTS);
    this.categories = this.lsLoad(LS.CATEGORIES, INITIAL_CATEGORIES);
    this.customers = this.lsLoad(LS.CUSTOMERS, INITIAL_CUSTOMERS);
    this.outlets = this.lsLoad(LS.OUTLETS, INITIAL_OUTLETS);
    this.tenants = this.lsLoad(LS.TENANTS, INITIAL_TENANTS);
    this.modifierGroups = this.lsLoad(LS.MODIFIER_GROUPS, MODIFIER_GROUPS);
    this.orders = this.lsLoad(LS.ORDERS, INITIAL_SAMPLE_ORDERS);
    // Ensure existing delivery orders have deliveryStatus initialized
    (this.orders || []).forEach(o => {
      if (o.orderType === 'DELIVERY' && !o.deliveryStatus) {
        o.deliveryStatus = 'PENDING_DISPATCH';
      }
    });
    this.settings = this.lsLoad(LS.SETTINGS, INITIAL_SETTINGS);
    this.payments = this.lsLoad(LS.PAYMENTS, []);
    this.closings = this.lsLoad(LS.CLOSINGS, []);
    this.expenses = this.lsLoad(LS.EXPENSES, []);
    this.suppliers = this.lsLoad(LS.SUPPLIERS, INITIAL_SUPPLIERS);
    this.purchaseOrders = this.lsLoad(LS.PURCHASE_ORDERS, INITIAL_PURCHASE_ORDERS);
    this.stockTransfers = this.lsLoad(LS.TRANSFERS, INITIAL_STOCK_TRANSFERS);
    this.giftCards = this.lsLoad(LS.GIFT_CARDS, INITIAL_GIFT_CARDS);
    this.waitlist = this.lsLoad(LS.WAITLIST, INITIAL_WAITLIST);
    this.drivers = this.lsLoad(LS.DRIVERS, INITIAL_DRIVERS);
    this.reservations = this.lsLoad(LS.RESERVATIONS, INITIAL_RESERVATIONS);
    this.tableStates = this.lsLoad(LS.TABLE_STATES, {});
    this.cardBatches = this.lsLoad(LS.CARD_BATCHES, []);
    this.aggregatorOrders = this.lsLoad(LS.AGGREGATOR_ORDERS, []);
    this.combos = this.lsLoad(LS.COMBOS, INITIAL_COMBOS);
    this.outletIdMap = {}; // local outlet id -> backend outlet UUID
    this.cart = this.lsLoad(LS.CART, {
      orderType: 'TAKEOUT', pickupNotes: '', customerPhone: '', tableId: null, tableName: null,
      deliveryAddress: '', deliveryNotes: '', deliveryFee: 0,
      isRush: false, priorityNotes: '',
      items: [], customerId: '', discountType: 'fixed', discountValue: 0, paymentMethod: 'cash',
      redeemedPoints: 0, loyaltyDiscount: 0, promoCode: null, promoDiscount: 0, tip: 0,
      giftCardNumber: null, giftCardDiscount: 0,
    });
  }

  // ── IndexedDB + localStorage persistence ──

  async loadFromDB() {
    try {
      const [products, categories, customers, orders, settings, payments, expenses] = await Promise.all([
        offlineDB.getAll('products'),
        offlineDB.getAll('categories'),
        offlineDB.getAll('customers'),
        offlineDB.getAll('orders'),
        offlineDB.getAll('settings'),
        offlineDB.getAll('payments'),
        offlineDB.getAll('expenses'),
      ]);

      if (products.length > 0) {
        this.products = products;
        this.lsSave(LS.PRODUCTS, products);
      }
      if (categories.length > 0) {
        this.categories = categories;
        this.lsSave(LS.CATEGORIES, categories);
      }
      if (customers.length > 0) {
        this.customers = customers;
        this.lsSave(LS.CUSTOMERS, customers);
      }
      if (orders.length > 0) {
        this.orders = orders;
        this.lsSave(LS.ORDERS, orders);
      }
      if (settings.length > 0) {
        const settingsObj = settings[0]?.value || this.settings;
        this.settings = { ...this.settings, ...settingsObj };
        this.settings.paymentMethods = { ...DEFAULT_PAYMENT_METHODS, ...(this.settings.paymentMethods || {}) };
        this.lsSave(LS.SETTINGS, this.settings);
      }
      if (payments.length > 0) {
        this.payments = payments;
        this.lsSave(LS.PAYMENTS, payments);
      }
      if (expenses && expenses.length > 0) {
        this.expenses = expenses;
        this.lsSave(LS.EXPENSES, expenses);
      }

      this._ready = true;
      this.notify();
      console.log('[Store] Loaded from IndexedDB:', {
        products: this.products.length,
        categories: this.categories.length,
        customers: this.customers.length,
        orders: this.orders.length,
        expenses: this.expenses.length,
      });
    } catch (err) {
      console.warn('[Store] IndexedDB load failed:', err.message);
      this._ready = true;
    }
  }

  async saveToDB(table, data) {
    try {
      if (Array.isArray(data)) {
        await offlineDB.clear(table);
        await offlineDB.putAll(table, data);
      } else {
        await offlineDB.put(table, data);
      }
    } catch (err) {
      console.warn(`[Store] IndexedDB save failed for ${table}:`, err.message);
    }
  }

  // ── Sync from API ──

  async syncFromApi() {
    if (!api.getToken() || !api.isOnline()) return;

    try {
      const [products, categories, customers, orders, outlets, expensesRes, suppliersRes, poRes, transfersRes, giftCardsRes] = await Promise.all([
        api.getProducts().catch(() => null),
        api.getCategories().catch(() => null),
        api.getCustomers().catch(() => null),
        api.getOrders().catch(() => null),
        api.getOutlets().catch(() => null),
        api.getExpenses({ limit: '200' }).catch(() => null),
        api.getSuppliers().catch(() => null),
        api.getPurchaseOrders({ limit: '100' }).catch(() => null),
        api.getStockTransfers({ limit: '100' }).catch(() => null),
        api.getGiftCards({ limit: '100' }).catch(() => null),
      ]);

      if (products && Array.isArray(products) && products.length > 0) {
        this.products = products.map(p => ({
          id: p.id, name: p.name, description: p.description || '',
          price: parseFloat(p.price), category: p.category?.name || p.categoryId || 'Uncategorized',
          categoryId: p.categoryId, sku: p.sku || '', unit: p.unit || 'piece',
          image: p.image || '', isSignature: p.isSignature || false, active: p.active !== false,
          trackStock: p.trackStock === true,
          stock: p.stock != null ? Number(p.stock) : null,
          lowStockThreshold: p.lowStockThreshold != null ? Number(p.lowStockThreshold) : null,
          modifierGroupIds: p.modifierGroupIds || [],
        }));
        this.lsSave(LS.PRODUCTS, this.products);
        await this.saveToDB('products', this.products);
      }

      if (categories && Array.isArray(categories) && categories.length > 0) {
        this.categories = categories.map(c => ({
          id: c.id, name: c.name, icon: c.icon || 'sparkles',
          badgeColor: c.badgeColor || 'bg-slate-100 text-slate-800', sortOrder: c.sortOrder || 0,
        }));
        this.lsSave(LS.CATEGORIES, this.categories);
        await this.saveToDB('categories', this.categories);
      }

      if (customers && Array.isArray(customers) && customers.length > 0) {
        this.customers = customers.map(c => ({
          id: c.id, name: c.name, phone: c.phone || '', email: c.email || '',
          address: c.address || '',
          creditLimit: c.creditLimit != null ? parseFloat(c.creditLimit) : undefined,
        }));
        this.lsSave(LS.CUSTOMERS, this.customers);
        await this.saveToDB('customers', this.customers);
      }

      // Sync outlets: map local outlet ids to backend UUIDs
      if (outlets && Array.isArray(outlets) && outlets.length > 0) {
        const remoteOutlets = outlets.map(o => ({
          id: o.id, name: o.name, code: o.code || '', address: o.address || '', status: o.active ? 'ACTIVE' : 'INACTIVE',
        }));
        this.outlets = remoteOutlets;
        this.lsSave(LS.OUTLETS, this.outlets);
        await this.saveToDB('outlets', this.outlets);

        // Build local-id -> backend-UUID mapping (for order creation)
        const activeId = this.settings.activeOutletId || 'outlet-1';
        if (!isUuid(activeId)) {
          // Match by code, else fall back to first outlet
          const match = remoteOutlets.find(o => o.code === activeId || o.id === activeId) || remoteOutlets[0];
          if (match && isUuid(match.id)) this.outletIdMap[activeId] = match.id;
          // Point active outlet at the backend outlet
          if (match) this.settings.activeOutletId = match.id;
          this.lsSave(LS.SETTINGS, this.settings);
        }
      }

      if (orders && Array.isArray(orders)) {
        this.orders = orders.map(o => ({
          id: o.id, orderNo: o.orderNo, timestamp: o.createdAt,
          orderType: o.orderType, customerName: o.customer?.name || '',
          customerPhone: o.customer?.phone || '',
          items: (o.items || []).map(i => {
            let mods = i.modifiers;
            if (typeof mods === 'string') {
              try { mods = JSON.parse(mods); } catch { mods = []; }
            }
            return {
              name: i.product?.name || 'Item', qty: i.quantity,
              price: parseFloat(i.price), total: parseFloat(i.total),
              modifiers: Array.isArray(mods) ? mods : [],
            };
          }),
          subtotal: parseFloat(o.subtotal), discount: parseFloat(o.discount),
          tax: parseFloat(o.tax), total: parseFloat(o.total),
          paymentMethod: (o.payments?.[0]?.method || 'CASH').toLowerCase(),
          amountTendered: parseFloat(o.total), change: 0,
          counterName: 'Express Register 01', outletId: o.outletId || 'outlet-1', status: o.status,
        }));
        this.lsSave(LS.ORDERS, this.orders);
        await this.saveToDB('orders', this.orders);
      }

      if (expensesRes && Array.isArray(expensesRes.expenses)) {
        this.expenses = expensesRes.expenses.map(e => ({
          id: e.id,
          title: e.title,
          category: e.category,
          amount: parseFloat(e.amount),
          paymentMethod: e.paymentMethod,
          reference: e.reference || '',
          notes: e.notes || '',
          receiptUrl: e.receiptUrl || '',
          date: e.date,
          outletId: e.outletId,
          outletName: e.outlet?.name,
          userName: e.user?.name,
        }));
        this.lsSave(LS.EXPENSES, this.expenses);
        await this.saveToDB('expenses', this.expenses);
      }

      if (suppliersRes && Array.isArray(suppliersRes) && suppliersRes.length > 0) {
        this.suppliers = suppliersRes;
        this.lsSave(LS.SUPPLIERS, this.suppliers);
      }

      if (poRes && Array.isArray(poRes.purchaseOrders) && poRes.purchaseOrders.length > 0) {
        this.purchaseOrders = poRes.purchaseOrders.map(p => ({
          ...p,
          subtotal: parseFloat(p.subtotal || 0),
          tax: parseFloat(p.tax || 0),
          total: parseFloat(p.total || 0),
        }));
        this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
      }

      if (transfersRes && Array.isArray(transfersRes.transfers) && transfersRes.transfers.length > 0) {
        this.stockTransfers = transfersRes.transfers;
        this.lsSave(LS.TRANSFERS, this.stockTransfers);
      }

      if (giftCardsRes && Array.isArray(giftCardsRes.giftCards) && giftCardsRes.giftCards.length > 0) {
        this.giftCards = giftCardsRes.giftCards.map(c => ({
          ...c,
          initialBalance: parseFloat(c.initialBalance || 0),
          currentBalance: parseFloat(c.currentBalance || 0),
        }));
        this.lsSave(LS.GIFT_CARDS, this.giftCards);
      }

      await offlineDB.clearSyncedActions();
      this.notify();
      console.log('[Store] Synced from API');
    } catch (err) {
      console.warn('[Store] API sync failed:', err.message);
    }
  }

  // ── localStorage helpers ──

  lsLoad(key, fallback) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : fallback;
    } catch { return fallback; }
  }

  lsSave(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
  }

  // ── Subscribe / Notify ──

  subscribe(listener) {
    this.listeners.push(listener);
    return () => { this.listeners = this.listeners.filter(l => l !== listener); };
  }

  notify() {
    this.listeners.forEach(l => l(this));
  }

  // ── Persist helper: save to IndexedDB + localStorage + queue sync ──

  async persist(table, lsKey, data, syncType, syncPayload) {
    this.lsSave(lsKey, data);
    await this.saveToDB(table, data);
    if (syncType && syncPayload) {
      await offlineDB.queueAction(syncType, syncPayload);
    }
    this.notify();
  }

  // ── CART OPERATIONS ──

  setOrderType(orderType) {
    this.cart.orderType = orderType;
    this.saveCart();
  }

  setCartCustomerPhone(phone) {
    this.cart.customerPhone = phone;
    this.saveCart();
  }

  setCartTable(tableId, tableName) {
    this.cart.tableId = tableId || null;
    this.cart.tableName = tableName || null;
    this.saveCart();
  }

  clearCartTable() {
    this.cart.tableId = null;
    this.cart.tableName = null;
    this.saveCart();
  }

  setCartRush(isRush, priorityNotes = '') {
    this.cart.isRush = Boolean(isRush);
    if (priorityNotes !== undefined) {
      this.cart.priorityNotes = priorityNotes;
    }
    this.saveCart();
  }

  getCustomerLoyaltyTier(customer) {
    if (!customer) return LOYALTY_TIERS.BRONZE;
    const pts = Math.max(0, Number(customer.lifetimePoints) || Number(customer.loyaltyPts) || 0);
    if (pts >= LOYALTY_TIERS.PLATINUM.minPoints) return LOYALTY_TIERS.PLATINUM;
    if (pts >= LOYALTY_TIERS.GOLD.minPoints) return LOYALTY_TIERS.GOLD;
    if (pts >= LOYALTY_TIERS.SILVER.minPoints) return LOYALTY_TIERS.SILVER;
    return LOYALTY_TIERS.BRONZE;
  }

  addItemWithModifiers(productId, selectedModifiers = [], prepNotes = '', qtyToAdd = 1, variantId = null) {
    const product = this.products.find(p => p.id === productId);
    const tracked = !!(product && product.trackStock);

    let variant = null;
    if (variantId && product && Array.isArray(product.variants)) {
      variant = product.variants.find(v => v.id === variantId) || null;
    }

    let stockAvailable = Infinity;
    if (tracked) {
      if (variant && variant.stock != null) {
        stockAvailable = Math.max(0, Number(variant.stock) || 0);
      } else {
        stockAvailable = Math.max(0, Number(product?.stock) || 0);
      }
    }

    if (tracked && stockAvailable <= 0) return false;

    const modKey = (selectedModifiers || []).map(m => m.id).sort().join(',');
    const existingIndex = this.cart.items.findIndex(i =>
      i.productId === productId &&
      (i.variantId || null) === (variantId || null) &&
      ((i.selectedModifiers || []).map(m => m.id).sort().join(',') === modKey) &&
      ((i.prepNotes || '') === prepNotes)
    );

    let qty = Math.max(0, Number(qtyToAdd) || 0);
    const currentQty = existingIndex > -1 ? this.cart.items[existingIndex].qty : 0;
    if (tracked) qty = Math.min(qty, stockAvailable - currentQty);
    if (qty <= 0) return false;

    if (existingIndex > -1) {
      this.cart.items[existingIndex].qty += qty;
    } else {
      let itemCourse = product?.defaultCourse || null;
      if (!itemCourse) {
        const category = (this.categories || []).find(c => c.id === product?.categoryId);
        const catText = `${category?.name || ''} ${category?.id || ''} ${product?.name || ''}`.toLowerCase();
        if (/starter|appetizer|soup|salad|bread|fry|fries|snack/i.test(catText)) itemCourse = 'STARTER';
        else if (/dessert|cake|cookie|pastry|icecream|waffle|sweet/i.test(catText)) itemCourse = 'DESSERT';
        else if (/coffee|drink|beverage|juice|tea|smoothie|shake|latte|espresso/i.test(catText)) itemCourse = 'DRINKS';
        else itemCourse = 'MAINS';
      }

      this.cart.items.push({
        lineId: `line-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        productId,
        variantId: variantId || null,
        variantName: variant ? variant.name : null,
        qty,
        course: itemCourse,
        selectedModifiers: selectedModifiers || [],
        prepNotes: prepNotes || '',
      });
    }
    this.saveCart();
    return true;
  }

  setCartItemCourse(lineId, course) {
    const item = (this.cart.items || []).find(it => it.lineId === lineId);
    if (item) {
      item.course = course;
      this.saveCart();
      bus.emit(EVENTS.CART_UPDATED, { cart: this.cart });
      return true;
    }
    return false;
  }

  addToCart(productId, qtyToAdd = 1, variantId = null) {
    return this.addItemWithModifiers(productId, [], '', qtyToAdd, variantId);
  }

  // ── Combo Deals & Bundle Engine ──

  getComboDeals() {
    return this.combos || [];
  }

  addComboToCart(comboId, selections = []) {
    const combo = (this.combos || []).find(c => c.id === comboId);
    const upcharges = (selections || []).reduce((sum, sel) => sum + (Number(sel.upcharge) || 0), 0);
    const comboPrice = combo ? combo.comboPrice : 0;
    const finalPrice = Math.round((comboPrice + upcharges) * 100) / 100;

    const comboItem = {
      lineId: `combo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      isCombo: true,
      comboId,
      comboName: combo ? combo.name : 'Meal Combo Deal',
      basePrice: comboPrice,
      price: finalPrice,
      qty: 1,
      comboSelections: selections || [],
      selectedModifiers: [],
      prepNotes: '',
    };

    this.cart.items.push(comboItem);
    this.saveCart();
    return comboItem;
  }

  detectEligibleCartCombos() {
    const standaloneItems = [];
    (this.cart.items || []).forEach((item, index) => {
      if (!item.isCombo && !item.isWeighted) {
        const p = this.products.find(prod => prod.id === item.productId);
        const qty = Number(item.qty) || 1;
        // Check single unit availability
        for (let q = 0; q < Math.min(qty, 5); q++) {
          standaloneItems.push({
            cartIndex: index,
            lineId: item.lineId || item.productId,
            productId: item.productId,
            productName: p?.name || 'Item',
            price: Number(item.price || p?.price || 0),
            selectedModifiers: item.selectedModifiers || [],
            unitIdx: q
          });
        }
      }
    });

    if (standaloneItems.length < 2) return [];

    const eligible = [];
    const combos = this.combos || [];

    for (const combo of combos) {
      const usedItemIndices = new Set();
      const matchedSteps = [];
      let allStepsMatched = true;

      for (const step of (combo.steps || [])) {
        if (!step.required && (!step.options || step.options.length === 0)) continue;
        const matchingOption = (step.options || []).find(opt => {
          const itemIdx = standaloneItems.findIndex((it, idx) => !usedItemIndices.has(idx) && it.productId === opt.productId);
          return itemIdx !== -1;
        });

        if (matchingOption) {
          const itemIdx = standaloneItems.findIndex((it, idx) => !usedItemIndices.has(idx) && it.productId === matchingOption.productId);
          usedItemIndices.add(itemIdx);
          const it = standaloneItems[itemIdx];
          matchedSteps.push({
            stepId: step.id,
            stepTitle: step.title,
            cartIndex: it.cartIndex,
            lineId: it.lineId,
            productId: it.productId,
            productName: it.productName,
            upcharge: Number(matchingOption.upcharge) || 0,
            standalonePrice: it.price,
            selectedModifiers: it.selectedModifiers
          });
        } else {
          allStepsMatched = false;
          break;
        }
      }

      if (allStepsMatched && matchedSteps.length === combo.steps.length) {
        const standaloneTotal = matchedSteps.reduce((sum, m) => sum + m.standalonePrice, 0);
        const totalUpcharges = matchedSteps.reduce((sum, m) => sum + m.upcharge, 0);
        const comboTotal = combo.comboPrice + totalUpcharges;
        const savings = Math.max(0, Math.round((standaloneTotal - comboTotal) * 100) / 100);

        if (savings > 0) {
          eligible.push({
            comboId: combo.id,
            comboName: combo.name,
            comboPrice: combo.comboPrice,
            image: combo.image,
            badge: combo.badge,
            matches: matchedSteps,
            standaloneTotal: Math.round(standaloneTotal * 100) / 100,
            comboTotal: Math.round(comboTotal * 100) / 100,
            savings
          });
        }
      }
    }

    return eligible;
  }

  convertCartItemsToCombo(comboId, matches = []) {
    const combo = (this.combos || []).find(c => c.id === comboId);
    if (!combo || !Array.isArray(matches) || matches.length === 0) return false;

    // Deduct matched standalone items from cart
    for (const match of matches) {
      const idx = this.cart.items.findIndex(it => (it.lineId ? it.lineId === match.lineId : it.productId === match.productId));
      if (idx !== -1) {
        if (this.cart.items[idx].qty > 1) {
          this.cart.items[idx].qty -= 1;
        } else {
          this.cart.items.splice(idx, 1);
        }
      }
    }

    // Add bundled combo item
    const selections = matches.map(m => ({
      stepId: m.stepId,
      stepTitle: m.stepTitle,
      productId: m.productId,
      productName: m.productName,
      upcharge: m.upcharge || 0,
      selectedModifiers: m.selectedModifiers || []
    }));

    this.addComboToCart(comboId, selections);
    return true;
  }

  // ── Digital Scale & Weighted Item Engine ──

  addWeightedItemToCart({ productId, grossWeightKg, tareKg, netWeightKg, unitPrice }) {
    const product = this.products.find(p => p.id === productId);
    const net = Math.max(0.001, Math.round(Number(netWeightKg) * 1000) / 1000);
    const tare = Math.max(0, Math.round(Number(tareKg) * 1000) / 1000);
    const gross = Math.max(0, Math.round(Number(grossWeightKg) * 1000) / 1000);
    const pricePerKg = Number(unitPrice) || Number(product?.price) || 0;
    const itemTotal = Math.round(net * pricePerKg * 100) / 100;

    const weightedItem = {
      lineId: `weight-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      productId,
      isWeighted: true,
      unit: product?.unit || 'kg',
      grossWeightKg: gross,
      tareKg: tare,
      netWeightKg: net,
      qty: net,
      price: pricePerKg,
      itemTotal,
      selectedModifiers: [],
      prepNotes: '',
    };

    this.cart.items.push(weightedItem);
    this.saveCart();
    return weightedItem;
  }

  // ── Multi-Outlet Consolidated Performance Reporting ──

  getMultiOutletReport({ from, to } = {}) {
    const symbol = this.settings?.currencySymbol || '$';
    const outlets = this.outlets || [];
    const allOrders = this.orders || [];

    const fromTime = from ? new Date(from.length <= 10 ? from + 'T00:00:00' : from).getTime() : 0;
    const toTime = to ? new Date(to.length <= 10 ? to + 'T23:59:59.999' : to).getTime() : Infinity;

    const filteredOrders = allOrders.filter(o => {
      const t = new Date(o.timestamp || o.createdAt || Date.now()).getTime();
      return t >= fromTime && t <= toTime;
    });

    const outletSummaries = outlets.map(outlet => {
      // Find orders matching this outlet (fallback to outlet-1 if no outletId tagged)
      const outletOrders = filteredOrders.filter(o => (o.outletId || 'outlet-1') === outlet.id);
      const orderCount = outletOrders.length;
      const grossSales = outletOrders.reduce((sum, o) => sum + (Number(o.subtotal) || 0), 0);
      const totalTax = outletOrders.reduce((sum, o) => sum + (Number(o.tax) || 0), 0);
      const totalDiscounts = outletOrders.reduce((sum, o) => sum + (Number(o.discount) || 0), 0);
      const totalTips = outletOrders.reduce((sum, o) => sum + (Number(o.tip) || 0), 0);
      const totalRevenue = outletOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const netSales = Math.max(0, grossSales - totalDiscounts);
      const avgTicket = orderCount > 0 ? Math.round((totalRevenue / orderCount) * 100) / 100 : 0;

      // Estimated Cost of Goods Sold (benchmark 32%)
      const estimatedCogs = Math.round(netSales * 0.32 * 100) / 100;
      const grossMargin = Math.max(0, netSales - estimatedCogs);
      const grossMarginPercent = netSales > 0 ? Math.round((grossMargin / netSales) * 1000) / 10 : 68.0;

      // Payment Breakdown
      let cashTotal = 0;
      let cardTotal = 0;
      let qrTotal = 0;
      outletOrders.forEach(o => {
        const m = String(o.paymentMethod || 'cash').toLowerCase();
        const amt = Number(o.total) || 0;
        if (m === 'cash') cashTotal += amt;
        else if (m === 'qr' || m === 'qr_pay') qrTotal += amt;
        else cardTotal += amt;
      });

      // Top product in this outlet
      const itemMap = {};
      outletOrders.forEach(o => {
        (o.items || []).forEach(it => {
          const name = it.name || it.productName || 'Item';
          itemMap[name] = (itemMap[name] || 0) + (Number(it.qty) || 1);
        });
      });
      const topItemEntry = Object.entries(itemMap).sort((a, b) => b[1] - a[1])[0];
      const topItem = topItemEntry ? `${topItemEntry[0]} (${topItemEntry[1]} pcs)` : 'None';

      return {
        outletId: outlet.id,
        name: outlet.name,
        code: outlet.code,
        address: outlet.address,
        status: outlet.status,
        orderCount,
        grossSales: Math.round(grossSales * 100) / 100,
        netSales: Math.round(netSales * 100) / 100,
        totalTax: Math.round(totalTax * 100) / 100,
        totalDiscounts: Math.round(totalDiscounts * 100) / 100,
        totalTips: Math.round(totalTips * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        avgTicket,
        estimatedCogs,
        grossMargin: Math.round(grossMargin * 100) / 100,
        grossMarginPercent,
        payments: {
          cash: Math.round(cashTotal * 100) / 100,
          card: Math.round(cardTotal * 100) / 100,
          qr: Math.round(qrTotal * 100) / 100
        },
        topItem
      };
    });

    // Rank outlets by total revenue desc
    outletSummaries.sort((a, b) => b.totalRevenue - a.totalRevenue);
    outletSummaries.forEach((s, idx) => {
      s.rank = idx + 1;
    });

    const networkRevenue = outletSummaries.reduce((sum, o) => sum + o.totalRevenue, 0);
    const networkOrders = outletSummaries.reduce((sum, o) => sum + o.orderCount, 0);
    const networkNetSales = outletSummaries.reduce((sum, o) => sum + o.netSales, 0);
    const networkGrossMargin = outletSummaries.reduce((sum, o) => sum + o.grossMargin, 0);
    const networkAvgTicket = networkOrders > 0 ? Math.round((networkRevenue / networkOrders) * 100) / 100 : 0;
    const networkMarginPercent = networkNetSales > 0 ? Math.round((networkGrossMargin / networkNetSales) * 1000) / 10 : 0;

    return {
      symbol,
      period: { from, to },
      outlets: outletSummaries,
      totals: {
        networkRevenue: Math.round(networkRevenue * 100) / 100,
        networkOrders,
        networkAvgTicket,
        networkNetSales: Math.round(networkNetSales * 100) / 100,
        networkGrossMargin: Math.round(networkGrossMargin * 100) / 100,
        networkMarginPercent
      }
    };
  }

  updateCartQty(lineIdOrProductId, qty) {
    if (qty <= 0) {
      this.cart.items = this.cart.items.filter(i => (i.lineId ? i.lineId !== lineIdOrProductId : i.productId !== lineIdOrProductId));
    } else {
      const item = this.cart.items.find(i => (i.lineId ? i.lineId === lineIdOrProductId : i.productId === lineIdOrProductId));
      if (item) item.qty = qty;
    }
    this.saveCart();
  }

  removeFromCart(lineIdOrProductId) {
    this.cart.items = this.cart.items.filter(i => (i.lineId ? i.lineId !== lineIdOrProductId : i.productId !== lineIdOrProductId));
    this.saveCart();
  }

  clearCart() {
    this.cart.items = [];
    this.cart.pickupNotes = '';
    this.cart.customerPhone = '';
    this.cart.tableId = null;
    this.cart.tableName = null;
    this.cart.deliveryAddress = '';
    this.cart.deliveryNotes = '';
    this.cart.deliveryFee = 0;
    this.cart.redeemedPoints = 0;
    this.cart.loyaltyDiscount = 0;
    this.cart.promoCode = null;
    this.cart.promoDiscount = 0;
    this.cart.tip = 0;
    this.cart.isRush = false;
    this.cart.priorityNotes = '';
    this.saveCart();
    this.broadcastCFD('CFD_CART_CLEARED', {});
  }

  setCartCustomer(customerId) {
    this.cart.customerId = customerId;
    // Reset loyalty redemption when customer changes
    this.cart.redeemedPoints = 0;
    this.cart.loyaltyDiscount = 0;
    this.saveCart();
  }

  setCartLoyaltyRedemption(points) {
    const redeemRate = Number(this.settings.loyaltyRedeemRate) || 20;
    const pts = Math.max(0, parseInt(points, 10) || 0);
    this.cart.redeemedPoints = pts;
    this.cart.loyaltyDiscount = Math.round((pts / redeemRate) * 100) / 100;
    this.saveCart();
  }

  setCartDiscount(type, value) {
    this.cart.discountType = type;
    this.cart.discountValue = parseFloat(value) || 0;
    this.saveCart();
  }

  setPaymentMethod(method) {
    this.cart.paymentMethod = method;
    this.saveCart();
  }

  saveCart() {
    this.lsSave(LS.CART, this.cart);
    this.notify();
    bus.emit(EVENTS.CART_UPDATED, { cart: this.cart });
    this.broadcastCFDCart();
  }

  broadcastCFD(type, data) {
    if (!cfdChannel) return;
    try {
      cfdChannel.postMessage({ type, data });
    } catch (e) {
      console.warn('[CFD] Broadcast error:', e);
    }
  }

  broadcastCFDCart() {
    const calc = this.getCartCalculations();
    const customer = this.customers.find(c => c.id === this.cart.customerId);
    const outlet = (this.outlets || []).find(o => o.id === (this.settings.activeOutletId || 'outlet-1'));
    this.broadcastCFD('CFD_CART_UPDATED', {
      items: calc.items.map(it => ({
        name: it.product?.name || 'Item',
        variantName: it.variantName || null,
        qty: it.qty,
        price: it.price,
        total: it.itemTotal,
        modifiers: it.selectedModifiers || [],
      })),
      subtotal: calc.subtotal,
      discount: calc.discountAmount || 0,
      promoDiscount: calc.promoDiscount || 0,
      loyaltyDiscount: calc.loyaltyDiscount || 0,
      tax: calc.taxAmount || 0,
      serviceCharge: calc.serviceChargeAmount || 0,
      tip: Number(this.cart.tip) || 0,
      grandTotal: calc.grandTotal,
      currencySymbol: this.settings.currencySymbol || '$',
      shopName: outlet?.name || this.settings.shopName || 'BoliFlow Cafe',
      customerName: customer ? customer.name : null,
      orderType: this.cart.orderType || 'TAKEOUT',
      tableName: this.cart.tableName || null,
    });
  }

  applyPromoCode(rawCode) {
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) {
      this.cart.promoCode = null;
      this.cart.promoDiscount = 0;
      this.saveCart();
      return { success: false, message: 'Promo code cleared' };
    }

    const availableCodes = this.settings.promoCodes || [
      { code: 'WELCOME10', type: 'percent', value: 10 },
      { code: 'SAVE5', type: 'fixed', value: 5 },
      { code: 'VIP20', type: 'percent', value: 20 },
    ];

    const match = availableCodes.find(c => c.code.toUpperCase() === code);
    if (!match) {
      return { success: false, message: `Invalid code "${code}"` };
    }

    const calc = this.getCartCalculations();
    let discountVal = 0;
    if (match.type === 'percent') {
      discountVal = Math.round(calc.subtotal * (match.value / 100) * 100) / 100;
    } else {
      discountVal = Math.min(calc.subtotal, Number(match.value) || 0);
    }

    this.cart.promoCode = match.code;
    this.cart.promoDiscount = discountVal;
    this.saveCart();
    return {
      success: true,
      code: match.code,
      discount: discountVal,
      message: `Applied ${match.code} (-${match.type === 'percent' ? match.value + '%' : '$' + match.value})`
    };
  }

  removePromoCode() {
    this.cart.promoCode = null;
    this.cart.promoDiscount = 0;
    this.saveCart();
  }

  getCartCalculations() {
    let subtotal = 0;
    const items = this.cart.items.map(cartItem => {
      if (cartItem.isCombo) {
        const combo = (this.combos || []).find(c => c.id === cartItem.comboId);
        const comboBase = cartItem.basePrice !== undefined ? Number(cartItem.basePrice) : (combo ? Number(combo.comboPrice) : 0);
        const upcharges = (cartItem.comboSelections || []).reduce((sum, sel) => sum + (Number(sel.upcharge) || 0), 0);
        const price = comboBase + upcharges;
        const itemTotal = price * (Number(cartItem.qty) || 1);
        subtotal += itemTotal;
        return {
          ...cartItem,
          product: {
            id: cartItem.comboId,
            name: cartItem.comboName || combo?.name || 'Meal Combo',
            price,
            image: combo?.image || 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
            isCombo: true,
            prepStation: 'KITCHEN'
          },
          basePrice: comboBase,
          price: Math.round(price * 100) / 100,
          itemTotal: Math.round(itemTotal * 100) / 100,
        };
      }

      if (cartItem.isWeighted) {
        const product = this.products.find(p => p.id === cartItem.productId);
        const unitPrice = Number(cartItem.price) || Number(product?.price) || 0;
        const netWeight = Number(cartItem.netWeightKg) || Number(cartItem.qty) || 0;
        const price = unitPrice;
        const itemTotal = price * netWeight;
        subtotal += itemTotal;
        return {
          ...cartItem,
          product: product || { name: 'Weighted Item', price: unitPrice, unit: 'kg' },
          basePrice: unitPrice,
          price: Math.round(price * 100) / 100,
          itemTotal: Math.round(itemTotal * 100) / 100,
        };
      }

      const product = this.products.find(p => p.id === cartItem.productId);
      let basePrice = product ? product.price : 0;
      let variantName = cartItem.variantName || null;
      if (cartItem.variantId && product && Array.isArray(product.variants)) {
        const v = product.variants.find(varItem => varItem.id === cartItem.variantId);
        if (v) {
          if (v.price !== undefined && v.price !== null) basePrice = Number(v.price);
          variantName = v.name;
        }
      }
      const modTotal = (cartItem.selectedModifiers || []).reduce((sum, m) => sum + (parseFloat(m.price) || 0), 0);
      const price = basePrice + modTotal;
      const itemTotal = price * cartItem.qty;
      subtotal += itemTotal;
      return {
        ...cartItem,
        product,
        basePrice,
        variantId: cartItem.variantId || null,
        variantName,
        price: Math.round(price * 100) / 100,
        itemTotal: Math.round(itemTotal * 100) / 100,
      };
    });

    let promoDiscount = 0;
    if (this.cart.discountType === 'percent') {
      promoDiscount = (subtotal * (this.cart.discountValue || 0)) / 100;
    } else {
      promoDiscount = this.cart.discountValue || 0;
    }

    // Add coupon promo code discount if applied
    if (this.cart.promoCode && this.cart.promoDiscount > 0) {
      promoDiscount += Number(this.cart.promoDiscount) || 0;
    }

    // Happy Hour automated promotion
    let happyHourDiscount = 0;
    if (this.settings.happyHourEnabled) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const [sH, sM] = (this.settings.happyHourStart || '16:00').split(':').map(Number);
      const [eH, eM] = (this.settings.happyHourEnd || '18:00').split(':').map(Number);
      const startMin = (sH || 0) * 60 + (sM || 0);
      const endMin = (eH || 0) * 60 + (eM || 0);
      if (currentMinutes >= startMin && currentMinutes <= endMin) {
        const rate = Number(this.settings.happyHourDiscount) || 15;
        happyHourDiscount = Math.round(subtotal * (rate / 100) * 100) / 100;
      }
    }
    promoDiscount += happyHourDiscount;

    const loyaltyDiscount = Number(this.cart.loyaltyDiscount) || 0;
    const totalDiscount = Math.min(subtotal, promoDiscount + loyaltyDiscount);

    const taxableAmount = Math.max(0, subtotal - totalDiscount);
    const taxEnabled = this.settings.taxEnabled !== false;
    const taxRate = parseFloat(this.settings.taxRate) || 0;
    const taxAmount = taxEnabled ? (taxableAmount * taxRate) / 100 : 0;

    const taxLabel = this.settings.taxLabel || 'Tax';

    const serviceChargeEnabled = this.settings.serviceChargeEnabled === true;
    const serviceChargeRate = parseFloat(this.settings.serviceChargeRate) || 0;
    const serviceChargeAmount = (serviceChargeEnabled && serviceChargeRate > 0)
      ? (subtotal * serviceChargeRate) / 100
      : 0;

    const tipAmount = Number(this.cart.tip) || 0;
    const deliveryFee = (this.cart.orderType === 'DELIVERY')
      ? (this.cart.deliveryFee !== undefined && this.cart.deliveryFee !== null && this.cart.deliveryFee !== ''
          ? Number(this.cart.deliveryFee)
          : (Number(this.settings.deliveryFee) || 3.00))
      : 0;
    const grandTotal = taxableAmount + taxAmount + serviceChargeAmount + tipAmount + deliveryFee;

    return {
      items, subtotal: Math.round(subtotal * 100) / 100,
      discountAmount: Math.round(totalDiscount * 100) / 100,
      promoDiscount: Math.round(promoDiscount * 100) / 100,
      promoCode: this.cart.promoCode || null,
      happyHourDiscount: Math.round(happyHourDiscount * 100) / 100,
      loyaltyDiscount: Math.round(loyaltyDiscount * 100) / 100,
      redeemedPoints: this.cart.redeemedPoints || 0,
      taxAmount: Math.round(taxAmount * 100) / 100,
      taxRate,
      taxEnabled,
      taxLabel,
      serviceChargeAmount: Math.round(serviceChargeAmount * 100) / 100,
      serviceChargeRate,
      serviceChargeEnabled,
      tipAmount: Math.round(tipAmount * 100) / 100,
      deliveryFee: Math.round(deliveryFee * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  }

  // ── Multi-Currency Foreign Exchange (FX) ──

  getSecondaryCurrencyInfo() {
    const s = this.settings || {};
    const enabled = s.fxEnabled !== false;
    const code = s.secondaryCurrencyCode || 'EUR';
    const symbol = s.secondaryCurrencySymbol || '€';
    const rate = Number(s.secondaryCurrencyRate) || 1.08;
    return { enabled, code, symbol, rate };
  }

  convertToSecondary(amountInPrimary) {
    const { rate } = this.getSecondaryCurrencyInfo();
    if (!rate || rate <= 0) return 0;
    return Math.round((Number(amountInPrimary) / rate) * 100) / 100;
  }

  convertToPrimary(amountInSecondary) {
    const { rate } = this.getSecondaryCurrencyInfo();
    if (!rate || rate <= 0) return 0;
    return Math.round((Number(amountInSecondary) * rate) * 100) / 100;
  }

  // ── Staff Tip Pooling & Tip-Out Distribution ──

  getTipPoolDistribution({ mode = 'equal', staffList = [] } = {}) {
    const summary = this.getDailySalesSummary();
    const totalTips = summary.totalTips || 0;
    const cashTips = summary.cashTips || 0;
    const cardTips = summary.cardTips || 0;

    let staff = staffList;
    if (!staff || staff.length === 0) {
      staff = (this.users || []).map(u => ({
        id: u.id,
        name: u.name,
        role: u.role || 'CASHIER',
        hours: 6
      }));
    }

    if (staff.length === 0) {
      staff = [
        { id: 'u1', name: 'Cashier Shift A', role: 'CASHIER', hours: 6 },
        { id: 'u2', name: 'Server Team', role: 'SERVER', hours: 6 },
        { id: 'u3', name: 'Barista / Kitchen', role: 'KITCHEN', hours: 6 }
      ];
    }

    let distributions = [];

    if (mode === 'role_split') {
      // 70% Floor Servers & Cashiers, 30% Kitchen & Barista
      const floorStaff = staff.filter(s => (s.role || '').toUpperCase() !== 'KITCHEN' && (s.role || '').toUpperCase() !== 'BARISTA');
      const kitchenStaff = staff.filter(s => (s.role || '').toUpperCase() === 'KITCHEN' || (s.role || '').toUpperCase() === 'BARISTA');

      const floorPool = Math.round(totalTips * 0.70 * 100) / 100;
      const kitchenPool = Math.round((totalTips - floorPool) * 100) / 100;

      const perFloor = floorStaff.length > 0 ? Math.round((floorPool / floorStaff.length) * 100) / 100 : 0;
      const perKitchen = kitchenStaff.length > 0 ? Math.round((kitchenPool / kitchenStaff.length) * 100) / 100 : 0;

      distributions = staff.map(s => {
        const isKitchen = (s.role || '').toUpperCase() === 'KITCHEN' || (s.role || '').toUpperCase() === 'BARISTA';
        const amount = isKitchen ? perKitchen : perFloor;
        return {
          staffId: s.id,
          name: s.name,
          role: s.role,
          sharePercent: isKitchen ? (kitchenStaff.length > 0 ? (30 / kitchenStaff.length).toFixed(1) : 0) : (floorStaff.length > 0 ? (70 / floorStaff.length).toFixed(1) : 0),
          amount,
        };
      });
    } else if (mode === 'hours_worked') {
      const totalHours = staff.reduce((sum, s) => sum + (Number(s.hours) || 1), 0) || 1;
      distributions = staff.map(s => {
        const hrs = Number(s.hours) || 1;
        const pct = (hrs / totalHours);
        const amount = Math.round(totalTips * pct * 100) / 100;
        return {
          staffId: s.id,
          name: s.name,
          role: s.role,
          hours: hrs,
          sharePercent: (pct * 100).toFixed(1),
          amount
        };
      });
    } else {
      const count = staff.length || 1;
      const perStaff = Math.round((totalTips / count) * 100) / 100;
      distributions = staff.map(s => ({
        staffId: s.id,
        name: s.name,
        role: s.role,
        sharePercent: (100 / count).toFixed(1),
        amount: perStaff
      }));
    }

    return {
      totalTips,
      cashTips,
      cardTips,
      mode,
      staffCount: staff.length,
      distributions
    };
  }

  // ── ORDER TRANSACTIONS & KDS ──

  async completeSale(orderData = {}) {
    const defaultId = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`;
    const fullOrder = {
      id: orderData.id || defaultId,
      orderNo: orderData.orderNo || orderData.id || defaultId,
      timestamp: orderData.timestamp || new Date().toISOString(),
      ...orderData,
      items: (orderData.items && orderData.items.length > 0)
        ? orderData.items.map(it => {
            const prod = this.products.find(p => p.id === it.productId);
            return {
              ...it,
              course: it.course || prod?.defaultCourse || 'MAINS'
            };
          })
        : this.cart.items.map(ci => {
            const prod = this.products.find(p => p.id === ci.productId);
            return {
              productId: ci.productId,
              name: prod?.name || 'Item',
              qty: ci.qty || 1,
              price: ci.price || prod?.price || 0,
              total: (ci.qty || 1) * (ci.price || prod?.price || 0),
              course: ci.course || prod?.defaultCourse || 'MAINS',
              modifiers: (ci.selectedModifiers || []).map(m => ({ name: m.name, price: m.price || 0 })),
              prepNotes: ci.prepNotes || '',
            };
          }),
      tableId: orderData.tableId || this.cart.tableId || null,
      tableName: orderData.tableName || this.cart.tableName || null,
      isRush: orderData.isRush !== undefined ? Boolean(orderData.isRush) : Boolean(this.cart.isRush),
      priorityNotes: orderData.priorityNotes || this.cart.priorityNotes || null,
      tip: Number(orderData.tip) || 0,
      foreignCurrency: orderData.foreignCurrency || null,
      foreignTotal: orderData.foreignTotal || null,
      foreignTender: orderData.foreignTender || null,
      foreignChange: orderData.foreignChange || null,
      exchangeRate: orderData.exchangeRate || null,
      status: orderData.status || 'NEW',
      outletId: this.settings.activeOutletId || 'outlet-1',
    };

    // Save to IndexedDB immediately (survives refresh)
    const orderEntry = { ...fullOrder, id: fullOrder.id || `local_${Date.now()}` };
    await this.saveToDB('orders', [orderEntry, ...this.orders]);

    // Helper to format order payload for API / offline sync queue
    const cartCalc = this.getCartCalculations();

    const resolveOutletId = () => {
      const activeId = this.settings.activeOutletId || 'outlet-1';
      if (isUuid(activeId)) return activeId;
      return this.outletIdMap[activeId] || undefined;
    };

    const apiPayload = {
      outletId: resolveOutletId(),
      orderType: fullOrder.orderType,
      tableId: fullOrder.tableId || undefined,
      tableName: fullOrder.tableName || undefined,
      notes: fullOrder.pickupNotes || fullOrder.notes || '',
      isRush: Boolean(fullOrder.isRush),
      priorityNotes: fullOrder.priorityNotes || undefined,
      foreignCurrency: fullOrder.foreignCurrency || undefined,
      foreignTotal: fullOrder.foreignTotal || undefined,
      exchangeRate: fullOrder.exchangeRate || undefined,
      customerId: isUuid(fullOrder.customerId) ? fullOrder.customerId : undefined,
      tip: fullOrder.tip || undefined,
      items: this.cart.items.map(ci => {
        const product = this.products.find(p => p.id === ci.productId);
        let basePrice = product ? product.price : 0;
        let variantName = ci.variantName || undefined;
        if (ci.variantId && product && Array.isArray(product.variants)) {
          const v = product.variants.find(varItem => varItem.id === ci.variantId);
          if (v) {
            if (v.price !== undefined && v.price !== null) basePrice = Number(v.price);
            variantName = v.name;
          }
        }
        const modTotal = (ci.selectedModifiers || []).reduce((s, m) => s + (parseFloat(m.price) || 0), 0);
        return {
          productId: ci.productId,
          variantId: ci.variantId || undefined,
          variantName: variantName || undefined,
          quantity: ci.qty,
          price: Math.round((basePrice + modTotal) * 100) / 100,
          modifiers: (ci.selectedModifiers || []).map(m => ({ name: m.name, price: parseFloat(m.price) || 0 })),
          notes: ci.prepNotes || undefined,
        };
      }),
      payments: (fullOrder.payments || [{ method: fullOrder.paymentMethod, amount: fullOrder.total || cartCalc.grandTotal }])
        .map(p => ({
          method: normalizePaymentMethod(p.method),
          amount: p.amount,
          reference: p.reference,
          notes: p.notes,
          paidAt: p.paidAt || p.date || undefined,
        })),
    };

    // Try API
    let serverOrder = null;
    if (api.getToken() && api.isOnline()) {
      try {
        serverOrder = await api.createOrder(apiPayload);
        fullOrder.id = serverOrder.id;
        fullOrder.orderNo = serverOrder.orderNo;
        fullOrder.status = serverOrder.status;
        fullOrder.timestamp = serverOrder.createdAt;
      } catch (err) {
        console.warn('[Store] API order failed, queued for sync:', err.message);
        await offlineDB.queueAction('CREATE_ORDER', apiPayload);
      }
    } else {
      await offlineDB.queueAction('CREATE_ORDER', apiPayload);
    }

    // Customer Loyalty Points: Earn & Redeem with Tier Multipliers
    if (fullOrder.customerId) {
      const customer = this.customers.find(c => c.id === fullOrder.customerId);
      if (customer) {
        const tier = this.getCustomerLoyaltyTier(customer);
        const earnRate = Number(this.settings.loyaltyEarnRate) || 1;
        const netSpend = Math.max(0, (cartCalc.subtotal || 0) - (cartCalc.discountAmount || 0));
        const earnedPoints = Math.floor(netSpend * earnRate * (tier.multiplier || 1.0));
        const redeemedPoints = Number(cartCalc.redeemedPoints) || 0;
        const currentPoints = Number(customer.loyaltyPts) || 0;
        const nextPoints = Math.max(0, currentPoints - redeemedPoints + earnedPoints);
        const nextLifetime = (Number(customer.lifetimePoints) || Number(customer.loyaltyPts) || 0) + earnedPoints;
        customer.lifetimePoints = nextLifetime;
        const nextTier = this.getCustomerLoyaltyTier(customer);
        customer.loyaltyTier = nextTier.id;

        fullOrder.loyaltyTier = nextTier.id;
        fullOrder.loyaltyMultiplier = tier.multiplier;
        fullOrder.loyaltyPointsEarned = earnedPoints;
        fullOrder.loyaltyPointsRedeemed = redeemedPoints;
        fullOrder.loyaltyPointsBalance = nextPoints;

        customer.loyaltyPts = nextPoints;
        this.lsSave(LS.CUSTOMERS, this.customers);
        await this.saveToDB('customers', this.customers);

        if (api.getToken() && api.isOnline() && isUuid(customer.id)) {
          api.updateCustomer(customer.id, {
            loyaltyPts: nextPoints,
            lifetimePoints: nextLifetime,
            loyaltyTier: nextTier.id
          }).catch(() => {});
        }
      }
    }

    // Course sequencing initialization
    if (!fullOrder.firedCourses) {
      if (fullOrder.orderType === 'DINE_IN' || !!fullOrder.tableName) {
        fullOrder.firedCourses = {
          DRINKS: true,
          STARTER: true,
          MAINS: false,
          DESSERT: false,
        };
        fullOrder.courseFiredAt = {
          DRINKS: new Date().toISOString(),
          STARTER: new Date().toISOString(),
        };
      } else {
        fullOrder.firedCourses = {
          DRINKS: true,
          STARTER: true,
          MAINS: true,
          DESSERT: true,
        };
        fullOrder.courseFiredAt = {
          DRINKS: new Date().toISOString(),
          STARTER: new Date().toISOString(),
          MAINS: new Date().toISOString(),
          DESSERT: new Date().toISOString(),
        };
      }
    }

    this.orders.unshift(fullOrder);
    this.lsSave(LS.ORDERS, this.orders);
    await this.saveToDB('orders', this.orders);
    const soldItems = this.cart.items.map(ci => ({
      productId: ci.productId,
      qty: ci.qty,
      variantId: ci.variantId || null,
      course: ci.course || null,
      isCombo: ci.isCombo || false,
      comboSelections: ci.comboSelections || [],
      selectedModifiers: ci.selectedModifiers || []
    }));
    this.clearCart();
    this.notify();
    bus.emit(EVENTS.ORDER_CREATED, { order: fullOrder });
    this.broadcastCFD('CFD_ORDER_COMPLETED', {
      orderId: fullOrder.id,
      orderNo: fullOrder.orderNo || fullOrder.id,
      total: fullOrder.total,
      customerName: fullOrder.customerName,
      loyaltyPointsEarned: fullOrder.loyaltyPointsEarned || 0,
      loyaltyPointsBalance: fullOrder.loyaltyPointsBalance,
    });

    // Auto-transition table to DIRTY (needs cleaning/bussing) on completed Dine-In sale
    if (fullOrder.orderType === 'DINE_IN' && fullOrder.tableId) {
      this.setTableState(fullOrder.tableId, 'DIRTY', {
        dirtyAt: new Date().toISOString(),
        orderId: fullOrder.id,
        orderNo: fullOrder.orderNo || fullOrder.id,
        tableName: fullOrder.tableName || null
      });
    }

    // Record card transactions to open terminal batch
    this.recordCardTransaction(fullOrder);

    // Sales charged to a Customer Account add to their outstanding balance
    const accountMethod = String(fullOrder.paymentMethod || '').toLowerCase();
    if ((accountMethod === 'account' || accountMethod === 'customer_account') && fullOrder.customerId) {
      await this.addCustomerPayment({
        customerId: fullOrder.customerId,
        kind: 'charge',
        amount: fullOrder.total || 0,
        method: 'account',
        reference: fullOrder.orderNo || fullOrder.id || '',
        notes: `Order ${fullOrder.orderNo || fullOrder.id || ''} charged to account`,
        date: fullOrder.timestamp || new Date().toISOString(),
        orderId: fullOrder.id || null,
      });
    }

    // Gift Card deduction
    const isGiftCard = String(fullOrder.paymentMethod || '').toLowerCase() === 'giftcard' || !!fullOrder.giftCardNumber;
    if (isGiftCard && fullOrder.giftCardNumber) {
      const gcDeduct = Number(fullOrder.giftCardAmountDeducted || fullOrder.total) || 0;
      try {
        const res = await this.redeemGiftCard(fullOrder.giftCardNumber, gcDeduct, fullOrder.id);
        fullOrder.giftCardRemainingBalance = res.remainingBalance;
      } catch (gcErr) {
        console.warn('[Store] Gift card auto-deduction error on sale:', gcErr.message);
      }
    }

    let orderRecipeCogs = 0;

    // Decrement stock for tracked items, variants, and recipe ingredients
    for (const ci of soldItems) {
      const product = this.products.find(p => p.id === ci.productId);
      if (!product) continue;

      if (product.trackStock) {
        if (ci.variantId && Array.isArray(product.variants)) {
          let variantUpdated = false;
          const updatedVariants = product.variants.map(v => {
            if (v.id === ci.variantId && v.stock != null) {
              variantUpdated = true;
              return { ...v, stock: Math.max(0, (Number(v.stock) || 0) - (Number(ci.qty) || 0)) };
            }
            return v;
          });
          if (variantUpdated) {
            await this.updateProduct(product.id, { variants: updatedVariants });
          }
        } else {
          const next = Math.max(0, (Number(product.stock) || 0) - (Number(ci.qty) || 0));
          if (product.stock !== next) {
            await this.updateProduct(product.id, { stock: next });
          }
        }
      }

      // Recipe BOM ingredient stock deduction with modifier additions & substitutions
      if (Array.isArray(product.recipe) && product.recipe.length > 0) {
        const resolved = this.resolveItemIngredients(product, ci.selectedModifiers || []);
        for (const ing of resolved) {
          const ingProduct = this.products.find(p => p.id === ing.ingredientProductId);
          const qtyUsed = (Number(ing.quantity) || 0) * (Number(ci.qty) || 0);
          const ingCost = (Number(ingProduct?.costPerUnit != null ? ingProduct.costPerUnit : ingProduct?.price) || 0) * qtyUsed;
          orderRecipeCogs += ingCost;

          if (ingProduct && ingProduct.trackStock) {
            const nextIngStock = Math.max(0, (Number(ingProduct.stock) || 0) - qtyUsed);
            if (ingProduct.stock !== nextIngStock) {
              await this.updateProduct(ingProduct.id, { stock: Math.round(nextIngStock * 100) / 100 });
            }
          }
        }
      }
    }

    fullOrder.recipeCogs = Math.round(orderRecipeCogs * 100) / 100;

    return fullOrder;
  }

  // ── Phase 14 Hospitality Course & BOM Inventory Methods ──

  fireCourse(orderId, course) {
    const order = (this.orders || []).find(o => o.id === orderId);
    if (!order) return false;

    if (!order.firedCourses) {
      order.firedCourses = { DRINKS: true, STARTER: true, MAINS: true, DESSERT: true };
    }
    order.firedCourses[course] = true;
    if (!order.courseFiredAt) order.courseFiredAt = {};
    const firedAt = new Date().toISOString();
    order.courseFiredAt[course] = firedAt;

    this.lsSave(LS.ORDERS, this.orders);
    this.saveToDB('orders', this.orders);
    this.notify();

    bus.emit(EVENTS.COURSE_FIRED, {
      orderId,
      course,
      tableId: order.tableId || null,
      tableName: order.tableName || null,
      firedAt
    });

    try {
      if (typeof window !== 'undefined' && window.BroadcastChannel) {
        const bc = new BroadcastChannel('bolipos_sync_channel');
        bc.postMessage({ type: 'COURSE_FIRED', orderId, course, firedAt });
      }
    } catch (e) {}

    return true;
  }

  holdCourse(orderId, course) {
    const order = (this.orders || []).find(o => o.id === orderId);
    if (!order) return false;

    if (!order.firedCourses) {
      order.firedCourses = { DRINKS: true, STARTER: true, MAINS: true, DESSERT: true };
    }
    order.firedCourses[course] = false;

    this.lsSave(LS.ORDERS, this.orders);
    this.saveToDB('orders', this.orders);
    this.notify();
    return true;
  }

  resolveItemIngredients(product, selectedModifiers = []) {
    if (!product || !Array.isArray(product.recipe)) return [];
    let resolved = product.recipe.map(r => ({ ...r }));

    const allGroups = this.modifierGroups || MODIFIER_GROUPS || [];
    const modifierOptions = [];
    allGroups.forEach(g => {
      (g.options || []).forEach(opt => modifierOptions.push(opt));
    });

    (selectedModifiers || []).forEach(mod => {
      const def = modifierOptions.find(o => o.id === mod.id || o.name === mod.name) || mod;
      // Handle substitutions
      if (Array.isArray(def.substitutions)) {
        def.substitutions.forEach(sub => {
          resolved = resolved.filter(r => r.ingredientProductId !== sub.replaceIngredientId);
          const withProd = (this.products || []).find(p => p.id === sub.withIngredientId);
          resolved.push({
            ingredientProductId: sub.withIngredientId,
            name: withProd?.name || 'Substituted Ingredient',
            quantity: sub.quantity || 1,
            unit: sub.unit || withProd?.unit || ''
          });
        });
      }
      // Handle additions
      if (Array.isArray(def.additions)) {
        def.additions.forEach(add => {
          const addProd = (this.products || []).find(p => p.id === add.ingredientProductId);
          const match = resolved.find(r => r.ingredientProductId === add.ingredientProductId);
          if (match) {
            match.quantity = (Number(match.quantity) || 0) + (Number(add.quantity) || 0);
          } else {
            resolved.push({
              ingredientProductId: add.ingredientProductId,
              name: addProd?.name || 'Added Ingredient',
              quantity: add.quantity || 1,
              unit: add.unit || addProd?.unit || ''
            });
          }
        });
      }
    });

    return resolved;
  }

  calculateRecipeCogs(product, selectedModifiers = []) {
    if (!product || !Array.isArray(product.recipe) || product.recipe.length === 0) return 0;
    const resolved = this.resolveItemIngredients(product, selectedModifiers);
    let totalCogs = 0;
    for (const ing of resolved) {
      const ingProd = (this.products || []).find(p => p.id === ing.ingredientProductId);
      const unitCost = Number(ingProd?.costPerUnit != null ? ingProd.costPerUnit : (ingProd?.price || 0));
      totalCogs += unitCost * (Number(ing.quantity) || 0);
    }
    return Math.round(totalCogs * 100) / 100;
  }

  calculatePortionsAvailable(productId) {
    const product = (this.products || []).find(p => p.id === productId);
    if (!product || !Array.isArray(product.recipe) || product.recipe.length === 0) return null;

    let minPortions = Infinity;
    for (const ing of product.recipe) {
      const ingProd = (this.products || []).find(p => p.id === ing.ingredientProductId);
      if (!ingProd || !ingProd.trackStock) continue;
      const ingStock = Number(ingProd.stock) || 0;
      const reqPerPortion = Number(ing.quantity) || 1;
      const possible = Math.floor(ingStock / reqPerPortion);
      if (possible < minPortions) {
        minPortions = possible;
      }
    }
    return minPortions === Infinity ? null : Math.max(0, minPortions);
  }

  getLowStockIngredients() {
    return (this.products || []).filter(p => {
      if (!p.isIngredient && p.categoryId !== 'cat-ingredients') return false;
      if (!p.trackStock) return false;
      const stock = Number(p.stock) || 0;
      const thresh = Number(p.lowStockThreshold != null ? p.lowStockThreshold : 10);
      return stock <= thresh;
    });
  }

  async updateOrderStatus(orderId, newStatus) {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) return;

    order.status = newStatus;
    this.lsSave(LS.ORDERS, this.orders);
    await this.saveToDB('orders', this.orders);
    this.notify();
    bus.emit(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: newStatus });

    if (api.getToken() && api.isOnline()) {
      api.updateOrderStatus(orderId, newStatus).catch(() => {
        offlineDB.queueAction('UPDATE_ORDER_STATUS', { id: orderId, status: newStatus });
      });
    } else {
      await offlineDB.queueAction('UPDATE_ORDER_STATUS', { id: orderId, status: newStatus });
    }
  }

  async updateDeliveryStatus(orderId, updates = {}) {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) return;

    if (updates.deliveryStatus !== undefined) order.deliveryStatus = updates.deliveryStatus;
    if (updates.driverId !== undefined) order.driverId = updates.driverId;
    if (updates.driverName !== undefined) order.driverName = updates.driverName;
    if (updates.dispatchedAt !== undefined) order.dispatchedAt = updates.dispatchedAt;
    if (updates.deliveredAt !== undefined) order.deliveredAt = updates.deliveredAt;

    this.lsSave(LS.ORDERS, this.orders);
    await this.saveToDB('orders', this.orders);
    this.notify();
    bus.emit('DELIVERY_STATUS_CHANGED', { orderId, ...updates });

    if (api.getToken() && api.isOnline()) {
      api.updateDeliveryStatus(orderId, updates).catch(() => {
        offlineDB.queueAction('UPDATE_DELIVERY_STATUS', { id: orderId, ...updates });
      });
    } else {
      await offlineDB.queueAction('UPDATE_DELIVERY_STATUS', { id: orderId, ...updates });
    }
  }

  async refundOrder(orderId, options = {}) {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) throw new Error('Order not found');

    const refundItems = options.items || [];
    const reason = options.reason || 'CUSTOMER_REQUEST';
    const restock = options.restock !== false;
    const isPartial = Array.isArray(refundItems) && refundItems.length > 0;

    let refundAmount = 0;
    if (isPartial) {
      refundAmount = refundItems.reduce((sum, item) => sum + (Number(item.amount) || (Number(item.price || 0) * Number(item.quantity || 1))), 0);
    } else {
      refundAmount = Number(order.total) || 0;
    }
    refundAmount = Math.round(refundAmount * 100) / 100;

    // Call API if online
    if (api.getToken() && api.isOnline()) {
      try {
        await api.refundOrder(orderId, {
          reason,
          restock,
          items: isPartial ? refundItems : undefined,
        });
      } catch (err) {
        console.warn('[Store] API refund failed, queued offline:', err.message);
        await offlineDB.queueAction('REFUND_ORDER', { id: orderId, reason, restock, items: refundItems });
      }
    } else {
      await offlineDB.queueAction('REFUND_ORDER', { id: orderId, reason, restock, items: refundItems });
    }

    // Update local order
    const totalRefunded = (Number(order.refundedAmount) || 0) + refundAmount;
    order.refundedAmount = Math.min(order.total, totalRefunded);
    if (order.refundedAmount >= order.total || !isPartial) {
      order.status = 'REFUNDED';
    } else {
      order.status = 'PARTIALLY_REFUNDED';
    }
    order.refunds = order.refunds || [];
    order.refunds.push({
      date: new Date().toISOString(),
      reason,
      amount: refundAmount,
      items: isPartial ? refundItems : (order.items || []),
    });

    // Restock items if requested
    if (restock) {
      const itemsToRestock = isPartial ? refundItems : (order.items || []);
      for (const item of itemsToRestock) {
        const product = this.products.find(p => p.id === (item.productId || item.id));
        if (!product || !product.trackStock) continue;
        const restockQty = Number(item.quantity || item.qty || 1);
        if (item.variantId && Array.isArray(product.variants)) {
          const updatedVariants = product.variants.map(v => {
            if (v.id === item.variantId && v.stock != null) {
              return { ...v, stock: (Number(v.stock) || 0) + restockQty };
            }
            return v;
          });
          await this.updateProduct(product.id, { variants: updatedVariants });
        } else {
          const nextStock = (Number(product.stock) || 0) + restockQty;
          await this.updateProduct(product.id, { stock: nextStock });
        }

        // Restock recipe ingredients if item has a BOM recipe
        if (product.recipe && Array.isArray(product.recipe)) {
          for (const ing of product.recipe) {
            const ingProduct = this.products.find(p => p.id === ing.ingredientProductId);
            if (ingProduct && ingProduct.trackStock) {
              const qtyRestored = (Number(ing.quantity) || 0) * restockQty;
              const nextIngStock = (Number(ingProduct.stock) || 0) + qtyRestored;
              await this.updateProduct(ingProduct.id, { stock: Math.round(nextIngStock * 100) / 100 });
            }
          }
        }
      }
    }

    this.lsSave(LS.ORDERS, this.orders);
    await this.saveToDB('orders', this.orders);
    this.notify();
    bus.emit(EVENTS.ORDER_STATUS_CHANGED, { orderId, status: order.status, refundAmount });
    return order;
  }

  setActiveOutlet(outletId) {
    this.settings.activeOutletId = outletId;
    this.lsSave(LS.SETTINGS, this.settings);
    this.notify();
  }

  // ── PRODUCT CRUD ──

  async addProduct(productData) {
    const newProduct = {
      id: `prod-${Date.now()}`, active: true, isSignature: false,
      trackStock: false, stock: 0, lowStockThreshold: null,
      image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
      ...productData,
    };

    if (api.getToken() && api.isOnline()) {
      try {
        const apiProduct = await api.createProduct({
          name: newProduct.name, description: newProduct.description || '',
          price: newProduct.price, categoryId: newProduct.categoryId || undefined,
          sku: newProduct.sku || undefined, unit: newProduct.unit || 'piece',
          image: newProduct.image, isSignature: newProduct.isSignature || false,
          trackStock: newProduct.trackStock === true,
          stock: newProduct.trackStock ? Number(newProduct.stock) || 0 : undefined,
          lowStockThreshold: newProduct.lowStockThreshold != null ? Number(newProduct.lowStockThreshold) : undefined,
          modifierGroupIds: newProduct.modifierGroupIds || [],
          variants: newProduct.variants || undefined,
        });
        newProduct.id = apiProduct.id;
      } catch (err) {
        await offlineDB.queueAction('CREATE_PRODUCT', newProduct);
      }
    } else {
      await offlineDB.queueAction('CREATE_PRODUCT', newProduct);
    }

    this.products.unshift(newProduct);
    await this.persist('products', LS.PRODUCTS, this.products);
    return newProduct;
  }

  async updateProduct(productId, updatedData) {
    const index = this.products.findIndex(p => p.id === productId);
    if (index === -1) return;

    this.products[index] = { ...this.products[index], ...updatedData };
    await this.persist('products', LS.PRODUCTS, this.products);

    if (api.getToken() && api.isOnline()) {
      api.updateProduct(productId, updatedData).catch(() => {
        offlineDB.queueAction('UPDATE_PRODUCT', { id: productId, ...updatedData });
      });
    } else {
      await offlineDB.queueAction('UPDATE_PRODUCT', { id: productId, ...updatedData });
    }
  }

  async deleteProduct(productId) {
    this.products = this.products.filter(p => p.id !== productId);
    this.removeFromCart(productId);
    await this.persist('products', LS.PRODUCTS, this.products);

    if (api.getToken() && api.isOnline()) {
      api.deleteProduct(productId).catch(() => {
        offlineDB.queueAction('DELETE_PRODUCT', { id: productId });
      });
    } else {
      await offlineDB.queueAction('DELETE_PRODUCT', { id: productId });
    }
  }

  // ── CATEGORY CRUD ──

  async addCategory(categoryData) {
    const newCategory = {
      id: `cat-${Date.now()}`, badgeColor: 'bg-slate-100 text-slate-800', icon: 'sparkles',
      ...categoryData,
    };

    if (api.getToken() && api.isOnline()) {
      try {
        const apiCat = await api.createCategory({
          name: newCategory.name, icon: newCategory.icon,
          badgeColor: newCategory.badgeColor, sortOrder: newCategory.sortOrder || 0,
        });
        newCategory.id = apiCat.id;
      } catch (err) {
        await offlineDB.queueAction('CREATE_CATEGORY', newCategory);
      }
    } else {
      await offlineDB.queueAction('CREATE_CATEGORY', newCategory);
    }

    this.categories.push(newCategory);
    await this.persist('categories', LS.CATEGORIES, this.categories);
    return newCategory;
  }

  async updateCategory(categoryId, updatedData) {
    const index = this.categories.findIndex(c => c.id === categoryId);
    if (index === -1) return;

    this.categories[index] = { ...this.categories[index], ...updatedData };
    await this.persist('categories', LS.CATEGORIES, this.categories);

    if (api.getToken() && api.isOnline()) {
      api.updateCategory(categoryId, updatedData).catch(() => {});
    }
  }

  async deleteCategory(categoryId) {
    this.categories = this.categories.filter(c => c.id !== categoryId);
    await this.persist('categories', LS.CATEGORIES, this.categories);

    if (api.getToken() && api.isOnline()) {
      api.deleteCategory(categoryId).catch(() => {});
    }
  }

  // ── CUSTOMER CRUD ──

  async addCustomer(customerData) {
    const newCustomer = { id: `cust-${Date.now()}`, ...customerData };

    if (api.getToken() && api.isOnline()) {
      try {
        const apiCust = await api.createCustomer({
          name: newCustomer.name,
          phone: newCustomer.phone || '',
          email: newCustomer.email || '',
          address: newCustomer.address || '',
          creditLimit: newCustomer.creditLimit,
        });
        newCustomer.id = apiCust.id;
      } catch (err) {
        await offlineDB.queueAction('CREATE_CUSTOMER', newCustomer);
      }
    } else {
      await offlineDB.queueAction('CREATE_CUSTOMER', newCustomer);
    }

    this.customers.push(newCustomer);
    await this.persist('customers', LS.CUSTOMERS, this.customers);
    this.notify();
    return newCustomer;
  }

  async updateCustomer(customerId, customerData) {
    const index = this.customers.findIndex(c => c.id === customerId);
    if (index === -1) return null;

    const hasTransactions = this.customerHasTransactions(customerId);
    // Name is locked once the customer has any transaction history
    const updated = {
      ...this.customers[index],
      ...customerData,
      name: hasTransactions ? this.customers[index].name : (customerData.name || this.customers[index].name),
    };

    this.customers[index] = updated;
    await this.persist('customers', LS.CUSTOMERS, this.customers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      api.updateCustomer(customerId, {
        phone: updated.phone,
        email: updated.email,
        address: updated.address,
        creditLimit: updated.creditLimit,
        name: hasTransactions ? undefined : updated.name,
      }).catch(() => {});
    }
    return updated;
  }

  /**
   * Deletes a customer. Refuses if the customer has any transactions
   * (orders, account charges, or credit payments).
   */
  async deleteCustomer(customerId) {
    if (this.customerHasTransactions(customerId)) return false;

    this.customers = this.customers.filter(c => c.id !== customerId);
    await this.persist('customers', LS.CUSTOMERS, this.customers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      api.deleteCustomer(customerId).catch(() => {});
    }
    return true;
  }

  customerHasTransactions(customerId) {
    const hasOrder = (this.orders || []).some(o => o.customerId === customerId && o.status !== 'CANCELLED');
    const hasPayment = (this.payments || []).some(p => p.customerId === customerId);
    return hasOrder || hasPayment;
  }

  // ── CUSTOMER CREDIT ACCOUNT ──

  getCustomerOrders(customerId) {
    return (this.orders || []).filter(o => o.customerId === customerId);
  }

  getCustomerPayments(customerId) {
    return (this.payments || []).filter(p => p.customerId === customerId);
  }

  getCustomerBalance(customerId) {
    let balance = 0;
    (this.payments || []).forEach(p => {
      if (p.customerId !== customerId) return;
      if (p.kind === 'charge') balance += Number(p.amount) || 0;
      else if (p.kind === 'payment') balance -= Number(p.amount) || 0;
    });
    return Math.round(balance * 100) / 100;
  }

  getCustomerLimit(customer) {
    const cust = customer || {};
    const perCustomer = parseFloat(cust.creditLimit);
    if (!isNaN(perCustomer) && perCustomer >= 0) return perCustomer;
    return parseFloat(this.settings.globalCreditLimit) || 0;
  }

  getCustomerCreditAvailable(customer) {
    const balance = this.getCustomerBalance(customer?.id);
    return Math.round((this.getCustomerLimit(customer) - balance) * 100) / 100;
  }

  /**
   * Whether charging `amount` to `customer` keeps them within their credit limit.
   */
  canChargeCustomer(customer, amount = 0) {
    if (!customer || !customer.id) return false;
    const limit = this.getCustomerLimit(customer);
    const current = Math.max(0, this.getCustomerBalance(customer.id));
    return Math.round((current + amount) * 100) / 100 <= limit;
  }

  getPaymentMethods() {
    return { ...DEFAULT_PAYMENT_METHODS, ...(this.settings.paymentMethods || {}) };
  }

  /**
   * Records a customer account transaction. kind 'charge' increases the balance
   * (an order sold on account), kind 'payment' reduces it (customer pays down credit).
   */
  async addCustomerPayment({ customerId, kind, amount, method = 'account', reference = '', notes = '', date = null, orderId = null }) {
    const payment = {
      id: `pay-${Date.now()}`,
      customerId,
      kind,
      amount: Math.round((Number(amount) || 0) * 100) / 100,
      method,
      reference: reference || '',
      notes: notes || '',
      date: date || new Date().toISOString(),
      orderId: orderId || null,
    };

    this.payments.unshift(payment);
    await this.persist('payments', LS.PAYMENTS, this.payments);
    this.notify();

    if (kind === 'payment' && api.getToken() && api.isOnline()) {
      api.recordCustomerPayment(customerId, {
        amount: payment.amount,
        method,
        reference: payment.reference,
        notes: payment.notes,
        date: payment.date,
      }).catch(() => {
        offlineDB.queueAction('CREATE_CUSTOMER_PAYMENT', payment);
      });
    } else if (kind === 'payment') {
      await offlineDB.queueAction('CREATE_CUSTOMER_PAYMENT', payment);
    }

    return payment;
  }

  // ── DAILY CLOSING ──

  getDailySalesSummary() {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = this.orders.filter(o => o.timestamp && o.timestamp.slice(0, 10) === todayStr && o.status !== 'CANCELLED' && o.status !== 'REFUNDED');

    let totalGross = 0, totalDiscount = 0, totalTax = 0, totalServiceCharge = 0, totalTips = 0, cashTips = 0, cardTips = 0;
    let cashSales = 0, primaryCashSales = 0, secondaryCashSales = 0, cardSales = 0, qrSales = 0, accountSales = 0, bankSales = 0;
    todayOrders.forEach(o => {
      totalGross += o.subtotal || 0;
      totalDiscount += o.discount || 0;
      totalTax += o.tax || 0;
      totalServiceCharge += o.serviceCharge || 0;
      const orderTip = Number(o.tip) || 0;
      totalTips += orderTip;

      const method = (o.paymentMethod || 'cash').toLowerCase();
      if (method === 'cash') {
        cashSales += o.total;
        cashTips += orderTip;

        // Breakdown into primary vs secondary cash drawer
        if (o.foreignTender && Number(o.foreignTender) > 0) {
          const fTender = Number(o.foreignTender) || 0;
          const fChange = Number(o.foreignChange) || 0;
          secondaryCashSales += Math.max(0, fTender - fChange);
        } else {
          primaryCashSales += o.total;
        }
      } else if (method === 'card') {
        cardSales += o.total;
        cardTips += orderTip;
      } else if (method === 'account' || method === 'customer_account') {
        accountSales += o.total;
      } else if (method === 'bank_transfer' || method === 'banktransfer' || method === 'bank') {
        bankSales += o.total;
      } else if (method === 'qr' || method === 'qr_pay') {
        qrSales += o.total;
      } else {
        qrSales += o.total;
      }
    });

    const netSales = totalGross - totalDiscount;
    return {
      todayStr, orderCount: todayOrders.length,
      totalGross: Math.round(totalGross * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      totalServiceCharge: Math.round(totalServiceCharge * 100) / 100,
      totalTips: Math.round(totalTips * 100) / 100,
      cashTips: Math.round(cashTips * 100) / 100,
      cardTips: Math.round(cardTips * 100) / 100,
      netSales: Math.round(netSales * 100) / 100,
      totalRevenue: Math.round((netSales + totalTax + totalServiceCharge + totalTips) * 100) / 100,
      cashSales: Math.round(cashSales * 100) / 100,
      primaryCashSales: Math.round(primaryCashSales * 100) / 100,
      secondaryCashSales: Math.round(secondaryCashSales * 100) / 100,
      cardSales: Math.round(cardSales * 100) / 100,
      qrSales: Math.round(qrSales * 100) / 100,
      accountSales: Math.round(accountSales * 100) / 100,
      bankSales: Math.round(bankSales * 100) / 100,
    };
  }

  recordDailyClosing(closingData) {
    this.closings.unshift(closingData);
    this.settings.counterStatus = 'CLOSED';
    this.lsSave(LS.CLOSINGS, this.closings);
    this.lsSave(LS.SETTINGS, this.settings);
    this.notify();
    return closingData;
  }

  reopenRegister() {
    this.settings.counterStatus = 'OPEN';
    this.lsSave(LS.SETTINGS, this.settings);
    this.notify();
  }

  updateSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.lsSave(LS.SETTINGS, this.settings);
    this.notify();
  }

  // ── MODIFIER GROUPS CRUD ──

  addModifierGroup(groupData) {
    const newGroup = {
      id: `group-${Date.now()}`,
      type: 'single',
      options: [],
      ...groupData,
    };
    this.modifierGroups.push(newGroup);
    this.lsSave(LS.MODIFIER_GROUPS, this.modifierGroups);
    this.notify();
    return newGroup;
  }

  updateModifierGroup(groupId, updatedData) {
    const idx = this.modifierGroups.findIndex(g => g.id === groupId);
    if (idx === -1) return;
    this.modifierGroups[idx] = { ...this.modifierGroups[idx], ...updatedData };
    this.lsSave(LS.MODIFIER_GROUPS, this.modifierGroups);
    this.notify();
  }

  removeModifierGroup(groupId) {
    this.modifierGroups = this.modifierGroups.filter(g => g.id !== groupId);
    this.lsSave(LS.MODIFIER_GROUPS, this.modifierGroups);
    this.notify();
  }

  // ── OUTLETS CRUD ──

  addOutlet(outletData) {
    const tier = String(this.settings.subscriptionTier || '').trim().toUpperCase();
    const limit = /\bENTERPRISE\b/.test(tier) ? null : /\bPRO\b/.test(tier) ? 3 : 1;
    if (limit !== null && this.outlets.length >= limit) return null;
    const newOutlet = {
      id: `outlet-${Date.now()}`,
      status: 'ACTIVE',
      ...outletData,
    };
    this.outlets.push(newOutlet);
    this.lsSave(LS.OUTLETS, this.outlets);
    this.notify();
    return newOutlet;
  }

  updateOutlet(outletId, updatedData) {
    const idx = this.outlets.findIndex(o => o.id === outletId);
    if (idx === -1) return;
    this.outlets[idx] = { ...this.outlets[idx], ...updatedData };
    this.lsSave(LS.OUTLETS, this.outlets);
    this.notify();
  }

  removeOutlet(outletId) {
    if (this.outlets.length <= 1) return;
    this.outlets = this.outlets.filter(o => o.id !== outletId);
    if (this.settings.activeOutletId === outletId) {
      this.settings.activeOutletId = this.outlets[0]?.id || '';
      this.lsSave(LS.SETTINGS, this.settings);
    }
    this.lsSave(LS.OUTLETS, this.outlets);
    this.notify();
  }

  // ── TENANTS ──

  addTenant(tenantData) {
    const newTenant = {
      id: `tenant-${Date.now()}`, status: 'ACTIVE',
      createdAt: new Date().toISOString().slice(0, 10), outletsCount: 1, mrr: 99,
      ...tenantData,
    };
    this.tenants.unshift(newTenant);
    this.lsSave(LS.TENANTS, this.tenants);
    this.notify();
    return newTenant;
  }

  setTenants(tenants) {
    this.tenants = tenants;
    this.lsSave(LS.TENANTS, this.tenants);
    this.notify();
  }

  updateTenant(tenantId, updatedData) {
    const index = this.tenants.findIndex(t => t.id === tenantId);
    if (index > -1) {
      this.tenants[index] = { ...this.tenants[index], ...updatedData };
      this.lsSave(LS.TENANTS, this.tenants);
      this.notify();
    }
  }

  toggleTenantStatus(tenantId) {
    const tenant = this.tenants.find(t => t.id === tenantId);
    if (tenant) {
      tenant.status = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
      this.lsSave(LS.TENANTS, this.tenants);
      this.notify();
    }
  }

  switchTenantContext(tenantId) {
    const tenant = this.tenants.find(t => t.id === tenantId);
    if (tenant) {
      this.settings.shopName = tenant.name;
      this.settings.subscriptionTier = tenant.plan;
      this.lsSave(LS.SETTINGS, this.settings);
      this.notify();
    }
  }

  // ── EXPENSES ──

  async addExpense(expenseData) {
    const expense = {
      id: expenseData.id || `exp_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: expenseData.title,
      category: (expenseData.category || 'OTHER').toUpperCase(),
      amount: parseFloat(expenseData.amount) || 0,
      paymentMethod: expenseData.paymentMethod || 'CASH',
      reference: expenseData.reference || '',
      notes: expenseData.notes || '',
      receiptUrl: expenseData.receiptUrl || '',
      date: expenseData.date ? new Date(expenseData.date).toISOString() : new Date().toISOString(),
      outletId: expenseData.outletId || this.settings.activeOutletId || null,
      createdAt: new Date().toISOString(),
    };

    this.expenses = [expense, ...this.expenses];
    this.lsSave(LS.EXPENSES, this.expenses);
    await this.saveToDB('expenses', this.expenses);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        const created = await api.createExpense({
          title: expense.title,
          category: expense.category,
          amount: expense.amount,
          paymentMethod: expense.paymentMethod,
          reference: expense.reference,
          notes: expense.notes,
          receiptUrl: expense.receiptUrl,
          date: expense.date,
          outletId: expense.outletId,
        });
        if (created && created.id) {
          expense.id = created.id;
          this.lsSave(LS.EXPENSES, this.expenses);
          await this.saveToDB('expenses', this.expenses);
        }
      } catch (err) {
        console.warn('[Store] Expense API sync failed, saved locally:', err);
      }
    }
    return expense;
  }

  async updateExpense(id, updates) {
    const idx = this.expenses.findIndex(e => e.id === id);
    if (idx === -1) return null;

    this.expenses[idx] = {
      ...this.expenses[idx],
      ...updates,
      amount: updates.amount !== undefined ? (parseFloat(updates.amount) || 0) : this.expenses[idx].amount,
      category: updates.category ? updates.category.toUpperCase() : this.expenses[idx].category,
    };

    this.lsSave(LS.EXPENSES, this.expenses);
    await this.saveToDB('expenses', this.expenses);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.updateExpense(id, updates);
      } catch (err) {
        console.warn('[Store] Expense update API sync failed:', err);
      }
    }
    return this.expenses[idx];
  }

  async deleteExpense(id) {
    this.expenses = this.expenses.filter(e => e.id !== id);
    this.lsSave(LS.EXPENSES, this.expenses);
    await this.saveToDB('expenses', this.expenses);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.deleteExpense(id);
      } catch (err) {
        console.warn('[Store] Expense delete API sync failed:', err);
      }
    }
  }

  // ── Suppliers ──────────────────────────────────────

  async addSupplier(data) {
    const supplier = {
      id: `supp-${Date.now()}`,
      name: data.name,
      contactPerson: data.contactPerson || '',
      email: data.email || '',
      phone: data.phone || '',
      address: data.address || '',
      notes: data.notes || '',
      createdAt: new Date().toISOString(),
    };
    this.suppliers = [supplier, ...this.suppliers];
    this.lsSave(LS.SUPPLIERS, this.suppliers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        const created = await api.createSupplier(data);
        if (created && created.id) {
          supplier.id = created.id;
          this.lsSave(LS.SUPPLIERS, this.suppliers);
        }
      } catch (err) {
        console.warn('[Store] Supplier create API sync failed:', err);
      }
    }
    return supplier;
  }

  async updateSupplier(id, updates) {
    const idx = this.suppliers.findIndex(s => s.id === id);
    if (idx === -1) return null;
    this.suppliers[idx] = { ...this.suppliers[idx], ...updates };
    this.lsSave(LS.SUPPLIERS, this.suppliers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.updateSupplier(id, updates);
      } catch (err) {
        console.warn('[Store] Supplier update API sync failed:', err);
      }
    }
    return this.suppliers[idx];
  }

  async deleteSupplier(id) {
    this.suppliers = this.suppliers.filter(s => s.id !== id);
    this.lsSave(LS.SUPPLIERS, this.suppliers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.deleteSupplier(id);
      } catch (err) {
        console.warn('[Store] Supplier delete API sync failed:', err);
      }
    }
  }

  // ── Purchase Orders ────────────────────────────────

  async addPurchaseOrder(data) {
    const subtotal = (data.items || []).reduce((acc, item) => acc + (item.quantityOrdered * item.unitCost), 0);
    const tax = parseFloat(data.tax) || 0;
    const total = subtotal + tax;

    const po = {
      id: `po-${Date.now()}`,
      poNumber: data.poNumber || `PO-${Date.now().toString().slice(-6)}`,
      supplierId: data.supplierId || null,
      outletId: data.outletId || this.settings.activeOutletId || 'outlet-1',
      orderDate: data.orderDate ? new Date(data.orderDate).toISOString() : new Date().toISOString(),
      expectedDate: data.expectedDate ? new Date(data.expectedDate).toISOString() : null,
      receivedDate: null,
      status: 'ORDERED',
      subtotal,
      tax,
      total,
      notes: data.notes || '',
      items: (data.items || []).map((it, idx) => ({
        id: `poi-${Date.now()}-${idx}`,
        productId: it.productId,
        variantId: it.variantId || null,
        quantityOrdered: it.quantityOrdered,
        quantityReceived: 0,
        unitCost: it.unitCost,
        lineTotal: it.quantityOrdered * it.unitCost,
      })),
      createdAt: new Date().toISOString(),
    };

    this.purchaseOrders = [po, ...this.purchaseOrders];
    this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        const created = await api.createPurchaseOrder({
          supplierId: po.supplierId,
          outletId: po.outletId,
          poNumber: po.poNumber,
          orderDate: po.orderDate,
          expectedDate: po.expectedDate,
          notes: po.notes,
          tax: po.tax,
          items: po.items.map(it => ({
            productId: it.productId,
            variantId: it.variantId,
            quantityOrdered: it.quantityOrdered,
            unitCost: it.unitCost,
          })),
        });
        if (created && created.id) {
          po.id = created.id;
          this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
        }
      } catch (err) {
        console.warn('[Store] Purchase Order create API sync failed:', err);
      }
    }
    return po;
  }

  async updatePurchaseOrder(id, updates) {
    const idx = this.purchaseOrders.findIndex(p => p.id === id);
    if (idx === -1) return null;
    this.purchaseOrders[idx] = { ...this.purchaseOrders[idx], ...updates };
    this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.updatePurchaseOrder(id, updates);
      } catch (err) {
        console.warn('[Store] Purchase Order update API sync failed:', err);
      }
    }
    return this.purchaseOrders[idx];
  }

  async deletePurchaseOrder(id) {
    this.purchaseOrders = this.purchaseOrders.filter(p => p.id !== id);
    this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.deletePurchaseOrder(id);
      } catch (err) {
        console.warn('[Store] Purchase Order delete API sync failed:', err);
      }
    }
  }

  async receivePurchaseOrder(id) {
    const idx = this.purchaseOrders.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Purchase Order not found');

    const po = this.purchaseOrders[idx];
    if (po.status === 'RECEIVED') throw new Error('Purchase Order has already been received');

    // 1. Replenish product and variant stock in local store
    (po.items || []).forEach(item => {
      const prodIdx = this.products.findIndex(p => p.id === item.productId);
      if (prodIdx > -1) {
        const product = this.products[prodIdx];
        if (product.trackStock) {
          const currentStock = Number(product.stock) || 0;
          product.stock = currentStock + Number(item.quantityOrdered);

          if (item.variantId && Array.isArray(product.variants)) {
            product.variants = product.variants.map(v => {
              if (v.id === item.variantId) {
                const varStock = Number(v.stock) || 0;
                return { ...v, stock: varStock + Number(item.quantityOrdered) };
              }
              return v;
            });
          }
        }
      }
      item.quantityReceived = item.quantityOrdered;
    });

    // 2. Automatically generate linked Expense for P&L tracking
    const supplier = (this.suppliers || []).find(s => s.id === po.supplierId);
    const expense = await this.addExpense({
      title: `Purchase Order #${po.poNumber} — ${supplier?.name || 'Inventory Intake'}`,
      category: 'INGREDIENTS',
      amount: po.total,
      paymentMethod: 'BANK_TRANSFER',
      reference: po.poNumber,
      notes: po.notes || 'Inward stock intake from Purchase Order',
      outletId: po.outletId,
    });

    // 3. Mark PO as received
    po.status = 'RECEIVED';
    po.receivedDate = new Date().toISOString();
    po.expenseId = expense?.id || null;

    this.lsSave(LS.PRODUCTS, this.products);
    this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
    await this.saveToDB('products', this.products);
    this.notify();
    bus.emit(EVENTS.PRODUCTS_UPDATED);

    // Sync receive to API if online
    if (api.getToken() && api.isOnline()) {
      try {
        await api.receivePurchaseOrder(id);
      } catch (err) {
        console.warn('[Store] Purchase Order receive API sync failed:', err);
      }
    }

    return { purchaseOrder: po, expense };
  }

  // ── Multi-Outlet Stock Transfers ──────────────────

  async addStockTransfer(data) {
    const transfer = {
      id: `tr-${Date.now()}`,
      transferNumber: data.transferNumber || `TR-${Date.now().toString().slice(-6)}`,
      sourceOutletId: data.sourceOutletId,
      targetOutletId: data.targetOutletId,
      status: 'DRAFT',
      dispatchedDate: null,
      receivedDate: null,
      notes: data.notes || '',
      items: (data.items || []).map((it, idx) => ({
        id: `tri-${Date.now()}-${idx}`,
        productId: it.productId,
        variantId: it.variantId || null,
        quantity: Number(it.quantity) || 1,
      })),
      createdAt: new Date().toISOString(),
    };

    this.stockTransfers = [transfer, ...this.stockTransfers];
    this.lsSave(LS.TRANSFERS, this.stockTransfers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        const created = await api.createStockTransfer({
          transferNumber: transfer.transferNumber,
          sourceOutletId: transfer.sourceOutletId,
          targetOutletId: transfer.targetOutletId,
          notes: transfer.notes,
          items: transfer.items.map(it => ({
            productId: it.productId,
            variantId: it.variantId,
            quantity: it.quantity,
          })),
        });
        if (created && created.id) {
          transfer.id = created.id;
          this.lsSave(LS.TRANSFERS, this.stockTransfers);
        }
      } catch (err) {
        console.warn('[Store] Stock Transfer create API sync failed:', err);
      }
    }
    return transfer;
  }

  async dispatchStockTransfer(id) {
    const idx = this.stockTransfers.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Stock transfer not found');
    const transfer = this.stockTransfers[idx];

    transfer.status = 'DISPATCHED';
    transfer.dispatchedDate = new Date().toISOString();
    this.lsSave(LS.TRANSFERS, this.stockTransfers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.dispatchStockTransfer(id);
      } catch (err) {
        console.warn('[Store] Stock Transfer dispatch API sync failed:', err);
      }
    }
    return transfer;
  }

  async receiveStockTransfer(id) {
    const idx = this.stockTransfers.findIndex(t => t.id === id);
    if (idx === -1) throw new Error('Stock transfer not found');
    const transfer = this.stockTransfers[idx];

    if (transfer.status === 'RECEIVED') {
      throw new Error('Stock transfer has already been received');
    }

    // 1. Replenish product and variant live stock
    (transfer.items || []).forEach(item => {
      const prodIdx = this.products.findIndex(p => p.id === item.productId);
      if (prodIdx > -1) {
        const product = this.products[prodIdx];
        if (product.trackStock) {
          const currentStock = Number(product.stock) || 0;
          product.stock = currentStock + Number(item.quantity);

          if (item.variantId && Array.isArray(product.variants)) {
            product.variants = product.variants.map(v => {
              if (v.id === item.variantId) {
                const varStock = Number(v.stock) || 0;
                return { ...v, stock: varStock + Number(item.quantity) };
              }
              return v;
            });
          }
        }
      }
    });

    transfer.status = 'RECEIVED';
    transfer.receivedDate = new Date().toISOString();

    this.lsSave(LS.PRODUCTS, this.products);
    this.lsSave(LS.TRANSFERS, this.stockTransfers);
    await this.saveToDB('products', this.products);
    this.notify();
    bus.emit(EVENTS.PRODUCTS_UPDATED);

    if (api.getToken() && api.isOnline()) {
      try {
        await api.receiveStockTransfer(id);
      } catch (err) {
        console.warn('[Store] Stock Transfer receive API sync failed:', err);
      }
    }

    return transfer;
  }

  async deleteStockTransfer(id) {
    this.stockTransfers = this.stockTransfers.filter(t => t.id !== id);
    this.lsSave(LS.TRANSFERS, this.stockTransfers);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.deleteStockTransfer(id);
      } catch (err) {
        console.warn('[Store] Stock Transfer delete API sync failed:', err);
      }
    }
  }

  // ── Gift Cards & Stored-Value ─────────────────────

  async issueGiftCard(data) {
    const card = {
      id: `gc-${Date.now()}`,
      cardNumber: data.cardNumber || `GC-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`,
      pin: data.pin || null,
      initialBalance: Number(data.initialBalance) || 0,
      currentBalance: Number(data.initialBalance) || 0,
      status: 'ACTIVE',
      recipientName: data.recipientName || '',
      recipientEmail: data.recipientEmail || '',
      expiryDate: data.expiryDate || null,
      createdAt: new Date().toISOString(),
      transactions: [
        {
          id: `gct-${Date.now()}`,
          type: 'ISSUE',
          amount: Number(data.initialBalance) || 0,
          balanceAfter: Number(data.initialBalance) || 0,
          notes: data.notes || 'Initial card issuance',
          createdAt: new Date().toISOString()
        }
      ]
    };

    this.giftCards = [card, ...(this.giftCards || [])];
    this.lsSave(LS.GIFT_CARDS, this.giftCards);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        const created = await api.issueGiftCard({
          cardNumber: card.cardNumber,
          pin: card.pin,
          initialBalance: card.initialBalance,
          recipientName: card.recipientName,
          recipientEmail: card.recipientEmail,
          expiryDate: card.expiryDate,
          notes: data.notes,
        });
        if (created && created.id) {
          card.id = created.id;
          this.lsSave(LS.GIFT_CARDS, this.giftCards);
        }
      } catch (err) {
        console.warn('[Store] Gift card issue API sync failed:', err);
      }
    }
    return card;
  }

  lookupGiftCard(cardNumber) {
    if (!cardNumber) return null;
    const clean = String(cardNumber).trim().toLowerCase();
    return (this.giftCards || []).find(c => 
      c.cardNumber && c.cardNumber.trim().toLowerCase() === clean
    ) || null;
  }

  async redeemGiftCard(cardNumber, amount, orderId = null, notes = '') {
    const card = this.lookupGiftCard(cardNumber);
    if (!card) throw new Error('Gift card not found');
    if (card.status !== 'ACTIVE') throw new Error(`Gift card is ${card.status.toLowerCase()}`);
    
    const curBal = Number(card.currentBalance) || 0;
    const deduct = Math.min(curBal, Number(amount) || 0);
    const newBal = Math.max(0, Math.round((curBal - deduct) * 100) / 100);

    card.currentBalance = newBal;
    if (newBal <= 0) card.status = 'DEPLETED';

    if (!Array.isArray(card.transactions)) card.transactions = [];
    card.transactions.unshift({
      id: `gct-${Date.now()}`,
      type: 'REDEEM',
      amount: deduct,
      balanceAfter: newBal,
      orderId: orderId || null,
      notes: notes || (orderId ? `Checkout order #${orderId}` : 'Checkout redemption'),
      createdAt: new Date().toISOString()
    });

    this.lsSave(LS.GIFT_CARDS, this.giftCards);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.redeemGiftCard(card.id, deduct, orderId, notes);
      } catch (err) {
        console.warn('[Store] Gift card redeem API sync failed:', err);
      }
    }

    return { card, amountDeducted: deduct, remainingBalance: newBal };
  }

  async reloadGiftCard(cardId, amount, notes = '') {
    const card = (this.giftCards || []).find(c => c.id === cardId);
    if (!card) throw new Error('Gift card not found');

    const addAmt = Number(amount) || 0;
    const newBal = Math.round(((Number(card.currentBalance) || 0) + addAmt) * 100) / 100;
    card.currentBalance = newBal;
    card.status = 'ACTIVE';

    if (!Array.isArray(card.transactions)) card.transactions = [];
    card.transactions.unshift({
      id: `gct-${Date.now()}`,
      type: 'RELOAD',
      amount: addAmt,
      balanceAfter: newBal,
      notes: notes || 'Reload balance',
      createdAt: new Date().toISOString()
    });

    this.lsSave(LS.GIFT_CARDS, this.giftCards);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.reloadGiftCard(card.id, addAmt, notes);
      } catch (err) {
        console.warn('[Store] Gift card reload API sync failed:', err);
      }
    }

    return card;
  }

  async voidGiftCard(cardId) {
    const card = (this.giftCards || []).find(c => c.id === cardId);
    if (!card) throw new Error('Gift card not found');
    card.status = 'SUSPENDED';
    this.lsSave(LS.GIFT_CARDS, this.giftCards);
    this.notify();

    if (api.getToken() && api.isOnline()) {
      try {
        await api.voidGiftCard(cardId);
      } catch (err) {
        console.warn('[Store] Gift card void API sync failed:', err);
      }
    }
    return card;
  }

  // ── Hostess Table Waitlist ────────────────────────

  addWaitlistParty(party) {
    const newParty = {
      id: `wl-${Date.now()}`,
      guestName: party.guestName || 'Walk-in Guest',
      partySize: Number(party.partySize) || 2,
      phone: party.phone || '',
      sectionPreference: party.sectionPreference || 'Any',
      notes: party.notes || '',
      status: 'WAITING', // WAITING, NOTIFIED, SEATED, CANCELLED
      joinedAt: new Date().toISOString(),
    };

    this.waitlist = [newParty, ...(this.waitlist || [])];
    this.lsSave(LS.WAITLIST, this.waitlist);
    this.notify();
    return newParty;
  }

  updateWaitlistParty(partyId, data) {
    const idx = (this.waitlist || []).findIndex(p => p.id === partyId);
    if (idx === -1) return null;
    this.waitlist[idx] = { ...this.waitlist[idx], ...data };
    this.lsSave(LS.WAITLIST, this.waitlist);
    this.notify();
    return this.waitlist[idx];
  }

  seatWaitlistParty(partyId, tableId, tableName = null) {
    const party = this.updateWaitlistParty(partyId, {
      status: 'SEATED',
      seatedAt: new Date().toISOString(),
      tableId,
      tableName,
    });
    return party;
  }

  cancelWaitlistParty(partyId) {
    const party = this.updateWaitlistParty(partyId, {
      status: 'CANCELLED',
      cancelledAt: new Date().toISOString(),
    });
    return party;
  }

  // ── Table Reservations ──

  addReservation(data) {
    const newReservation = {
      id: data.id || `res-${Date.now().toString(36)}`,
      guestName: data.guestName,
      guestPhone: data.guestPhone || '',
      guestEmail: data.guestEmail || '',
      partySize: Number(data.partySize) || 2,
      tableId: data.tableId || null,
      tableName: data.tableName || null,
      reservationDate: data.reservationDate || new Date().toISOString().slice(0, 10),
      startTime: data.startTime || '19:00',
      durationMinutes: Number(data.durationMinutes) || 90,
      status: data.status || 'CONFIRMED',
      depositAmount: Number(data.depositAmount) || 0,
      depositPaid: !!data.depositPaid,
      notes: data.notes || '',
      createdAt: new Date().toISOString()
    };

    this.reservations = [newReservation, ...(this.reservations || [])];
    this.lsSave(LS.RESERVATIONS, this.reservations);
    this.notify();

    // Async sync to backend if online
    if (api && typeof api.isOnline === 'function' && api.isOnline()) {
      api.createReservation(newReservation).catch(() => {});
    }

    return newReservation;
  }

  updateReservation(id, updates) {
    const idx = (this.reservations || []).findIndex(r => r.id === id);
    if (idx === -1) return null;
    this.reservations[idx] = { ...this.reservations[idx], ...updates, updatedAt: new Date().toISOString() };
    this.lsSave(LS.RESERVATIONS, this.reservations);
    this.notify();

    if (api && typeof api.isOnline === 'function' && api.isOnline()) {
      api.updateReservation(id, updates).catch(() => {});
    }

    return this.reservations[idx];
  }

  seatReservation(id, tableId = null, tableName = null) {
    const existing = (this.reservations || []).find(r => r.id === id);
    if (!existing) return null;

    const finalTableId = tableId || existing.tableId;
    const finalTableName = tableName || existing.tableName;

    const updated = this.updateReservation(id, {
      status: 'SEATED',
      seatedAt: new Date().toISOString(),
      tableId: finalTableId,
      tableName: finalTableName
    });

    if (api && typeof api.isOnline === 'function' && api.isOnline()) {
      api.seatReservation(id, { tableId: finalTableId, tableName: finalTableName }).catch(() => {});
    }

    return updated;
  }

  cancelReservation(id) {
    return this.updateReservation(id, {
      status: 'CANCELLED',
      cancelledAt: new Date().toISOString()
    });
  }

  getReservationsForDate(dateStr) {
    const target = dateStr || new Date().toISOString().slice(0, 10);
    return (this.reservations || []).filter(r => {
      const rDate = (r.reservationDate || '').slice(0, 10);
      return rDate === target;
    });
  }

  getUpcomingTableReservation(tableId, dateStr = null) {
    const target = dateStr || new Date().toISOString().slice(0, 10);
    const dayReservations = this.getReservationsForDate(target);
    return dayReservations.find(r => 
      r.tableId === tableId && 
      (r.status === 'CONFIRMED' || r.status === 'PENDING')
    ) || null;
  }

  // ── Table State Lifecycle Management ──
  getTableState(tableId) {
    if (!tableId) return null;
    if (!this.tableStates) this.tableStates = {};
    return this.tableStates[tableId] || {
      status: 'VACANT',
      orderId: null,
      partySize: null,
      seatedAt: null,
      billPrintedAt: null,
      dirtyAt: null,
      notes: ''
    };
  }

  setTableState(tableId, status, meta = {}) {
    if (!tableId) return;
    if (!this.tableStates) this.tableStates = {};
    const current = this.tableStates[tableId] || {};
    const updated = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
      ...meta
    };
    if (status === 'VACANT') {
      updated.orderId = null;
      updated.partySize = null;
      updated.seatedAt = null;
      updated.billPrintedAt = null;
      updated.dirtyAt = null;
      updated.notes = '';
    }
    this.tableStates[tableId] = updated;
    this.lsSave(LS.TABLE_STATES, this.tableStates);
    bus.emit(EVENTS.TABLE_STATE_CHANGED, { tableId, status, ...updated });
    this.notify();
    return updated;
  }

  markTableClean(tableId) {
    return this.setTableState(tableId, 'VACANT', {
      cleanedAt: new Date().toISOString()
    });
  }

  markTableBillPrinted(tableId, orderId = null) {
    return this.setTableState(tableId, 'BILL_PRINTED', {
      billPrintedAt: new Date().toISOString(),
      orderId: orderId || this.tableStates?.[tableId]?.orderId || null
    });
  }

  // ── EFTPOS / Card Terminal Batch Management ──
  getCardBatches() {
    return this.cardBatches || [];
  }

  getOpenCardBatch(terminalId = 'TERM-01') {
    if (!this.cardBatches) this.cardBatches = [];
    let batch = this.cardBatches.find(b => b.terminalId === terminalId && b.status === 'OPEN');
    if (!batch) {
      batch = {
        id: 'BATCH-' + Date.now(),
        terminalId,
        status: 'OPEN',
        openedAt: new Date().toISOString(),
        transactions: [],
        totalCount: 0,
        totalAmount: 0,
        brandBreakdown: { VISA: 0, MASTERCARD: 0, AMEX: 0, DEBIT: 0, OTHER: 0 },
        settledAt: null,
        settledBy: null,
        countedTotal: null,
        discrepancy: 0,
        notes: ''
      };
      this.cardBatches.push(batch);
      this.lsSave(LS.CARD_BATCHES, this.cardBatches);
    }
    return batch;
  }

  recordCardTransaction(order) {
    if (!order) return null;
    const method = String(order.paymentMethod || '').toUpperCase();
    const isCard = method === 'CARD' || method.includes('CARD') || method === 'CREDIT' || method === 'DEBIT';
    if (!isCard) return null;

    const terminalId = order.terminalId || 'TERM-01';
    const batch = this.getOpenCardBatch(terminalId);

    const amount = parseFloat(order.total) || 0;
    const brand = (order.cardBrand || (Math.round(amount * 100) % 2 === 0 ? 'VISA' : 'MASTERCARD')).toUpperCase();
    const cardLast4 = order.cardLast4 || String(Math.floor(1000 + Math.random() * 9000));
    const authCode = order.authCode || 'AUTH-' + Math.floor(100000 + Math.random() * 900000);

    const tx = {
      id: 'CTX-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      orderId: order.id,
      orderNo: order.orderNo || order.id,
      amount,
      brand,
      cardLast4,
      authCode,
      terminalId,
      timestamp: order.timestamp || new Date().toISOString()
    };

    batch.transactions.push(tx);
    batch.totalCount = batch.transactions.length;
    batch.totalAmount = Math.round((batch.totalAmount + amount) * 100) / 100;
    if (!batch.brandBreakdown) {
      batch.brandBreakdown = { VISA: 0, MASTERCARD: 0, AMEX: 0, DEBIT: 0, OTHER: 0 };
    }
    const bKey = ['VISA', 'MASTERCARD', 'AMEX', 'DEBIT'].includes(brand) ? brand : 'OTHER';
    batch.brandBreakdown[bKey] = Math.round(((batch.brandBreakdown[bKey] || 0) + amount) * 100) / 100;

    this.lsSave(LS.CARD_BATCHES, this.cardBatches);
    return tx;
  }

  settleCardBatch(terminalId = 'TERM-01', { countedTotal, settlementNotes, settledBy } = {}) {
    const batch = this.getOpenCardBatch(terminalId);
    const counted = countedTotal !== undefined && countedTotal !== null ? parseFloat(countedTotal) : batch.totalAmount;
    batch.status = 'SETTLED';
    batch.settledAt = new Date().toISOString();
    batch.settledBy = settledBy || this.currentUser?.name || 'Cashier';
    batch.countedTotal = counted;
    batch.discrepancy = Math.round((counted - batch.totalAmount) * 100) / 100;
    batch.notes = settlementNotes || '';

    this.lsSave(LS.CARD_BATCHES, this.cardBatches);
    bus.emit(EVENTS.CARD_BATCH_SETTLED, { batch });
    this.notify();
    return batch;
  }

  // ── Multi-Channel Delivery Aggregator Integration ──
  getAggregatorOrders() {
    return this.aggregatorOrders || [];
  }

  addAggregatorOrder(data = {}) {
    if (!this.aggregatorOrders) this.aggregatorOrders = [];
    const channel = (data.channel || 'UBEREATS').toUpperCase();
    const prefix = channel === 'UBEREATS' ? 'UE' : channel === 'DOORDASH' ? 'DD' : 'DL';
    const channelOrderId = data.channelOrderId || `#${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;

    const order = {
      id: 'AGG-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      channel, // 'UBEREATS' | 'DOORDASH' | 'DELIVEROO'
      channelOrderId,
      customerName: data.customerName || 'Aggregator Guest',
      customerPhone: data.customerPhone || '+1-555-0199',
      courierName: data.courierName || 'Courier Assigned',
      courierEta: data.courierEta || 25, // minutes
      items: data.items || [
        { name: 'House Burger Combo', qty: 1, price: 15.50, notes: 'Extra Pickles' },
        { name: 'Crispy Fries', qty: 1, price: 4.50 },
        { name: 'Iced Tea', qty: 1, price: 3.00 }
      ],
      subtotal: data.subtotal || 23.00,
      deliveryFee: data.deliveryFee || 2.99,
      tax: data.tax || 1.84,
      total: data.total || 27.83,
      status: data.status || 'NEW', // NEW -> ACCEPTED -> PREPPING -> READY_FOR_COURIER -> PICKED_UP -> CANCELLED
      paymentStatus: 'PAID_ONLINE',
      createdAt: data.createdAt || new Date().toISOString(),
      acceptedAt: null,
      readyAt: null,
      pickedUpAt: null
    };

    this.aggregatorOrders.unshift(order);
    this.lsSave(LS.AGGREGATOR_ORDERS, this.aggregatorOrders);
    bus.emit(EVENTS.AGGREGATOR_ORDER_RECEIVED, { order });
    this.notify();
    return order;
  }

  updateAggregatorOrderStatus(orderId, status, meta = {}) {
    if (!this.aggregatorOrders) return null;
    const order = this.aggregatorOrders.find(o => o.id === orderId);
    if (!order) return null;

    order.status = status;
    const now = new Date().toISOString();
    if (status === 'ACCEPTED' && !order.acceptedAt) order.acceptedAt = now;
    if (status === 'READY_FOR_COURIER' && !order.readyAt) order.readyAt = now;
    if (status === 'PICKED_UP' && !order.pickedUpAt) order.pickedUpAt = now;
    Object.assign(order, meta);

    this.lsSave(LS.AGGREGATOR_ORDERS, this.aggregatorOrders);
    this.notify();
    return order;
  }

  getFinancialReport({ from, to, outletId } = {}) {
    let orders = this.orders || [];
    let expenses = this.expenses || [];

    if (outletId) {
      orders = orders.filter(o => !o.outletId || o.outletId === outletId);
      expenses = expenses.filter(e => !e.outletId || e.outletId === outletId);
    }

    if (from || to) {
      const fromTime = from ? new Date(from.length <= 10 ? from + 'T00:00:00' : from).getTime() : 0;
      const toTime = to ? new Date(to.length <= 10 ? to + 'T23:59:59.999' : to).getTime() : Infinity;

      orders = orders.filter(o => {
        const t = new Date(o.timestamp || o.createdAt).getTime();
        return t >= fromTime && t <= toTime;
      });

      expenses = expenses.filter(e => {
        const t = new Date(e.date || e.createdAt).getTime();
        return t >= fromTime && t <= toTime;
      });
    }

    let grossSales = 0;
    let totalDiscount = 0;
    let netSales = 0;
    let taxCollected = 0;
    let serviceChargeCollected = 0;
    let totalRevenue = 0;

    const paymentMap = { CASH: 0, CARD: 0, QR_PAY: 0, BANK_TRANSFER: 0, ACCOUNT: 0, OTHER: 0 };
    const orderTypeMap = { TAKEOUT: 0, DINE_IN: 0, DELIVERY: 0 };

    orders.forEach(o => {
      const sub = parseFloat(o.subtotal) || 0;
      const disc = parseFloat(o.discount) || 0;
      const tx = parseFloat(o.tax) || 0;
      const sc = parseFloat(o.serviceCharge) || 0;
      const tot = parseFloat(o.total) || 0;

      grossSales += sub;
      totalDiscount += disc;
      netSales += Math.max(0, sub - disc);
      taxCollected += tx;
      serviceChargeCollected += sc;
      totalRevenue += tot;

      const ot = (o.orderType || 'TAKEOUT').toUpperCase();
      orderTypeMap[ot] = (orderTypeMap[ot] || 0) + tot;

      const pm = normalizePaymentMethod(o.paymentMethod);
      paymentMap[pm] = (paymentMap[pm] || 0) + (parseFloat(o.amountTendered) || tot);
    });

    let totalExpenses = 0;
    const categoryMap = {};
    const expensePaymentMap = {};

    expenses.forEach(e => {
      const amt = parseFloat(e.amount) || 0;
      totalExpenses += amt;

      const cat = (e.category || 'OTHER').toUpperCase();
      if (!categoryMap[cat]) categoryMap[cat] = { category: cat, amount: 0, count: 0 };
      categoryMap[cat].amount += amt;
      categoryMap[cat].count += 1;

      const m = (e.paymentMethod || 'CASH').toUpperCase();
      if (!expensePaymentMap[m]) expensePaymentMap[m] = { method: m, amount: 0, count: 0 };
      expensePaymentMap[m].amount += amt;
      expensePaymentMap[m].count += 1;
    });

    const operatingProfit = (netSales + serviceChargeCollected) - totalExpenses;
    const netProfit = operatingProfit;
    const profitMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

    return {
      period: { from, to },
      sales: {
        orderCount: orders.length,
        grossSales: Math.round(grossSales * 100) / 100,
        totalDiscount: Math.round(totalDiscount * 100) / 100,
        netSales: Math.round(netSales * 100) / 100,
        taxCollected: Math.round(taxCollected * 100) / 100,
        serviceChargeCollected: Math.round(serviceChargeCollected * 100) / 100,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        avgTicket: orders.length > 0 ? Math.round((totalRevenue / orders.length) * 100) / 100 : 0,
      },
      profit: {
        grossProfit: Math.round(netSales * 100) / 100,
        operatingProfit: Math.round(operatingProfit * 100) / 100,
        netProfit: Math.round(netProfit * 100) / 100,
        profitMargin: Math.round(profitMargin * 10) / 10,
      },
      expenses: {
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        count: expenses.length,
        byCategory: Object.values(categoryMap).sort((a, b) => b.amount - a.amount),
        byPaymentMethod: Object.values(expensePaymentMap).sort((a, b) => b.amount - a.amount),
      },
      paymentBreakdown: Object.entries(paymentMap).filter(([_, total]) => total > 0).map(([method, total]) => ({ method, total })),
      revenueByType: Object.entries(orderTypeMap).map(([orderType, revenue]) => ({ orderType, revenue })),
    };
  }

  createSnapshot() {
    return {
      manifest: {
        format: 'POSLITE_ENTERPRISE_SNAPSHOT',
        version: '1.0',
        createdAt: new Date().toISOString(),
        tenantId: this.settings?.activeTenantId || 'default',
        outletId: this.settings?.activeOutletId || 'outlet-1',
        shopName: this.settings?.shopName || 'BoliPOS Lite',
        counts: {
          products: this.products.length,
          categories: this.categories.length,
          orders: this.orders.length,
          customers: this.customers.length,
          reservations: this.reservations?.length || 0,
          expenses: this.expenses?.length || 0,
          outlets: this.outlets?.length || 0,
          modifierGroups: this.modifierGroups?.length || 0,
        }
      },
      products: this.products,
      categories: this.categories,
      customers: this.customers,
      orders: this.orders,
      settings: this.settings,
      outlets: this.outlets,
      modifierGroups: this.modifierGroups,
      reservations: this.reservations || [],
      expenses: this.expenses || [],
      suppliers: this.suppliers || [],
      purchaseOrders: this.purchaseOrders || [],
      transfers: this.transfers || [],
      giftCards: this.giftCards || [],
      waitlist: this.waitlist || [],
      drivers: this.drivers || [],
      tableStates: this.tableStates || {},
      cardBatches: this.cardBatches || [],
      aggregatorOrders: this.aggregatorOrders || [],
    };
  }

  async restoreFromSnapshot(snapshot, { mode = 'REPLACE' } = {}) {
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error('Invalid snapshot data: Must be a JSON object');
    }

    const mergeArrays = (existing = [], incoming = []) => {
      if (!Array.isArray(incoming)) return existing;
      if (mode === 'REPLACE') return [...incoming];
      const map = new Map();
      (existing || []).forEach(item => { if (item?.id) map.set(item.id, item); });
      (incoming || []).forEach(item => { if (item?.id) map.set(item.id, item); });
      return Array.from(map.values());
    };

    if (snapshot.products && Array.isArray(snapshot.products)) {
      this.products = mergeArrays(this.products, snapshot.products);
      this.lsSave(LS.PRODUCTS, this.products);
      await this.saveToDB('products', this.products);
    }

    if (snapshot.categories && Array.isArray(snapshot.categories)) {
      this.categories = mergeArrays(this.categories, snapshot.categories);
      this.lsSave(LS.CATEGORIES, this.categories);
      await this.saveToDB('categories', this.categories);
    }

    if (snapshot.customers && Array.isArray(snapshot.customers)) {
      this.customers = mergeArrays(this.customers, snapshot.customers);
      this.lsSave(LS.CUSTOMERS, this.customers);
      await this.saveToDB('customers', this.customers);
    }

    if (snapshot.orders && Array.isArray(snapshot.orders)) {
      this.orders = mergeArrays(this.orders, snapshot.orders);
      this.lsSave(LS.ORDERS, this.orders);
      await this.saveToDB('orders', this.orders);
    }

    if (snapshot.expenses && Array.isArray(snapshot.expenses)) {
      this.expenses = mergeArrays(this.expenses, snapshot.expenses);
      this.lsSave(LS.EXPENSES, this.expenses);
      await this.saveToDB('expenses', this.expenses);
    }

    if (snapshot.reservations && Array.isArray(snapshot.reservations)) {
      this.reservations = mergeArrays(this.reservations, snapshot.reservations);
      this.lsSave(LS.RESERVATIONS, this.reservations);
    }

    if (snapshot.tableStates && typeof snapshot.tableStates === 'object') {
      this.tableStates = mode === 'REPLACE' ? { ...snapshot.tableStates } : { ...this.tableStates, ...snapshot.tableStates };
      this.lsSave(LS.TABLE_STATES, this.tableStates);
    }

    if (snapshot.cardBatches && Array.isArray(snapshot.cardBatches)) {
      this.cardBatches = mergeArrays(this.cardBatches, snapshot.cardBatches);
      this.lsSave(LS.CARD_BATCHES, this.cardBatches);
    }

    if (snapshot.aggregatorOrders && Array.isArray(snapshot.aggregatorOrders)) {
      this.aggregatorOrders = mergeArrays(this.aggregatorOrders, snapshot.aggregatorOrders);
      this.lsSave(LS.AGGREGATOR_ORDERS, this.aggregatorOrders);
    }

    if (snapshot.outlets && Array.isArray(snapshot.outlets)) {
      this.outlets = mergeArrays(this.outlets, snapshot.outlets);
      this.lsSave(LS.OUTLETS, this.outlets);
    }

    if (snapshot.modifierGroups && Array.isArray(snapshot.modifierGroups)) {
      this.modifierGroups = mergeArrays(this.modifierGroups, snapshot.modifierGroups);
      this.lsSave(LS.MODIFIER_GROUPS, this.modifierGroups);
    }

    if (snapshot.suppliers && Array.isArray(snapshot.suppliers)) {
      this.suppliers = mergeArrays(this.suppliers, snapshot.suppliers);
      this.lsSave(LS.SUPPLIERS, this.suppliers);
    }

    if (snapshot.purchaseOrders && Array.isArray(snapshot.purchaseOrders)) {
      this.purchaseOrders = mergeArrays(this.purchaseOrders, snapshot.purchaseOrders);
      this.lsSave(LS.PURCHASE_ORDERS, this.purchaseOrders);
    }

    if (snapshot.transfers && Array.isArray(snapshot.transfers)) {
      this.transfers = mergeArrays(this.transfers, snapshot.transfers);
      this.lsSave(LS.TRANSFERS, this.transfers);
    }

    if (snapshot.giftCards && Array.isArray(snapshot.giftCards)) {
      this.giftCards = mergeArrays(this.giftCards, snapshot.giftCards);
      this.lsSave(LS.GIFT_CARDS, this.giftCards);
    }

    if (snapshot.waitlist && Array.isArray(snapshot.waitlist)) {
      this.waitlist = mergeArrays(this.waitlist, snapshot.waitlist);
      this.lsSave(LS.WAITLIST, this.waitlist);
    }

    if (snapshot.drivers && Array.isArray(snapshot.drivers)) {
      this.drivers = mergeArrays(this.drivers, snapshot.drivers);
      this.lsSave(LS.DRIVERS, this.drivers);
    }

    if (snapshot.settings && typeof snapshot.settings === 'object') {
      if (mode === 'REPLACE') {
        this.settings = { ...snapshot.settings };
      } else {
        this.settings = { ...this.settings, ...snapshot.settings };
      }
      this.lsSave(LS.SETTINGS, this.settings);
      await this.saveToDB('settings', this.settings);
    }

    this.notify();
    bus.emit(EVENTS.SYNC_COMPLETED, { source: 'DISASTER_RECOVERY_RESTORE', mode });
    return {
      success: true,
      mode,
      counts: {
        products: this.products.length,
        categories: this.categories.length,
        orders: this.orders.length,
        customers: this.customers.length,
        reservations: this.reservations?.length || 0,
        expenses: this.expenses?.length || 0,
      }
    };
  }

  resetToSampleData() {
    localStorage.clear();
    this.init();
    this.notify();
  }
}

export const store = new Store();
