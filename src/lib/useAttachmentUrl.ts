import { useEffect, useState } from 'react';
import { tokenStorage } from '../api/http';

export interface AttachmentUrlState {
  src: string;
  loading: boolean;
  error: boolean;
}

/**
 * Загружает вложение чата через авторизованный GET /api/chats/:chatId/attachments/:file
 * (с Bearer-токеном) и возвращает локальный blob:-URL. На диске сервера вложения
 * зашифрованы, публичная /static/ их не отдаёт.
 *
 * Legacy-ссылки /static/... (старые сообщения) используются как есть.
 * Blob-URL освобождается при размонтировании сообщения.
 */
export function useAttachmentUrl(url: string, kind?: string): AttachmentUrlState {
  const isLegacy = url.startsWith('/static/');
  const [state, setState] = useState<AttachmentUrlState>(() =>
    isLegacy
      ? { src: url, loading: false, error: false }
      : { src: '', loading: Boolean(url), error: false },
  );

  useEffect(() => {
    if (!url) {
      setState({ src: '', loading: false, error: false });
      return undefined;
    }
    if (isLegacy) {
      setState({ src: url, loading: false, error: false });
      return undefined;
    }

    let alive = true;
    let objectUrl: string | null = null;
    const controller = new AbortController();
    setState({ src: '', loading: true, error: false });

    const requestUrl =
      kind && !url.includes('?')
        ? `${url}?kind=${encodeURIComponent(kind)}`
        : url;
    const token = tokenStorage.get();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    (async () => {
      try {
        const response = await fetch(requestUrl, { headers, signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        const blob = await response.blob();
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ src: objectUrl, loading: false, error: false });
      } catch {
        if (alive) setState({ src: '', loading: false, error: true });
      }
    })();

    return () => {
      alive = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, kind, isLegacy]);

  return state;
}
