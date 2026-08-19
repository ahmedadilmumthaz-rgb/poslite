// BoliFlow POS — API Client
// Connects frontend to backend via REST API with offline fallback

const API_BASE = localStorage.getItem('boliflow_api_url') || 'http://localhost:3000/api';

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
}

export const api = new ApiClient();
