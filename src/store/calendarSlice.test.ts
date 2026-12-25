import { describe, expect, it } from 'vitest';
import calendarReducer, {
  changeMonth,
  decrementYear,
  downRangeYear,
  incrementYear,
  selectDate,
  setMonth,
  setYear,
  upRangeYear,
} from './calendarSlice';
import { createCalendar } from '../model/calendar';

function freshState() {
  return calendarReducer(undefined, { type: '@@INIT' });
}

describe('calendarSlice — редьюсеры оригинального стора', () => {
  it('changeMonth вперёд: декабрь → январь следующего года', () => {
    const start = { ...freshState(), month: 'Dec', year: 2026, calendar: createCalendar('Dec', 2026) };
    const next = calendarReducer(start, changeMonth({ plus: true }));
    expect(next.month).toBe('Jan');
    expect(next.year).toBe(2027);
    expect(next.calendar).toHaveLength(42);
    const inMonth = next.calendar.filter((cell) => !cell.notThisMount);
    expect(inMonth[0].date).toBe('1/Jan/2027');
    expect(inMonth).toHaveLength(31);
  });

  it('changeMonth назад: январь → декабрь предыдущего года', () => {
    const start = { ...freshState(), month: 'Jan', year: 2027, calendar: createCalendar('Jan', 2027) };
    const next = calendarReducer(start, changeMonth({ plus: false }));
    expect(next.month).toBe('Dec');
    expect(next.year).toBe(2026);
    expect(next.calendar).toHaveLength(42);
  });

  it('changeMonth в середине года не меняет год', () => {
    const start = { ...freshState(), month: 'May', year: 2026, calendar: createCalendar('May', 2026) };
    expect(calendarReducer(start, changeMonth({ plus: true })).month).toBe('Jun');
    expect(calendarReducer(start, changeMonth({ plus: true })).year).toBe(2026);
    expect(calendarReducer(start, changeMonth({ plus: false })).month).toBe('Apr');
    expect(calendarReducer(start, changeMonth({ plus: false })).year).toBe(2026);
  });

  it('setMonth и setYear перестраивают сетку', () => {
    let state = freshState();
    state = calendarReducer(state, setMonth('Feb'));
    state = calendarReducer(state, setYear(2024));
    expect(state.month).toBe('Feb');
    expect(state.year).toBe(2024);
    expect(state.calendar.filter((cell) => !cell.notThisMount)).toHaveLength(29);
  });

  it('incrementYear / decrementYear двигают год и диапазон лет', () => {
    const start = { ...freshState(), year: 2026, yearRange: [2016, 2026, 2035] };
    const next = calendarReducer(start, incrementYear());
    expect(next.year).toBe(2027);
    expect(next.yearRange[0]).toBe(2017);
    expect(next.yearRange[next.yearRange.length - 1]).toBe(2036);
    const prev = calendarReducer(next, decrementYear());
    expect(prev.year).toBe(2026);
  });

  it('upRangeYear / downRangeYear листают диапазон лет', () => {
    const start = { ...freshState(), year: 2026, yearRange: Array.from({ length: 20 }, (_, i) => 2016 + i) };
    const up = calendarReducer(start, upRangeYear());
    expect(up.yearRange[0]).toBe(2006);
    expect(up.yearRange[up.yearRange.length - 1]).toBe(2025);
    const down = calendarReducer(start, downRangeYear());
    expect(down.yearRange[0]).toBe(2025);
    expect(down.yearRange[down.yearRange.length - 1]).toBe(2044);
  });

  it('selectDate сохраняет выбранный день', () => {
    const next = calendarReducer(freshState(), selectDate('2026-12-31'));
    expect(next.selectedDate).toBe('2026-12-31');
  });
});
