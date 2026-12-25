import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ToastHost from './components/Toasts';
import { LogoMark } from './components/Logo';
import Spinner from './components/Spinner';
import AppShell from './components/layout/AppShell';
import ErrorBoundary from './components/ErrorBoundary';
import { useAppDispatch, useAppSelector } from './store/hooks';
import { applySystemTheme } from './store/uiSlice';
import { bootstrapAuth } from './store/authSlice';
import AuthPage from './pages/AuthPage';
import HomePage from './pages/HomePage';
import CalendarPage from './pages/CalendarPage';
import FriendsPage from './pages/FriendsPage';
import ChatsPage from './pages/ChatsPage';
import ProfilePage from './pages/ProfilePage';

function BootSplash() {
  return (
    <div className="boot">
      <div className="boot__word">
        <LogoMark size={44} />
        <span>
          повод<i>.</i>
        </span>
      </div>
      <div className="boot__hint">
        <Spinner className="spinner--sm" />
        Загружаем ваш календарь…
      </div>
    </div>
  );
}

export default function App() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.token);
  const user = useAppSelector((state) => state.auth.user);
  const bootstrapped = useAppSelector((state) => state.auth.bootstrapped);
  const theme = useAppSelector((state) => state.ui.theme);
  const themePreference = useAppSelector((state) => state.ui.themePreference);

  useEffect(() => {
    dispatch(bootstrapAuth());
  }, [dispatch]);

  // Тема: применяем к <html>, обновляем theme-color и запоминаем ручной выбор
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#14120f' : '#1c1a16');
    try {
      if (themePreference === 'system') window.localStorage.removeItem('povod.theme');
      else window.localStorage.setItem('povod.theme', themePreference);
    } catch {
      /* приватный режим */
    }
  }, [theme, themePreference]);

  // Живое следование системной теме, пока пользователь не выбрал светлую/тёмную вручную
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      dispatch(applySystemTheme(event.matches ? 'dark' : 'light'));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [dispatch]);

  if (!bootstrapped) return <BootSplash />;

  const authed = Boolean(token && user);

  return (
    <>
      <ErrorBoundary>
        <Routes>
          <Route path="/auth" element={authed ? <Navigate to="/" replace /> : <AuthPage />} />
          <Route element={authed ? <AppShell /> : <Navigate to="/auth" replace />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/friends" element={<FriendsPage />} />
            <Route path="/chats" element={<ChatsPage />} />
            <Route path="/chats/:chatId" element={<ChatsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
          <Route path="*" element={<Navigate to={authed ? '/' : '/auth'} replace />} />
        </Routes>
      </ErrorBoundary>
      <ToastHost />
    </>
  );
}
