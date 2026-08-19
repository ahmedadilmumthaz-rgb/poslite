// BoliFlow POS — Multi-Tab Protection
// Prevents multiple tabs from corrupting state via BroadcastChannel

class MultiTabGuard {
  constructor() {
    this.channel = null;
    this.tabId = null;
    this.isLeader = false;
    this._onTakeover = null;
    this._onBecameLeader = null;
  }

  init(onTakeover = null, onBecameLeader = null) {
    this._onTakeover = onTakeover;
    this._onBecameLeader = onBecameLeader;

    try {
      this.channel = new BroadcastChannel('boliflow_tab_guard');
    } catch {
      console.warn('[MultiTab] BroadcastChannel not supported');
      this.isLeader = true;
      return;
    }

    this.tabId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // Listen for heartbeats from other tabs
    this.channel.onmessage = (event) => {
      const { type, tabId: senderTabId } = event.data;

      if (type === 'HEARTBEAT') {
        // Another tab is alive — respond if we're the leader
        if (this.isLeader && senderTabId !== this.tabId) {
          this.channel.postMessage({ type: 'LEADER_ALIVE', tabId: this.tabId });
        }
      }

      if (type === 'LEADER_ALIVE') {
        // We are not the leader
        this.isLeader = false;
      }

      if (type === 'TAB_OPEN') {
        // New tab opened — if we are leader, tell them
        if (this.isLeader) {
          this.channel.postMessage({ type: 'LEADER_ALIVE', tabId: this.tabId });
        }
      }

      if (type === 'TAKEOVER') {
        // Another tab is taking over leadership
        if (senderTabId !== this.tabId) {
          this.isLeader = false;
          if (this._onTakeover) this._onTakeover();
        }
      }
    };

    // Announce our presence
    this.channel.postMessage({ type: 'TAB_OPEN', tabId: this.tabId });

    // Send heartbeats
    this._heartbeatInterval = setInterval(() => {
      if (this.isLeader) {
        this.channel.postMessage({ type: 'HEARTBEAT', tabId: this.tabId });
      }
    }, 2000);

    // After a short delay, if no leader responded, we become leader
    setTimeout(() => {
      if (!this.isLeader) return;
      if (this._onBecameLeader) this._onBecameLeader();
    }, 500);

    // Clean up on close
    window.addEventListener('beforeunload', () => {
      this.channel.postMessage({ type: 'TAB_CLOSED', tabId: this.tabId });
      this.channel.close();
      clearInterval(this._heartbeatInterval);
    });
  }

  takeLeadership() {
    if (!this.channel) return;
    this.isLeader = true;
    this.channel.postMessage({ type: 'TAKEOVER', tabId: this.tabId });
    if (this._onBecameLeader) this._onBecameLeader();
  }

  getIsLeader() {
    return this.isLeader;
  }
}

export const multiTabGuard = new MultiTabGuard();
