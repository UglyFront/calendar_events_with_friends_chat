import { months } from '../model/calendar';

/**
 * Адаптеры между форматом ячейки оригинального календаря ('26/Dec/2026')
 * и ISO-датой событий нового API ('2026-12-26'). Саму логику календаря не трогают.
 */
export function cellDateToISO(cellDate: string): string {
  const [day, monthKey, year] = cellDate.split('/');
  const monthIndex = months.indexOf(monthKey);
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${(day ?? '1').padStart(2, '0')}`;
}

export function monthKeyFromISO(iso: string): string {
  const monthNumber = Number(iso.slice(5, 7));
  return months[monthNumber - 1] ?? months[0];
}
