// BoliFlow API — Structured Logger
// JSON-structured logging with tenant/user/action context

interface LogContext {
  tenantId?: string;
  userId?: string;
  action?: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  duration?: number;
  error?: string;
}

class StructuredLogger {
  private isProduction: boolean;

  constructor() {
    this.isProduction = process.env.NODE_ENV === 'production';
  }

  private format(level: string, message: string, context?: LogContext) {
    const entry: Record<string, any> = {
      level,
      time: new Date().toISOString(),
      msg: message,
    };

    if (context) {
      if (context.tenantId) entry.tenant = context.tenantId;
      if (context.userId) entry.user = context.userId;
      if (context.action) entry.action = context.action;
      if (context.entity) entry.entity = context.entity;
      if (context.entityId) entry.entityId = context.entityId;
      if (context.ip) entry.ip = context.ip;
      if (context.duration) entry.duration = `${context.duration}ms`;
      if (context.error) entry.error = context.error;
    }

    return this.isProduction ? JSON.stringify(entry) : this.prettyPrint(entry);
  }

  private prettyPrint(entry: Record<string, any>) {
    const { level, time, msg, ...rest } = entry;
    const colors: Record<string, string> = {
      info: '\x1b[36m',
      warn: '\x1b[33m',
      error: '\x1b[31m',
      debug: '\x1b[90m',
    };
    const reset = '\x1b[0m';
    const color = colors[level] || '';
    const ctx = Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : '';
    return `${color}${time} [${level.toUpperCase()}]${reset} ${msg}${ctx}`;
  }

  info(message: string, context?: LogContext) {
    console.log(this.format('info', message, context));
  }

  warn(message: string, context?: LogContext) {
    console.warn(this.format('warn', message, context));
  }

  error(message: string, context?: LogContext) {
    console.error(this.format('error', message, context));
  }

  debug(message: string, context?: LogContext) {
    if (!this.isProduction) {
      console.debug(this.format('debug', message, context));
    }
  }

  // ── Convenience methods for common actions ──

  auth(context: LogContext & { action: string }) {
    this.info(`auth:${context.action}`, context);
  }

  order(context: LogContext & { action: string }) {
    this.info(`order:${context.action}`, context);
  }

  product(context: LogContext & { action: string }) {
    this.info(`product:${context.action}`, context);
  }

  tenant(context: LogContext & { action: string }) {
    this.info(`tenant:${context.action}`, context);
  }

  email(context: LogContext & { action: string }) {
    this.info(`email:${context.action}`, context);
  }

  sync(context: LogContext & { action: string }) {
    this.info(`sync:${context.action}`, context);
  }

  request(context: LogContext & { action: string; duration: number }) {
    this.info(`request:${context.action}`, context);
  }
}

export const logger = new StructuredLogger();
