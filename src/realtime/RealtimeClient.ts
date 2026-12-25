import type { RealtimeEvent } from '../api/types';

export type RealtimeListener = (event: RealtimeEvent) => void;
export type ConnectionListener = (connected: boolean) => void;

const HEARTBEAT_INTERVAL = 25_000;
const PENDING_SEND_TTL = 15_000;

/**
 * WebSocket-клиент с автопереподключением (экспоненциальная задержка),
 * heartbeat (ping/pong) и отслеживанием статуса авторизованного соединения.
 * Одно соединение на вкладку; события отдаются в колбэк (их обрабатывает useRealtime).
 */
export class RealtimeClient {
  private ws: WebSocket | null = null;
  private closed = false;
  private attempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private awaitingPong = false;
  private connectedNotified = false;
  private readonly token: string;
  private readonly onEvent: RealtimeListener;
  private readonly onConnectionChange?: ConnectionListener;

  constructor(token: string, onEvent: RealtimeListener, onConnectionChange?: ConnectionListener) {
    this.token = token;
    this.onEvent = onEvent;
    this.onConnectionChange = onConnectionChange;
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private notifyConnection(connected: boolean): void {
    if (this.connectedNotified === connected) return;
    this.connectedNotified = connected;
    this.onConnectionChange?.(connected);
  }

  connect(): void {
    if (this.closed || this.ws) return;

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}/ws?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    this.awaitingPong = false;

    ws.onopen = () => {
      // Авторизацию подтверждает сервер событием ready; параллельно шлём ping, чтобы заметить «полуоткрытый» сокет.
      this.startHeartbeat(ws);
    };

    ws.onmessage = (event) => {
      let data: RealtimeEvent;
      try {
        data = JSON.parse(String(event.data)) as RealtimeEvent;
      } catch {
        return;
      }
      if (!data || typeof data !== 'object' || !('type' in data)) return;

      if (data.type === 'pong') {
        this.awaitingPong = false;
        return;
      }
      if (data.type === 'ready') {
        // Сбрасываем backoff только после успешной авторизации на сервере
        this.attempts = 0;
        this.awaitingPong = false;
        this.notifyConnection(true);
      }
      this.onEvent(data);
    };

    ws.onclose = (event) => {
      if (this.ws === ws) this.ws = null;
      this.stopHeartbeat();
      this.notifyConnection(false);
      if (this.closed) return;
      if (event.code === 4401) {
        // Токен отклонён сервером — переподключаться бессмысленно до повторного входа
        this.onEvent({ type: 'error', message: 'Сессия истекла — войдите снова' });
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* noop */
      }
    };
  }

  private startHeartbeat(ws: WebSocket): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
      if (this.awaitingPong) {
        // Сервер не ответил на предыдущий ping — считаем соединение мёртвым и переподключаемся.
        try {
          ws.close();
        } catch {
          /* noop */
        }
        return;
      }
      this.awaitingPong = true;
      try {
        ws.send(JSON.stringify({ type: 'ping' }));
      } catch {
        /* onclose сработает сам */
      }
    }, HEARTBEAT_INTERVAL);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.awaitingPong = false;
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer !== null) return;
    const delay = Math.min(1000 * 2 ** this.attempts, 15_000);
    this.attempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  disconnect(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = null;
      ws.onclose = null;
      ws.onmessage = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch {
        /* noop */
      }
    }
    this.notifyConnection(false);
  }

  send(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

/* ============ Ожидающие отправки: чтобы вернуть текст при ошибке сервера ============ */

interface PendingSend {
  handler: (message: string) => void;
  timer: number;
}

const pendingSends = new Map<string, PendingSend>();

export function createRequestId(): string {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Регистрирует обработчик ошибки для конкретной WS-отправки (сам «испаряется» через 15 секунд). */
export function trackPendingSend(requestId: string, handler: (message: string) => void): void {
  const existing = pendingSends.get(requestId);
  if (existing) window.clearTimeout(existing.timer);
  const timer = window.setTimeout(() => {
    pendingSends.delete(requestId);
  }, PENDING_SEND_TTL);
  pendingSends.set(requestId, { handler, timer });
}

/** Вызывает обработчик, если ошибка относится к отправленному сообщению. */
export function resolvePendingSendError(requestId: string | undefined, message: string): boolean {
  if (!requestId) return false;
  const pending = pendingSends.get(requestId);
  if (!pending) return false;
  window.clearTimeout(pending.timer);
  pendingSends.delete(requestId);
  pending.handler(message);
  return true;
}

let activeClient: RealtimeClient | null = null;

export function setActiveRealtimeClient(client: RealtimeClient | null): void {
  activeClient = client;
}

/** Точка отправки из UI (композер чата) в активное WS-соединение. */
export const realtime = {
  isConnected(): boolean {
    return activeClient?.connected ?? false;
  },
  sendMessage(payload: {
    chatId: string;
    text?: string;
    attachment?: { url: string; type: string; name: string };
    requestId?: string;
  }): boolean {
    if (!activeClient) return false;
    return activeClient.send({ type: 'message:send', ...payload });
  },
  sendTyping(chatId: string): boolean {
    if (!activeClient) return false;
    return activeClient.send({ type: 'typing', chatId });
  },
};
