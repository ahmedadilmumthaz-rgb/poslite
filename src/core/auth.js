// BoliFlow Core — Auth Module
// JWT authentication against the API (no offline/demo fallback in production)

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
    return null;
  }

  async signIn({ email = '', password = '' }) {
    const data = await api.login(email, password);
    this.user = data.user;
    authPersistence.save(this.user);
    bus.emit(EVENTS.ROLE_CHANGED, { user: this.user });
    return this.user;
  }

  signOut() {
    this.user = null;
    authPersistence.clear();
    api.clearTokens();
  }

  isAuthenticated() {
    return this.user !== null || !!api.getToken();
  }
}

export const auth = new AuthManager();
