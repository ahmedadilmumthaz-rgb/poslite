// BoliFlow POS — API Client
// Connects frontend to backend via REST API with offline fallback

const API_BASE = localStorage.getItem('boliflow_api_url') || '/api';

function httpError(response, body) {
  const error = new Error(body.message || body.error || `HTTP ${response.status}`);
  error.status = response.status;
  error.body = body;
  return error;
}

class ApiClient {
  constructor() {
    this.baseUrl = API_BASE;
  }

  getToken() {
    return localStorage.getItem('boliflow_auth_token');
  }

  setToken(token) {
    localStorage.setItem('boliflow_auth_token', token);
  }

  setRefreshToken(token) {
    localStorage.setItem('boliflow_refresh_token', token);
  }

  clearTokens() {
    localStorage.removeItem('boliflow_auth_token');
    localStorage.removeItem('boliflow_refresh_token');
  }

  isOnline() {
    return navigator.onLine;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const token = this.getToken();

    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Handle token expiration
    if (response.status === 401 && !endpoint.includes('/auth/')) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${this.getToken()}`;
        const retryResponse = await fetch(url, { ...options, headers });
        if (!retryResponse.ok) {
          const err = await retryResponse.json().catch(() => ({}));
          throw httpError(retryResponse, err);
        }
        return retryResponse.json();
      }
      this.clearTokens();
      throw new Error('SESSION_EXPIRED');
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw httpError(response, err);
    }

    // DELETE returns 204 No Content
    if (response.status === 204) return null;
    return response.json();
  }

  async refreshAccessToken() {
    const refreshToken = localStorage.getItem('boliflow_refresh_token');
    if (!refreshToken) return false;

    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return false;
      const data = await response.json();
      this.setToken(data.accessToken);
      if (data.refreshToken) this.setRefreshToken(data.refreshToken);
      return true;
    } catch {
      return false;
    }
  }

  // ── Auth ──────────────────────────────────────────────
  async login(email, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setToken(data.accessToken);
    this.setRefreshToken(data.refreshToken);
    return data;
  }

  async getMe() {
    return this.request('/auth/me');
  }

  async pinSwitch(pin, userId) {
    const data = await this.request('/auth/pin-switch', {
      method: 'POST',
      body: JSON.stringify({ pin, userId }),
    });
    if (data.accessToken) this.setToken(data.accessToken);
    if (data.refreshToken) this.setRefreshToken(data.refreshToken);
    return data;
  }

  // ── Products ──────────────────────────────────────────
  async getProducts() {
    return this.request('/products');
  }

  async createProduct(data) {
    return this.request('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateProduct(id, data) {
    return this.request(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProduct(id) {
    return this.request(`/products/${id}`, { method: 'DELETE' });
  }

  // ── Categories ────────────────────────────────────────
  async getCategories() {
    return this.request('/categories');
  }

  async createCategory(data) {
    return this.request('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCategory(id, data) {
    return this.request(`/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteCategory(id) {
    return this.request(`/categories/${id}`, { method: 'DELETE' });
  }

  // ── Customers ─────────────────────────────────────────
  async getCustomers() {
    return this.request('/customers');
  }

  async createCustomer(data) {
    return this.request('/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCustomer(id, data) {
    return this.request(`/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteCustomer(id) {
    return this.request(`/customers/${id}`, {
      method: 'DELETE',
    });
  }

  async recordCustomerPayment(customerId, data) {
    return this.request(`/customers/${customerId}/payments`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ── Outlets ───────────────────────────────────────────
  async getOutlets() {
    return this.request('/outlets');
  }

  async createOutlet(data) {
    return this.request('/outlets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateOutlet(id, data) {
    return this.request(`/outlets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteOutlet(id) {
    return this.request(`/outlets/${id}`, { method: 'DELETE' });
  }

  // ── Orders ────────────────────────────────────────────
  async getOrders(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.from) params.append('from', filters.from);
    if (filters.to) params.append('to', filters.to);
    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/orders${query}`);
  }

  async createOrder(data) {
    return this.request('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateOrderStatus(id, status) {
    return this.request(`/orders/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  async updateDeliveryStatus(id, data) {
    return this.request(`/orders/${id}/delivery`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async refundOrder(id, data = {}) {
    return this.request(`/orders/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async emailReceipt(id, email, customerName) {
    return this.request(`/orders/${id}/email-receipt`, {
      method: 'POST',
      body: JSON.stringify({ email, customerName }),
    });
  }

  // ── Shifts ────────────────────────────────────────────
  async getCurrentShift() {
    return this.request('/shifts/current');
  }

  async openShift(data) {
    return this.request('/shifts/open', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async closeShift(id, data) {
    return this.request(`/shifts/${id}/close`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ── Timeclock & Attendance ────────────────────────────
  async getTimeclockStatus(pin) {
    return this.request(`/timeclock/status?pin=${encodeURIComponent(pin)}`);
  }

  async timeclockClockIn(pin, notes = '') {
    return this.request('/timeclock/clock-in', {
      method: 'POST',
      body: JSON.stringify({ pin, notes }),
    });
  }

  async timeclockBreak(pin, action) {
    return this.request('/timeclock/break', {
      method: 'POST',
      body: JSON.stringify({ pin, action }),
    });
  }

  async timeclockClockOut(pin, notes = '') {
    return this.request('/timeclock/clock-out', {
      method: 'POST',
      body: JSON.stringify({ pin, notes }),
    });
  }

  async getTimeclockEntries(params = {}) {
    const qs = Object.keys(params).length > 0 ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/timeclock/entries${qs}`);
  }

  // ── Reports ───────────────────────────────────────────
  async getDailySales(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/reports/daily-sales${qs}`);
  }

  async getTopProducts(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/reports/top-products${qs}`);
  }

  async getRevenueByType(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/reports/revenue-by-type${qs}`);
  }

  async getPaymentBreakdown(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/reports/payment-breakdown${qs}`);
  }

  async getFinancialSummary(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/reports/financial-summary${qs}`);
  }

  async sendDailyZReport(data) {
    return this.request('/reports/send-z-report', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ── Expenses ──────────────────────────────────────────
  async getExpenses(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/expenses${qs}`);
  }

  async getExpenseSummary(params) {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return this.request(`/expenses/summary${qs}`);
  }

  async createExpense(data) {
    return this.request('/expenses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateExpense(id, data) {
    return this.request(`/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteExpense(id) {
    return this.request(`/expenses/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Auth: Invite & Team ──────────────────────────────
  async invite(email, role, name, tenantId) {
    return this.request('/auth/invite', {
      method: 'POST',
      body: JSON.stringify({ email, role, name, tenantId }),
    });
  }

  async getUsers(tenantId) {
    const qs = tenantId ? `?tenantId=${tenantId}` : '';
    return this.request(`/users${qs}`);
  }

  async updateUser(id, data) {
    return this.request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async setUserPin(id, pin) {
    return this.request(`/users/${id}/pin`, {
      method: 'PUT',
      body: JSON.stringify({ pin }),
    });
  }

  async deactivateUser(id) {
    return this.request(`/users/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Auth: Password Reset ─────────────────────────────
  async forgotPassword(email) {
    return this.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token, newPassword) {
    return this.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  }

  async acceptInvite(token, name, password) {
    return this.request('/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify({ token, name, password }),
    });
  }

  async changePassword(currentPassword, newPassword) {
    return this.request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  // ── Auth: Subscription Check ─────────────────────────
  async checkSubscription() {
    return this.request('/auth/subscription-check');
  }

  // ── Store Settings ──────────────────────────────────
  async getStoreSettings() {
    return this.request('/admin/settings');
  }

  async updateStoreSettings(data) {
    return this.request('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // ── Email Settings ──────────────────────────────────
  async getEmailSettings() {
    return this.request('/email-settings');
  }

  async updateEmailSettings(data) {
    return this.request('/email-settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async testSmtpConnection(data) {
    return this.request('/email-settings/test', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ── Tenants (SaaS platform) ─────────────────────────
  async getTenants(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') qs.set(key, value);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request(`/tenants${suffix}`);
  }

  async getTenantStats() {
    return this.request('/tenants/stats');
  }

  async getTenantAudit(id, params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') qs.set(key, value);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request(`/tenants/${id}/audit${suffix}`);
  }

  async updateTenant(id, data) {
    return this.request(`/tenants/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTenant(id) {
    return this.request(`/tenants/${id}`, { method: 'DELETE' });
  }

  async extendTenantTrial(id, days) {
    return this.request(`/tenants/${id}/trial/extend`, {
      method: 'POST',
      body: JSON.stringify({ days }),
    });
  }

  async endTenantTrial(id) {
    return this.request(`/tenants/${id}/trial/end`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // ── Landing page content ────────────────────────────
  async getLandingConfig() {
    return this.request('/public/landing');
  }

  async getAdminLandingConfig() {
    return this.request('/admin/landing');
  }

  async saveLandingConfig(data) {
    return this.request('/admin/landing', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // ── Billing / Swipe ─────────────────────────────────
  async getBillingConfig() {
    return this.request('/billing/config');
  }

  async createBillingCheckout(data) {
    return this.request('/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getBillingOrder(id) {
    return this.request(`/billing/orders/${encodeURIComponent(id)}`);
  }

  async getSwipeSettings() {
    return this.request('/admin/swipe');
  }

  async saveSwipeSettings(data) {
    return this.request('/admin/swipe', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async testSwipeSettings() {
    return this.request('/admin/swipe/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // ── Platform Assets (domains & buckets, SUPER_ADMIN) ──
  async getDomains(tenantId) {
    return this.request(`/platform-assets/${tenantId}/domains`);
  }

  async addDomain(tenantId, domain) {
    return this.request(`/platform-assets/${tenantId}/domains`, {
      method: 'POST',
      body: JSON.stringify({ domain }),
    });
  }

  async deleteDomain(tenantId, id) {
    return this.request(`/platform-assets/${tenantId}/domains/${id}`, { method: 'DELETE' });
  }

  async getBuckets(tenantId) {
    return this.request(`/platform-assets/${tenantId}/buckets`);
  }

  async addBucket(tenantId, name, visibility) {
    return this.request(`/platform-assets/${tenantId}/buckets`, {
      method: 'POST',
      body: JSON.stringify({ name, visibility }),
    });
  }

  async setBucketVisibility(tenantId, id, visibility) {
    return this.request(`/platform-assets/${tenantId}/buckets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility }),
    });
  }

  async deleteBucket(tenantId, id) {
    return this.request(`/platform-assets/${tenantId}/buckets/${id}`, { method: 'DELETE' });
  }

  // ── Users (team members) ────────────────────────────
  async getUsers(tenantId) {
    const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
    return this.request(`/users${qs}`);
  }

  async updateUser(id, data) {
    return this.request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deactivateUser(id) {
    return this.request(`/users/${id}`, { method: 'DELETE' });
  }

  // ── Access Requests ─────────────────────────────────
  async requestAccess(data) {
    return this.request('/onboarding/request-access', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getAccessRequests() {
    return this.request('/admin/access-requests');
  }

  async approveAccessRequest(id) {
    return this.request(`/admin/access-requests/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async rejectAccessRequest(id) {
    return this.request(`/admin/access-requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // ── Upgrade Requests ────────────────────────────────
  async requestUpgrade(data) {
    return this.request('/upgrade-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getUpgradePaymentInfo() {
    return this.request('/upgrade-requests/info');
  }

  async attachUpgradeReceipt(id, data) {
    return this.request(`/upgrade-requests/${id}/receipt`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getUpgradeRequests(status) {
    const qs = status ? `?status=${status}` : '';
    return this.request(`/admin/upgrade-requests${qs}`);
  }

  async resolveUpgradeRequest(id, action, data) {
    return this.request(`/admin/upgrade-requests/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    });
  }

  // ── File Upload ──────────────────────────────────
  async uploadImage(file) {
    // Try uploading to server S3 / R2 storage
    try {
      const formData = new FormData();
      formData.append('file', file);

      const token = this.getToken();
      const response = await fetch(`${this.baseUrl}/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (response.ok) {
        const res = await response.json();
        let fileUrl = res.url || '';
        if (fileUrl.startsWith('/')) {
          try {
            const origin = this.baseUrl.startsWith('http') ? new URL(this.baseUrl).origin : window.location.origin;
            fileUrl = `${origin}${fileUrl}`;
          } catch {
            fileUrl = `${window.location.origin}${fileUrl}`;
          }
        }
        return { url: fileUrl, key: res.key, bucket: res.bucket };
      }
    } catch (err) {
      console.warn('[API] S3 upload request failed, falling back to local image data:', err);
    }

    // Fallback: Convert file directly to client Data URL so user is never blocked
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve({ url: e.target.result });
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  }

  // ── Suppliers & Vendors ──────────────────────────
  async getSuppliers() {
    return this.request('/suppliers');
  }

  async createSupplier(data) {
    return this.request('/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSupplier(id, data) {
    return this.request(`/suppliers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSupplier(id) {
    return this.request(`/suppliers/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Purchase Orders & Stock Intake ───────────────
  async getPurchaseOrders(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/purchase-orders${qs ? '?' + qs : ''}`);
  }

  async createPurchaseOrder(data) {
    return this.request('/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getPurchaseOrder(id) {
    return this.request(`/purchase-orders/${id}`);
  }

  async updatePurchaseOrder(id, data) {
    return this.request(`/purchase-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async receivePurchaseOrder(id) {
    return this.request(`/purchase-orders/${id}/receive`, {
      method: 'POST',
    });
  }

  async deletePurchaseOrder(id) {
    return this.request(`/purchase-orders/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Multi-Outlet Stock Transfers ─────────────────
  async getStockTransfers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/stock-transfers${qs ? '?' + qs : ''}`);
  }

  async createStockTransfer(data) {
    return this.request('/stock-transfers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getStockTransfer(id) {
    return this.request(`/stock-transfers/${id}`);
  }

  async dispatchStockTransfer(id) {
    return this.request(`/stock-transfers/${id}/dispatch`, {
      method: 'POST',
    });
  }

  async receiveStockTransfer(id) {
    return this.request(`/stock-transfers/${id}/receive`, {
      method: 'POST',
    });
  }

  async deleteStockTransfer(id) {
    return this.request(`/stock-transfers/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Gift Cards & Stored-Value ─────────────────────
  async getGiftCards(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/gift-cards${qs ? '?' + qs : ''}`);
  }

  async lookupGiftCard(cardNumber) {
    return this.request(`/gift-cards/lookup/${encodeURIComponent(cardNumber)}`);
  }

  async issueGiftCard(data) {
    return this.request('/gift-cards', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async reloadGiftCard(id, amount, notes = '') {
    return this.request(`/gift-cards/${id}/reload`, {
      method: 'POST',
      body: JSON.stringify({ amount, notes }),
    });
  }

  async redeemGiftCard(id, amount, orderId = null, notes = '') {
    return this.request(`/gift-cards/${id}/redeem`, {
      method: 'POST',
      body: JSON.stringify({ amount, orderId, notes }),
    });
  }

  async voidGiftCard(id) {
    return this.request(`/gift-cards/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Table Reservations ────────────────────────────
  async getReservations(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/reservations${qs ? '?' + qs : ''}`);
  }

  async getReservation(id) {
    return this.request(`/reservations/${id}`);
  }

  async createReservation(data) {
    return this.request('/reservations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateReservation(id, data) {
    return this.request(`/reservations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async seatReservation(id, data = {}) {
    return this.request(`/reservations/${id}/seat`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteReservation(id) {
    return this.request(`/reservations/${id}`, {
      method: 'DELETE',
    });
  }
}

export const api = new ApiClient();
