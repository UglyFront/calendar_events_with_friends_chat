const TOKEN_KEY = 'povod.token';

let authToken: string | null = readToken();
let unauthorizedHandler: (() => void) | null = null;
let unauthorizedTimer: number | null = null;

function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export const tokenStorage = {
  get(): string | null {
    return authToken;
  },
  set(token: string | null): void {
    authToken = token;
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* приватный режим — живём в памяти */
    }
  },
};

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getErrorMessage(error: unknown, fallback = 'Что-то пошло не так. Попробуйте ещё раз'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return fallback;
}

function extractMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'message' in data) {
    const raw = (data as { message?: unknown }).message;
    if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
    if (typeof raw === 'string' && raw.trim()) return raw;
  }
  return fallback;
}

function fallbackByStatus(status: number): string {
  if (status === 401) return 'Нужно войти в аккаунт';
  if (status === 403) return 'Недостаточно прав';
  if (status === 404) return 'Не найдено';
  if (status === 409) return 'Уже существует';
  if (status === 413) return 'Файл слишком большой';
  return 'Ошибка сервера. Попробуйте ещё раз';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, formData, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (auth && authToken) headers.Authorization = `Bearer ${authToken}`;

  let payload: BodyInit | undefined;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте подключение к сети', 0);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) notifyUnauthorized();
    throw new ApiError(extractMessage(data, fallbackByStatus(response.status)), response.status);
  }

  return data as T;
}

function notifyUnauthorized(): void {
  if (!unauthorizedHandler) return;
  // Несколько параллельных запросов могут вернуть 401 одновременно — схлопываем в один вызов.
  if (unauthorizedTimer !== null) return;
  unauthorizedTimer = window.setTimeout(() => {
    unauthorizedTimer = null;
    unauthorizedHandler?.();
  }, 0);
}
