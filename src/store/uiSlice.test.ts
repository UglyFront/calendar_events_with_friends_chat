import { describe, expect, it } from 'vitest';
import uiReducer, { applySystemTheme, setThemePreference, toggleTheme, pushToast, openCreateEvent } from './uiSlice';
import { clearAuth } from './authSlice';

describe('uiSlice: тема и модалки', () => {
  it('по умолчанию тема системная (в node без window — светлая)', () => {
    const state = uiReducer(undefined, { type: '@@INIT' });
    expect(state.themePreference).toBe('system');
    expect(state.theme).toBe('light');
  });

  it('toggleTheme переключает тему и фиксирует ручной выбор', () => {
    let state = uiReducer(undefined, toggleTheme());
    expect(state.theme).toBe('dark');
    expect(state.themePreference).toBe('dark');

    state = uiReducer(state, toggleTheme());
    expect(state.theme).toBe('light');
    expect(state.themePreference).toBe('light');
  });

  it('системное событие применяется только в режиме «как в системе»', () => {
    let state = uiReducer(undefined, applySystemTheme('dark'));
    expect(state.theme).toBe('dark');

    state = uiReducer(state, setThemePreference('light'));
    state = uiReducer(state, applySystemTheme('dark'));
    expect(state.theme).toBe('light');
  });

  it('clearAuth закрывает модалку и чистит тосты, но сохраняет выбранную тему', () => {
    let state = uiReducer(undefined, toggleTheme());
    state = uiReducer(state, openCreateEvent('2026-12-26'));
    state = uiReducer(state, pushToast('success', 'Привет'));
    expect(state.eventModal.open).toBe(true);
    expect(state.toasts).toHaveLength(1);

    state = uiReducer(state, clearAuth());
    expect(state.eventModal.open).toBe(false);
    expect(state.toasts).toHaveLength(0);
    expect(state.theme).toBe('dark');
    expect(state.themePreference).toBe('dark');
  });
});
