import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, Home, LogOut, MessageCircle, Moon, Sun, UserRound, Users, type LucideIcon } from 'lucide-react';
import Avatar from '../Avatar';
import { Logo } from '../Logo';
import EventModal from '../events/EventModal';
import { useRealtime } from '../../hooks/useRealtime';
import { clearAuth } from '../../store/authSlice';
import { fetchChats, fetchMessages, markRead } from '../../store/chatsSlice';
import { fetchEvents } from '../../store/eventsSlice';
import { fetchFriends } from '../../store/friendsSlice';
import { store } from '../../store';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { toggleTheme } from '../../store/uiSlice';
import { selectPendingRequestsCount, selectUnreadTotal } from '../../store/selectors';
import { cx } from '../../lib/format';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Главная', icon: Home, end: true },
  { to: '/calendar', label: 'Календарь', icon: CalendarDays },
  { to: '/friends', label: 'Друзья', icon: Users },
  { to: '/chats', label: 'Чаты', icon: MessageCircle },
  { to: '/profile', label: 'Профиль', icon: UserRound },
];

export default function AppShell() {
  useRealtime();

  const dispatch = useAppDispatch();
  const location = useLocation();
  const mainRef = useRef<HTMLDivElement>(null);
  const user = useAppSelector((state) => state.auth.user);
  const unread = useAppSelector(selectUnreadTotal);
  const pendingRequests = useAppSelector(selectPendingRequestsCount);
  const theme = useAppSelector((state) => state.ui.theme);
  const themeToggleLabel = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';

  // Первичная загрузка + мягкая синхронизация при возврате на вкладку и раз в 30 секунд.
  // Если WebSocket недоступен, активная переписка тоже обновляется этим поллингом.
  useEffect(() => {
    const sync = () => {
      dispatch(fetchEvents());
      dispatch(fetchFriends());
      dispatch(fetchChats());
      const activeChatId = store.getState().chats.activeChatId;
      if (activeChatId) {
        dispatch(fetchMessages(activeChatId));
        if (document.visibilityState === 'visible') dispatch(markRead(activeChatId));
      }
    };

    sync();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync();
    }, 30_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [dispatch]);

  useEffect(() => {
    const baseTitle = 'Повод — общий календарь встреч';
    document.title = unread > 0 ? `(${unread}) Повод` : baseTitle;
    return () => {
      document.title = baseTitle;
    };
  }, [unread]);

  // При переходе между страницами прокручиваем внутренний контейнер к началу
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  if (!user) return null;

  const badgeFor = (to: string): number | null => {
    if (to === '/chats' && unread > 0) return unread;
    if (to === '/friends' && pendingRequests > 0) return pendingRequests;
    return null;
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar__top">
          <div className="sidebar__brand-row">
            <Logo variant="light" />
            <button
              type="button"
              className="sidebar__theme"
              onClick={() => dispatch(toggleTheme())}
              aria-label={themeToggleLabel}
              title={themeToggleLabel}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
          <p className="sidebar__tagline">общий календарь встреч</p>
        </div>

        <nav className="sidebar__nav" aria-label="Основная навигация">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
            const badge = badgeFor(to);
            return (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('side-link', isActive && 'is-active')}>
                <Icon size={20} />
                <span>{label}</span>
                {badge !== null && <span className="side-link__badge">{badge > 99 ? '99+' : badge}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__foot">
          <Link to="/profile" className="side-user">
            <Avatar name={user.name} img={user.img} size={40} online={user.status === 'Online'} />
            <span className="side-user__text">
              <strong>{user.name}</strong>
              <small>@{user.login}</small>
            </span>
          </Link>
          <button
            type="button"
            className="side-logout"
            onClick={() => dispatch(clearAuth())}
            aria-label="Выйти из аккаунта"
            title="Выйти из аккаунта"
          >
            <LogOut size={19} />
          </button>
        </div>
      </aside>

      <div className="app__main" ref={mainRef}>
        <header className="mobile-top">
          <Logo variant="dark" />
          <div className="mobile-top__actions">
            <button
              type="button"
              className="icon-btn mobile-top__theme"
              onClick={() => dispatch(toggleTheme())}
              aria-label={themeToggleLabel}
              title={themeToggleLabel}
            >
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <Link to="/profile" className="mobile-top__avatar" aria-label="Профиль">
              <Avatar name={user.name} img={user.img} size={36} online={user.status === 'Online'} />
            </Link>
          </div>
        </header>
        <main className="app__content">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Мобильная навигация">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => {
          const badge = badgeFor(to);
          return (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('mobile-link', isActive && 'is-active')}>
              <span className="mobile-link__icon">
                <Icon size={22} />
                {badge !== null && <span className="mobile-link__badge">{badge > 9 ? '9+' : badge}</span>}
              </span>
              <span className="mobile-link__label">{label}</span>
            </NavLink>
          );
        })}
      </nav>

      <EventModal />
    </div>
  );
}
