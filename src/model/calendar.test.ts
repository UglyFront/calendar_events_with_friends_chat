import { describe, expect, it } from 'vitest';
import { createCalendar, months } from './calendar';

const monthIndex = (key: string): number => months.indexOf(key);

function toISO(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseCell(cellDate: string): Date {
  const [day, monthKey, year] = cellDate.split('/');
  return new Date(Number(year), monthIndex(monthKey), Number(day));
}

/**
 * Регрессионные тесты оригинального календарного модуля (модель 2022 года).
 * Фиксируют его поведение, чтобы редизайн не сломал логику.
 */
describe('createCalendar — оригинальная логика', () => {
  it('всегда возвращает 42 ячейки (6 недель) для любого месяца 2019–2030', () => {
    for (let year = 2019; year <= 2030; year += 1) {
      for (const month of months) {
        expect(createCalendar(month, year)).toHaveLength(42);
      }
    }
  });

  it('даты идут подряд без пропусков и дублей, начиная с понедельника', () => {
    for (let year = 2019; year <= 2030; year += 1) {
      for (const month of months) {
        const grid = createCalendar(month, year);
        const first = parseCell(grid[0].date);
        expect((first.getDay() + 6) % 7).toBe(0);
        for (let i = 1; i < grid.length; i += 1) {
          const prev = parseCell(grid[i - 1].date);
          const expectedNext = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
          expect(toISO(parseCell(grid[i].date))).toBe(toISO(expectedNext));
        }
        const last = parseCell(grid[41].date);
        expect((last.getDay() + 6) % 7).toBe(6);
      }
    }
  });

  it('число дней в месяце совпадает с григорианским календарём (2000–2099)', () => {
    for (let year = 2000; year <= 2099; year += 1) {
      for (const month of months) {
        const inMonth = createCalendar(month, year).filter((cell) => !cell.notThisMount);
        expect(inMonth).toHaveLength(new Date(year, monthIndex(month) + 1, 0).getDate());
      }
    }
  });

  it('первое число месяца стоит в правильной колонке', () => {
    for (let year = 2024; year <= 2027; year += 1) {
      for (const month of months) {
        const grid = createCalendar(month, year);
        const firstOfMonth = new Date(year, monthIndex(month), 1);
        const column = (firstOfMonth.getDay() + 6) % 7;
        expect(grid[column].notThisMount).toBeFalsy();
        expect(parseCell(grid[column].date).getDate()).toBe(1);
        expect(parseCell(grid[column].date).getMonth()).toBe(monthIndex(month));
      }
    }
  });

  it('корректно обрабатывает високосные годы (2024, 2028, 2000)', () => {
    for (const year of [2024, 2028, 2000]) {
      const february = createCalendar('Feb', year).filter((cell) => !cell.notThisMount);
      expect(february).toHaveLength(29);
    }
    const nonLeap = createCalendar('Feb', 2023).filter((cell) => !cell.notThisMount);
    expect(nonLeap).toHaveLength(28);
  });

  it('дни соседних месяцев помечает флагом notThisMount', () => {
    const grid = createCalendar('Dec', 2026);
    for (const cell of grid) {
      const date = parseCell(cell.date);
      expect(Boolean(cell.notThisMount)).toBe(date.getMonth() !== 11);
    }
  });
});
