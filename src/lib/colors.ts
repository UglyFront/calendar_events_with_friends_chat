export interface EventColor {
  value: string;
  name: string;
}

export const EVENT_COLORS: EventColor[] = [
  { value: '#FF5A2D', name: 'Мандарин' },
  { value: '#3D3AE8', name: 'Индиго' },
  { value: '#1F9D6B', name: 'Шалфей' },
  { value: '#E8A317', name: 'Янтарь' },
  { value: '#D9468F', name: 'Фуксия' },
  { value: '#2C8FD9', name: 'Лазурь' },
  { value: '#7B4FD6', name: 'Сирень' },
  { value: '#5B564C', name: 'Графит' },
];

export const DEFAULT_EVENT_COLOR = EVENT_COLORS[0].value;

export function normalizeColor(color: string): string {
  const upper = color.toUpperCase();
  return EVENT_COLORS.some((item) => item.value === upper) ? upper : DEFAULT_EVENT_COLOR;
}

export function colorName(color: string): string {
  return EVENT_COLORS.find((item) => item.value === color.toUpperCase())?.name ?? 'Цвет';
}

function parseHex(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = match[1];
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

/** Затемнённый/осветлённый вариант цвета через альфу — для мягких подложек. */
export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return `rgba(28, 26, 22, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/** Достаточно ли тёмный цвет, чтобы поверх него писать светлым текстом. */
export function contrastText(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return '#1C1A16';
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.2 ? '#1C1A16' : '#FFFDF8';
}

export const AVATAR_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: '#FFD8C9', fg: '#8A2B12' },
  { bg: '#DCDBFF', fg: '#2E2BB0' },
  { bg: '#CDEEDC', fg: '#166646' },
  { bg: '#FFE7B0', fg: '#7A5208' },
  { bg: '#FFD3E2', fg: '#922A58' },
  { bg: '#CBE7FF', fg: '#155A91' },
  { bg: '#E8DCFF', fg: '#553196' },
  { bg: '#E4DFD2', fg: '#4B463C' },
];

export function avatarColors(seed: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[index];
}

/** Вариант цвета с прозрачностью для inline-стилей (CSS-переменные). */
export function eventVars(color: string, softAlpha = 0.14): Record<string, string> {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_EVENT_COLOR;
  return {
    '--ev': safe,
    '--ev-soft': hexToRgba(safe, softAlpha),
    '--ev-contrast': contrastText(safe),
  };
}
