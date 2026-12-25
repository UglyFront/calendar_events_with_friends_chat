import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { clearAuth } from './authSlice';

export type ToastKind = 'success' | 'error' | 'info';
export type EventModalMode = 'create' | 'view' | 'edit';
export type Theme = 'light' | 'dark';
export type ThemePreference = 'system' | Theme;

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface EventModalState {
  open: boolean;
  mode: EventModalMode;
  eventId: number | null;
  /** Дата, выбранная в календаре к моменту открытия формы создания. */
  presetDate: string | null;
}

interface UiState {
  toasts: Toast[];
  eventModal: EventModalState;
  themePreference: ThemePreference;
  theme: Theme;
}

const closedModal: EventModalState = {
  open: false,
  mode: 'create',
  eventId: null,
  presetDate: null,
};

const THEME_KEY = 'povod.theme';

function readThemePreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    /* приватный режим */
  }
  return 'system';
}

function systemTheme(): Theme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

/** Системная тема по умолчанию; ручной выбор пользователя её переопределяет. */
export function resolveTheme(preference: ThemePreference): Theme {
  return preference === 'system' ? systemTheme() : preference;
}

const initialPreference = readThemePreference();

const initialState: UiState = {
  toasts: [],
  eventModal: closedModal,
  themePreference: initialPreference,
  theme: resolveTheme(initialPreference),
};

let toastSeq = 0;

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    pushToast: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload);
        if (state.toasts.length > 4) state.toasts.shift();
      },
      prepare(kind: ToastKind, message: string) {
        toastSeq += 1;
        return { payload: { id: toastSeq, kind, message } };
      },
    },
    dismissToast(state, action: PayloadAction<number>) {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
    openCreateEvent(state, action: PayloadAction<string | undefined>) {
      state.eventModal = {
        open: true,
        mode: 'create',
        eventId: null,
        presetDate: action.payload ?? null,
      };
    },
    openEventView(state, action: PayloadAction<number>) {
      state.eventModal = {
        open: true,
        mode: 'view',
        eventId: action.payload,
        presetDate: null,
      };
    },
    openEventEdit(state, action: PayloadAction<number>) {
      state.eventModal = {
        open: true,
        mode: 'edit',
        eventId: action.payload,
        presetDate: null,
      };
    },
    closeEventModal(state) {
      state.eventModal = closedModal;
    },
    /** Явный выбор темы (или возврат к системной). */
    setThemePreference(state, action: PayloadAction<ThemePreference>) {
      state.themePreference = action.payload;
      state.theme = resolveTheme(action.payload);
    },
    /** Быстрое переключение светлая/тёмная (фиксирует ручной выбор). */
    toggleTheme(state) {
      const next: Theme = state.theme === 'dark' ? 'light' : 'dark';
      state.themePreference = next;
      state.theme = next;
    },
    /** Реакция на смену системной темы — работает, только пока выбран режим «как в системе». */
    applySystemTheme(state, action: PayloadAction<Theme>) {
      if (state.themePreference === 'system') state.theme = action.payload;
    },
  },
  extraReducers: (builder) => {
    // При выходе закрываем модалки/тосты, но выбранную тему сохраняем.
    builder.addCase(clearAuth, (state) => ({
      ...initialState,
      themePreference: state.themePreference,
      theme: state.theme,
    }));
  },
});

export const {
  pushToast,
  dismissToast,
  openCreateEvent,
  openEventView,
  openEventEdit,
  closeEventModal,
  setThemePreference,
  toggleTheme,
  applySystemTheme,
} = uiSlice.actions;
export default uiSlice.reducer;
