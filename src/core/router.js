// BoliFlow Core — Simple Hash Router

import { bus, EVENTS } from './events.js';

export class Router {
  constructor() {
    this.routes = new Map();
    this.currentRoute = 'home';
    this.onNavigate = null;
  }

  register(routeId, handler) {
    this.routes.set(routeId, handler);
  }

  navigate(routeId) {
    if (!this.routes.has(routeId)) {
      console.warn(`Route "${routeId}" not registered`);
      return;
    }
    this.currentRoute = routeId;
    bus.emit(EVENTS.ROUTE_CHANGED, { route: routeId });
    const handler = this.routes.get(routeId);
    if (handler) handler();
  }

  getCurrentRoute() {
    return this.currentRoute;
  }

  isRoute(routeId) {
    return this.currentRoute === routeId;
  }
}

export const router = new Router();
