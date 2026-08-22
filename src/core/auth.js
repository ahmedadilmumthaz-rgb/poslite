// BoliFlow Core — Auth Module
// Real API authentication with JWT + offline fallback to demo mode

import { Persistence, STORAGE_KEYS } from './persistence.js';
import { bus, EVENTS } from './events.js';
import { api } from '../../js/api-client.js';

const authPersistence = new Persistence('auth_v1');

class AuthManager {
  constructor() {
    this.user = authPersistence.load(null);
    this._hydrated = false;
  }

  async hydrate() {
    if (this._hydrated) return;
    const token = api.getToken();
    if (token && !this.user) {
      try {
        const me = await api.getMe();
        this.user = me.user || me;
        authPersistence.save(this.user);
      } catch {
        this.user = null;
        authPersistence.clear();
      }
    }
    this._hydrated = true;
  }

  getCurrentUser() {
    if (this.user) return this.user;
    // Check onboarding-stored user data
    try {
      const stored = JSON.parse(localStorage.getItem('boliflow_current_user') || 'null');
      if (stored && stored.id) return stored;
    } catch {}
    return this.getDefaultUser();
  }

  async signIn({ email = '', password = '' }) {
    // Try real API first
    if (api.isOnline()) {
      try {
        const data = await api.login(email, password);
        this.user = data.user;
        authPersistence.save(this.user);
        bus.emit(EVENTS.ROLE_CHANGED, { user: this.user });
        return this.user;
      } catch (err) {
        console.warn('[Auth] API login failed:', err.message);
        // Fall through to demo mode
      }
    }

    // Fallback: demo mode
    this.user = {
      id: 'user-demo',
      email: email || 'demo@boliflow.com',
      name: 'Demo Cashier',
      role: 'MANAGER',
      tenantId: 'tenant-1',
      createdAt: new Date().toISOString()
    };
    authPersistence.save(this.user);
    bus.emit(EVENTS.ROLE_CHANGED, { user: this.user });
    return this.user;
  }

  signOut() {
    this.user = null;
    authPersistence.clear();
    api.clearTokens();
  }

  setRole(role) {
    if (this.user) {
      this.user.role = role;
      authPersistence.save(this.user);
      bus.emit(EVENTS.ROLE_CHANGED, { user: this.user });
    }
  }

  getDefaultUser() {
    return {
      id: 'user-demo',
      email: 'demo@boliflow.com',
      name: 'Demo Cashier',
      role: 'MANAGER',
      tenantId: 'tenant-1',
      createdAt: new Date().toISOString()
    };
  }

  isAuthenticated() {
    return this.user !== null || !!api.getToken();
  }
}

export const auth = new AuthManager();
