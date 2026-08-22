// BoliFlow POS — API Client
// Connects frontend to backend via REST API with offline fallback

const API_BASE = localStorage.getItem('boliflow_api_url') || '/api';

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
          throw new Error(err.message || err.error || `HTTP ${retryResponse.status}`);
        }
        return retryResponse.json();
      }
      this.clearTokens();
      throw new Error('SESSION_EXPIRED');
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || err.error || `HTTP ${response.status}`);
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

  async refundOrder(id) {
    return this.request(`/orders/${id}/refund`, {
      method: 'POST',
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

  // ── Reports ───────────────────────────────────────────
  async getDailySales() {
    return this.request('/reports/daily-sales');
  }

  async getTopProducts() {
    return this.request('/reports/top-products');
  }

  async getRevenueByType() {
    return this.request('/reports/revenue-by-type');
  }

  async getPaymentBreakdown() {
    return this.request('/reports/payment-breakdown');
  }

  async sendDailyZReport(data) {
    return this.request('/reports/send-z-report', {
      method: 'POST',
      body: JSON.stringify(data),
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
  async getTenants() {
    return this.request('/tenants');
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
    return this.request('/access-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getAccessRequests() {
    return this.request('/admin/access-requests');
  }

  async approveAccessRequest(id) {
    return this.request(`/admin/access-requests/${id}/approve`, { method: 'POST' });
  }

  async rejectAccessRequest(id) {
    return this.request(`/admin/access-requests/${id}/reject`, { method: 'POST' });
  }

  // ── File Upload ──────────────────────────────────
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);

    const token = this.getToken();
    const response = await fetch(`${this.baseUrl}/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Upload failed' }));
      throw new Error(err.error || `Upload failed: ${response.status}`);
    }

    return response.json();
  }
}

export const api = new ApiClient();
