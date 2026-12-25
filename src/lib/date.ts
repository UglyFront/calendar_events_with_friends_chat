import { plural } from './format';

export const MONTHS_NOM = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAYS_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

const DAY_FORMS: [string, string, string] = ['день', 'дня', 'дней'];
const MINUTE = 60_000;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Локальная дата → 'YYYY-MM-DD' (без сдвигов часового пояса, в отличие от toISOString). */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' → локальная полночь. */
export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toISODate(parseISODate(iso)) === iso;
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Разница в календарных днях: to - from. */
export function diffInDays(fromIso: string, toIso: string): number {
  const from = parseISODate(fromIso).getTime();
  const to = parseISODate(toIso).getTime();
  return Math.round((to - from) / 86_400_000);
}

/** Индекс дня недели, где понедельник = 0, воскресенье = 6. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Сетка месяца на 42 ячейки (6 недель, неделя с понедельника) для поповера выбора даты. */
export interface MonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export function getMonthCells(year: number, month: number): MonthCell[] {
  const first = new Date(year, month, 1);
  const offset = weekdayIndex(first);
  const today = todayISO();
  const cells: MonthCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const date = new Date(year, month, 1 - offset + i);
    const iso = toISODate(date);
    cells.push({
      iso,
      day: date.getDate(),
      inMonth: date.getMonth() === month && date.getFullYear() === year,
      isToday: iso === today,
      isWeekend: weekdayIndex(date) >= 5,
    });
  }

  return cells;
}

export function formatMonthYear(year: number, month: number): string {
  return `${MONTHS_NOM[month]} ${year}`;
}

/** «26 декабря, суббота» */
export function formatDateLong(iso: string): string {
  const date = parseISODate(iso);
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]}, ${WEEKDAYS_FULL[weekdayIndex(date)]}`;
}

/** «26 дек» или «сб, 26 дек» */
export function formatDateShort(iso: string, withWeekday = false): string {
  const date = parseISODate(iso);
  const base = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return withWeekday ? `${WEEKDAYS_SHORT[weekdayIndex(date)].toLowerCase()}, ${base}` : base;
}

/** «Сегодня» / «Завтра» / «Вчера» / «26 декабря» (+ год, если он отличается). */
export function formatRelativeDay(iso: string, now = new Date()): string {
  const diff = diffInDays(toISODate(now), iso);
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff === -1) return 'Вчера';
  const date = parseISODate(iso);
  const yearSuffix = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]}${yearSuffix}`;
}

/** «Сегодня» / «Завтра» / «Через 3 дня» / null (для прошедших). */
export function formatCountdown(iso: string, now = new Date()): string | null {
  const diff = diffInDays(toISODate(now), iso);
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff > 1) return `Через ${diff} ${plural(diff, DAY_FORMS)}`;
  return null;
}

/** Время из ISO-даты/времени в локальном формате «ЧЧ:ММ». */
export function formatTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Время для списка чатов: сегодня — «ЧЧ:ММ», в этом году — «26 дек», иначе «26.12.2025». */
export function formatChatTime(isoDateTime: string, now = new Date()): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  if (toISODate(date) === toISODate(now)) return formatTime(isoDateTime);
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  }
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** Разделитель дней в переписке (по дате сообщения). */
export function formatMessageDay(isoDateTime: string, now = new Date()): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  return formatRelativeDay(toISODate(date), now);
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(normalized / 60))}:${pad(normalized % 60)}`;
}

export function timeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** «1 ч 30 мин» — длительность события. */
export function formatDuration(startTime: string, endTime: string): string {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start === null || end === null || end <= start) return '';
  const diff = end - start;
  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ч`);
  if (minutes > 0) parts.push(`${minutes} мин`);
  return parts.join(' ');
}

export { MINUTE };
