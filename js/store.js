import { INITIAL_PRODUCTS, INITIAL_CATEGORIES, INITIAL_CUSTOMERS, INITIAL_SETTINGS, MODIFIER_GROUPS, INITIAL_OUTLETS, INITIAL_TENANTS } from './sampleData.js';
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
};

// Normalize frontend payment method -> backend PaymentMethod enum
const PAYMENT_METHOD_MAP = {
  cash: 'CASH',
  card: 'CARD',
  qr: 'QR_PAY',
  'qr_pay': 'QR_PAY',
  'bank_transfer': 'BANK_TRANSFER',
  bank: 'BANK_TRANSFER',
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
    this.orders = this.lsLoad(LS.ORDERS, []);
    this.settings = this.lsLoad(LS.SETTINGS, INITIAL_SETTINGS);
    this.closings = this.lsLoad(LS.CLOSINGS, []);
    this.outletIdMap = {}; // local outlet id -> backend outlet UUID
    this.cart = this.lsLoad(LS.CART, {
      orderType: 'TAKEOUT', pickupNotes: '', customerPhone: '',
      items: [], customerId: '', discountType: 'fixed', discountValue: 0, paymentMethod: 'cash',
    });
  }

  // ── IndexedDB + localStorage persistence ──

  async loadFromDB() {
    try {
      const [products, categories, customers, orders, settings] = await Promise.all([
        offlineDB.getAll('products'),
        offlineDB.getAll('categories'),
        offlineDB.getAll('customers'),
        offlineDB.getAll('orders'),
        offlineDB.getAll('settings'),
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
        this.lsSave(LS.SETTINGS, this.settings);
      }

      this._ready = true;
      this.notify();
      console.log('[Store] Loaded from IndexedDB:', {
        products: this.products.length,
        categories: this.categories.length,
        customers: this.customers.length,
        orders: this.orders.length,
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
      const [products, categories, customers, orders, outlets] = await Promise.all([
        api.getProducts().catch(() => null),
        api.getCategories().catch(() => null),
        api.getCustomers().catch(() => null),
        api.getOrders().catch(() => null),
        api.getOutlets().catch(() => null),
      ]);

      if (products && Array.isArray(products) && products.length > 0) {
        this.products = products.map(p => ({
          id: p.id, name: p.name, description: p.description || '',
          price: parseFloat(p.price), category: p.category?.name || p.categoryId || 'Uncategorized',
          categoryId: p.categoryId, sku: p.sku || '', unit: p.unit || 'piece',
          image: p.image || '', isSignature: p.isSignature || false, active: p.active !== false,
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

  addItemWithModifiers(productId, selectedModifiers = [], prepNotes = '', qtyToAdd = 1) {
    const modKey = (selectedModifiers || []).map(m => m.id).sort().join(',');
    const existingIndex = this.cart.items.findIndex(i =>
      i.productId === productId &&
      ((i.selectedModifiers || []).map(m => m.id).sort().join(',') === modKey) &&
      ((i.prepNotes || '') === prepNotes)
    );

    if (existingIndex > -1) {
      this.cart.items[existingIndex].qty += qtyToAdd;
    } else {
      this.cart.items.push({
        lineId: `line-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        productId, qty: qtyToAdd,
        selectedModifiers: selectedModifiers || [], prepNotes: prepNotes || '',
      });
    }
    this.saveCart();
  }

  addToCart(productId, qtyToAdd = 1) {
    this.addItemWithModifiers(productId, [], '', qtyToAdd);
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
    this.saveCart();
  }

  setCartCustomer(customerId) {
    this.cart.customerId = customerId;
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
  }

  getCartCalculations() {
    let subtotal = 0;
    const items = this.cart.items.map(cartItem => {
      const product = this.products.find(p => p.id === cartItem.productId);
      const basePrice = product ? product.price : 0;
      const modTotal = (cartItem.selectedModifiers || []).reduce((sum, m) => sum + (parseFloat(m.price) || 0), 0);
      const price = basePrice + modTotal;
      const itemTotal = price * cartItem.qty;
      subtotal += itemTotal;
      return { ...cartItem, product, basePrice, price: Math.round(price * 100) / 100, itemTotal: Math.round(itemTotal * 100) / 100 };
    });

    let discountAmount = 0;
    if (this.cart.discountType === 'percent') {
      discountAmount = (subtotal * (this.cart.discountValue || 0)) / 100;
    } else {
      discountAmount = this.cart.discountValue || 0;
    }
    if (discountAmount > subtotal) discountAmount = subtotal;

    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const taxRate = parseFloat(this.settings.taxRate) || 0;
    const taxAmount = (taxableAmount * taxRate) / 100;
    const grandTotal = taxableAmount + taxAmount;

    return {
      items, subtotal: Math.round(subtotal * 100) / 100,
      discountAmount: Math.round(discountAmount * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      grandTotal: Math.round(grandTotal * 100) / 100,
    };
  }

  // ── ORDER TRANSACTIONS & KDS ──

  async completeSale(orderData) {
    const fullOrder = {
      ...orderData,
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
      notes: fullOrder.pickupNotes || fullOrder.notes || '',
      customerId: isUuid(fullOrder.customerId) ? fullOrder.customerId : undefined,
      items: this.cart.items.map(ci => {
        const product = this.products.find(p => p.id === ci.productId);
        const modTotal = (ci.selectedModifiers || []).reduce((s, m) => s + (parseFloat(m.price) || 0), 0);
        return {
          productId: ci.productId,
          quantity: ci.qty,
          price: Math.round(((product ? product.price : 0) + modTotal) * 100) / 100,
          modifiers: (ci.selectedModifiers || []).map(m => ({ name: m.name, price: parseFloat(m.price) || 0 })),
          notes: ci.prepNotes || undefined,
        };
      }),
      payments: (fullOrder.payments || [{ method: fullOrder.paymentMethod, amount: fullOrder.total || cartCalc.grandTotal }])
        .map(p => ({ method: normalizePaymentMethod(p.method), amount: p.amount, reference: p.reference })),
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

    this.orders.unshift(fullOrder);
    this.lsSave(LS.ORDERS, this.orders);
    await this.saveToDB('orders', this.orders);
    this.clearCart();
    this.notify();
    bus.emit(EVENTS.ORDER_CREATED, { order: fullOrder });
    return fullOrder;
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

  setActiveOutlet(outletId) {
    this.settings.activeOutletId = outletId;
    this.lsSave(LS.SETTINGS, this.settings);
    this.notify();
  }

  // ── PRODUCT CRUD ──

  async addProduct(productData) {
    const newProduct = {
      id: `prod-${Date.now()}`, active: true, isSignature: false,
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
          modifierGroupIds: newProduct.modifierGroupIds || [],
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
          name: newCustomer.name, phone: newCustomer.phone || '', email: newCustomer.email || '',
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
    return newCustomer;
  }

  // ── DAILY CLOSING ──

  getDailySalesSummary() {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = this.orders.filter(o => o.timestamp && o.timestamp.slice(0, 10) === todayStr && o.status === 'COMPLETED');

    let totalGross = 0, totalDiscount = 0, totalTax = 0, cashSales = 0, cardSales = 0, qrSales = 0;
    todayOrders.forEach(o => {
      totalGross += o.subtotal || 0;
      totalDiscount += o.discount || 0;
      totalTax += o.tax || 0;
      const method = (o.paymentMethod || 'cash').toLowerCase();
      if (method === 'cash') cashSales += o.total;
      else if (method === 'card') cardSales += o.total;
      else qrSales += o.total;
    });

    const netSales = totalGross - totalDiscount;
    return {
      todayStr, orderCount: todayOrders.length,
      totalGross: Math.round(totalGross * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      netSales: Math.round(netSales * 100) / 100,
      totalRevenue: Math.round((netSales + totalTax) * 100) / 100,
      cashSales: Math.round(cashSales * 100) / 100,
      cardSales: Math.round(cardSales * 100) / 100,
      qrSales: Math.round(qrSales * 100) / 100,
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

  resetToSampleData() {
    localStorage.clear();
    this.init();
    this.notify();
  }
}

export const store = new Store();
