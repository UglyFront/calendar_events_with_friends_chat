import {
  createSlice,
  type PayloadAction,
  type ThunkAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { createCalendar, months } from '../model/calendar';
import type { IChangeMonth } from '../model/calendarTypes';
import { parseISODate, toISODate, todayISO } from '../lib/date';
import { clearAuth } from './authSlice';
import type { RootState } from './index';

/**
 * Хранилище календаря из оригинального проекта.
 * Редьюсеры (incrementYear, decrementYear, upRangeYear, downRangeYear, setYear,
 * changeMonth, setMonth) и вычисление сетки через createCalendar сохранены без изменений.
 * Добавлены только выбранное число (selectedDate) и сброс при выходе из аккаунта.
 */
function rangeYear(year: number): number[] {
  const rangeYearArr = [];

  for (let i = year - 10; i < year + 10; i++) {
    rangeYearArr.push(i);
  }

  return rangeYearArr;
}

function createInitialState(): CalendarState {
  const date: string = new Date().toString();
  const yearNow: number = +date.split(' ')[3];
  const monthNow: string = date.split(' ')[1];

  return {
    year: yearNow,
    month: monthNow,
    yearRange: rangeYear(yearNow),
    calendar: createCalendar(monthNow, yearNow),
    selectedDate: toISODate(new Date()),
  };
}

export interface CalendarState {
  year: number;
  month: string;
  yearRange: number[];
  calendar: ReturnType<typeof createCalendar>;
  selectedDate: string;
}

const initialState: CalendarState = createInitialState();

export const calendarSlice = createSlice({
  name: 'calendar',
  initialState,
  reducers: {
    incrementYear: (state): void => {
      state.year += 1;
      state.yearRange = rangeYear(state.year);
      state.calendar = createCalendar(state.month, state.year);
    },

    decrementYear: (state): void => {
      state.year -= 1;
      state.yearRange = rangeYear(state.year);
      state.calendar = createCalendar(state.month, state.year);
    },

    upRangeYear(state): void {
      const minYearInRange = state.yearRange[0];
      state.yearRange = rangeYear(minYearInRange);
    },

    downRangeYear(state): void {
      const maxYearInRange = state.yearRange[state.yearRange.length - 1];
      state.yearRange = rangeYear(maxYearInRange);
    },

    setYear(state, action: PayloadAction<number>): void {
      state.year = action.payload;
      state.calendar = createCalendar(state.month, state.year);
    },

    changeMonth(state, action: PayloadAction<IChangeMonth>): void {
      const idx = months.indexOf(state.month);

      if (action.payload.plus) {
        if (idx + 1 === months.length) {
          state.month = months[0];
          state.year += 1;
          state.calendar = createCalendar(state.month, state.year);
        } else {
          state.month = months[idx + 1];
          state.calendar = createCalendar(state.month, state.year);
        }
      } else {
        if (idx === 0) {
          state.month = months[months.length - 1];
          state.year -= 1;
          state.calendar = createCalendar(state.month, state.year);
        } else {
          state.month = months[idx - 1];
          state.calendar = createCalendar(state.month, state.year);
        }
      }
    },

    setMonth(state, action: PayloadAction<string>): void {
      state.month = action.payload;
      state.calendar = createCalendar(state.month, state.year);
    },

    /** Выбранный день в формате ISO — для панели дня и формы события. */
    selectDate(state, action: PayloadAction<string>): void {
      state.selectedDate = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(clearAuth, () => createInitialState());
  },
});

export const {
  incrementYear,
  decrementYear,
  changeMonth,
  setYear,
  upRangeYear,
  downRangeYear,
  setMonth,
  selectDate,
} = calendarSlice.actions;
export default calendarSlice.reducer;

/**
 * Показать дату в календаре (переключить месяц/год и выбрать день).
 * Прошедшие даты игнорируются — они заблокированы для планирования,
 * а выбранный день не должен «уезжать» в прошлое после сохранения старого события.
 */
export const focusCalendarDate =
  (iso: string): ThunkAction<void, RootState, unknown, UnknownAction> =>
  (dispatch) => {
    if (iso < todayISO()) return;
    const date = parseISODate(iso);
    dispatch(setMonth(months[date.getMonth()]));
    dispatch(setYear(date.getFullYear()));
    dispatch(selectDate(iso));
  };
