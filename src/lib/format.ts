export type PluralForms = [one: string, few: string, many: string];

export function plural(count: number, forms: PluralForms): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function pluralize(count: number, forms: PluralForms): string {
  return `${count} ${plural(count, forms)}`;
}

export const EVENT_FORMS: PluralForms = ['событие', 'события', 'событий'];
export const FRIEND_FORMS: PluralForms = ['друг', 'друга', 'друзей'];
export const MEMBER_FORMS: PluralForms = ['участник', 'участника', 'участников'];
export const MESSAGE_FORMS: PluralForms = ['сообщение', 'сообщения', 'сообщений'];
export const DAY_FORMS: PluralForms = ['день', 'дня', 'дней'];
export const REQUEST_FORMS: PluralForms = ['заявка', 'заявки', 'заявок'];

export function cx(...items: Array<string | false | null | undefined>): string {
  return items.filter(Boolean).join(' ');
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0]?.[0] ?? '';
  const second = parts.length > 1 ? (parts[1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

export function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function getLastNameInitial(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return '';
  return `${parts[1][0]?.toUpperCase() ?? ''}.`;
}

export function attachmentPreview(type: string, fallbackName = ''): string {
  if (type === 'image') return 'Фото';
  if (type === 'video') return 'Видео';
  if (type === 'audio') return 'Аудио';
  return fallbackName || 'Файл';
}

/** Короткое описание сообщения для превью в списке чатов и тостов. */
export function messagePreview(message: { text: string; fileType: string; fileName?: string }): string {
  const text = message.text.trim();
  if (text) return text;
  if (message.fileType === 'audio' && (message.fileName ?? '').startsWith('voice-')) {
    return 'Голосовое сообщение';
  }
  return attachmentPreview(message.fileType, message.fileName);
}

export function clampText(text: string, max = 80): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
