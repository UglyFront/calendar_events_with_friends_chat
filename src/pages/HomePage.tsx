import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import DataErrorBanner from '../components/DataErrorBanner';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { MyRsvpChip } from '../components/StatusChip';
import { getErrorMessage } from '../api/http';
import type { EventItem } from '../api/types';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { changeMonth, selectDate, setMonth, setYear } from '../store/calendarSlice';
import { fetchEvents, setRsvp } from '../store/eventsSlice';
import { openCreateEvent, openEventView, pushToast } from '../store/uiSlice';
import { months } from '../model/calendar';
import { cellDateToISO, monthKeyFromISO } from '../lib/calendarAdapter';
import { contrastText, eventVars } from '../lib/colors';
import {
  MONTHS_SHORT,
  WEEKDAYS_SHORT,
  formatCountdown,
  formatDateLong,
  formatMonthYear,
  formatRelativeDay,
  parseISODate,
  todayISO,
  weekdayIndex,
} from '../lib/date';
import { countGoing, getInvitations, getNextEvent, getOwner, getUpcoming, groupEventsByDate } from '../lib/events';
import { FRIEND_FORMS, MEMBER_FORMS, cx, getFirstName, plural } from '../lib/format';

export default function HomePage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const events = useAppSelector((state) => state.events.items);
  const eventsError = useAppSelector((state) => state.events.error);
  const friendships = useAppSelector((state) => state.friends.items);
  const unreadTotal = useAppSelector((state) => state.chats.summaries.reduce((sum, chat) => sum + chat.unread, 0));

  const navigate = useNavigate();
  const today = todayISO();
  const now = new Date();

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((item) => item.direction === 'friends')
        .sort((a, b) => {
          if (a.friend.status !== b.friend.status) return a.friend.status === 'Online' ? -1 : 1;
          return a.friend.name.localeCompare(b.friend.name, 'ru');
        }),
    [friendships],
  );

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const monthEventsCount = useMemo(
    () =>
      events.filter((event) => {
        const [eventYear, eventMonth] = event.date.split('-').map(Number);
        return eventYear === currentYear && eventMonth - 1 === currentMonth && event.myStatus !== 'declined';
      }).length,
    [events, currentYear, currentMonth],
  );

  if (!user) return null;

  const onlineFriendsCount = acceptedFriends.filter((item) => item.friend.status === 'Online').length;

  const heroEvent = getNextEvent(events, now);
  const invitations = getInvitations(events, now);
  const upcoming = getUpcoming(events, now);
  const otherInvitations = invitations.filter((event) => event.id !== heroEvent?.id);
  // Приглашения уже показаны отдельным блоком, в «Скоро» — только подтверждённые и свои события
  const soonEvents = upcoming
    .filter((event) => event.id !== heroEvent?.id && event.myStatus !== 'invited')
    .slice(0, 5);

  return (
    <>
      <PageHeader
        eyebrow={formatDateLong(today)}
        title={`Привет, ${getFirstName(user.name)}!`}
        subtitle={
          heroEvent
            ? 'Собрали всё важное: ближайшие встречи, приглашения и друзей в одном месте.'
            : 'Ваш календарь пока пуст — самое время придумать повод встретиться.'
        }
        actions={
          <button type="button" className="btn btn--primary" onClick={() => dispatch(openCreateEvent(today))}>
            <Plus size={18} />
            Новое событие
          </button>
        }
      />

      {eventsError && <DataErrorBanner message={eventsError} onRetry={() => dispatch(fetchEvents())} />}

      <div className="home-stats">
        <Link to="/calendar" className="stat-card">
          <span className="stat-card__icon stat-card__icon--orange">
            <CalendarDays size={22} />
          </span>
          <span className="stat-card__body">
            <span className="stat-card__value">{monthEventsCount}</span>
            <span className="stat-card__label">событий в этом месяце</span>
          </span>
        </Link>
        <Link to="/friends" className="stat-card">
          <span className="stat-card__icon stat-card__icon--indigo">
            <Users size={22} />
          </span>
          <span className="stat-card__body">
            <span className="stat-card__value">{acceptedFriends.length}</span>
            <span className="stat-card__label">
              {plural(acceptedFriends.length, FRIEND_FORMS)} · {onlineFriendsCount} в сети
            </span>
          </span>
        </Link>
        <Link to="/chats" className="stat-card">
          <span className="stat-card__icon stat-card__icon--green">
            <MessageCircle size={22} />
          </span>
          <span className="stat-card__body">
            <span className="stat-card__value">{unreadTotal}</span>
            <span className="stat-card__label">непрочитанных сообщений</span>
          </span>
        </Link>
      </div>

      <div className="home-grid">
        <div className="home-main">
          {heroEvent ? (
            <NextEventHero key={heroEvent.id} event={heroEvent} userId={user.id} />
          ) : (
            <section className="hero-empty">
              <span className="hero-empty__eyebrow">
                <Sparkles size={14} />
                Ближайший повод
              </span>
              <h2 className="hero-empty__title">Впереди — тишина в календаре</h2>
              <p className="hero-empty__text">
                Придумайте повод, позовите друзей — а «Повод» поможет собрать всех в одном месте и не
                потерять детали по дороге.
              </p>
              <div className="hero-empty__actions">
                <button type="button" className="btn btn--primary" onClick={() => dispatch(openCreateEvent(today))}>
                  <CalendarPlus size={18} />
                  Создать событие
                </button>
                <Link to="/friends" className="btn btn--secondary">
                  <Users size={17} />
                  Пригласить друзей
                </Link>
              </div>
            </section>
          )}

          {otherInvitations.length > 0 && (
            <section aria-label="Приглашения">
              <div className="home-section__head">
                <h2 className="home-section__title">
                  Вас приглашают
                  <span className="count-pill count-pill--accent">{otherInvitations.length}</span>
                </h2>
              </div>
              <div className="invite-list">
                {otherInvitations.map((event) => (
                  <InvitationCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}

          {soonEvents.length > 0 && (
            <section aria-label="Скоро">
              <div className="home-section__head">
                <h2 className="home-section__title">Скоро</h2>
                <Link to="/calendar" className="home-section__link">
                  Весь календарь
                  <ArrowRight size={15} />
                </Link>
              </div>
              <div className="agenda">
                {soonEvents.map((event) => (
                  <AgendaRow key={event.id} event={event} userId={user.id} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="home-aside">
          <section className="panel mini-cal" aria-label="Мини-календарь">
            <MiniCalendar events={events} />
          </section>

          <section className="panel home-friends" aria-label="Друзья">
            <div className="panel__head">
              <h2 className="panel__title">Друзья</h2>
              <span className="count-pill">{acceptedFriends.length}</span>
              <Link to="/friends" className="panel__more">
                Все
                <ArrowRight size={14} />
              </Link>
            </div>

            {acceptedFriends.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Пока никого"
                description="Найдите друзей по имени или логину — и планируйте встречи вместе."
                action={
                  <Link to="/friends" className="btn btn--secondary btn--sm">
                    <Plus size={16} />
                    Найти друзей
                  </Link>
                }
              />
            ) : (
              <>
                <ul className="home-friend-list">
                  {acceptedFriends.slice(0, 5).map(({ id, friend }) => (
                    <li key={id}>
                      <button
                        type="button"
                        className="home-friend"
                        onClick={() => navigate(`/chats/friend-${id}`)}
                      >
                        <Avatar
                          name={friend.name}
                          img={friend.img}
                          size={40}
                          online={friend.status === 'Online'}
                        />
                        <span className="home-friend__text">
                          <strong>{friend.name}</strong>
                          <small>
                            {friend.status === 'Online'
                              ? friend.statusText || 'в сети'
                              : friend.statusText || 'не в сети'}
                          </small>
                        </span>
                        <MessageCircle size={17} className="home-friend__icon" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="home-friends__foot">
                  <span className="online-dot" />
                  {onlineFriendsCount} {plural(onlineFriendsCount, FRIEND_FORMS)} в сети
                </p>
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

/* ============================================================
   Ближайшее событие — главный герой главной страницы
   ============================================================ */
function NextEventHero({ event, userId }: { event: EventItem; userId: number }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [rsvpBusy, setRsvpBusy] = useState<'going' | 'declined' | null>(null);

  const date = parseISODate(event.date);
  const countdown = formatCountdown(event.date);
  const owner = getOwner(event);
  const isOwner = event.ownerId === userId;
  const going = countGoing(event);
  const goingUsers = event.participants.filter((participant) => participant.status === 'going').map((p) => p.user);

  const handleRsvp = async (status: 'going' | 'declined') => {
    if (rsvpBusy) return;
    setRsvpBusy(status);
    try {
      await dispatch(setRsvp({ id: event.id, status })).unwrap();
      dispatch(
        pushToast('success', status === 'going' ? 'Отлично, ждём вас!' : 'Отметили, что вы не сможете прийти'),
      );
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setRsvpBusy(null);
    }
  };

  return (
    <article className="hero-event" style={eventVars(event.color, 0.12)}>
      <div className="hero-event__date" style={{ background: event.color, color: contrastText(event.color) }}>
        <span className="hero-event__day">{date.getDate()}</span>
        <span className="hero-event__month">{MONTHS_SHORT[date.getMonth()]}</span>
        <span className="hero-event__weekday">{WEEKDAYS_SHORT[weekdayIndex(date)]}</span>
      </div>

      <div className="hero-event__body">
        <div className="hero-event__top">
          <span className="hero-event__eyebrow">
            <Sparkles size={14} />
            Ближайший повод
          </span>
          {countdown && <span className="hero-event__countdown">{countdown}</span>}
        </div>

        <h2 className="hero-event__title">{event.name}</h2>

        <div className="hero-event__meta">
          <span>
            <CalendarDays size={16} />
            {formatDateLong(event.date)}
          </span>
          <span>
            <Clock size={16} />
            {event.startTime}–{event.endTime}
          </span>
        </div>

        {event.description && <p className="hero-event__desc">{event.description}</p>}

        <div className="hero-event__people">
          <span className="hero-event__avatars">
            {goingUsers.slice(0, 5).map((participant) => (
              <Avatar key={participant.id} name={participant.name} img={participant.img} size={32} />
            ))}
          </span>
          <span>
            {going} {plural(going, ['идёт', 'идут', 'идут'])}
            {event.participants.length > going
              ? ` · всего ${event.participants.length} ${plural(event.participants.length, MEMBER_FORMS)}`
              : ''}
          </span>
        </div>

        {event.myStatus === 'invited' && !isOwner && (
          <div className="hero-event__rsvp">
            <span className="hero-event__rsvp-label">
              Вас пригласили{owner ? ` · ${owner.name}` : ''}
            </span>
            <div className="hero-event__rsvp-actions">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={rsvpBusy !== null}
                onClick={() => handleRsvp('going')}
              >
                {rsvpBusy === 'going' ? <Spinner className="spinner--sm" /> : <Check size={16} />}
                Я пойду
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={rsvpBusy !== null}
                onClick={() => handleRsvp('declined')}
              >
                {rsvpBusy === 'declined' ? <Spinner className="spinner--sm" /> : <X size={16} />}
                Не смогу
              </button>
            </div>
          </div>
        )}

        <div className="hero-event__actions">
          <button type="button" className="btn btn--dark btn--sm" onClick={() => dispatch(openEventView(event.id))}>
            Подробнее
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => navigate(`/chats/event-${event.id}`)}
          >
            <MessageCircle size={16} />
            Чат события
          </button>
        </div>
      </div>
    </article>
  );
}

/* ============================================================
   Карточка приглашения с быстрым ответом
   ============================================================ */
function InvitationCard({ event }: { event: EventItem }) {
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState<'going' | 'declined' | null>(null);
  const owner = getOwner(event);

  const handle = async (status: 'going' | 'declined') => {
    if (busy) return;
    setBusy(status);
    try {
      await dispatch(setRsvp({ id: event.id, status })).unwrap();
      dispatch(
        pushToast('success', status === 'going' ? 'Отлично, ждём вас!' : 'Отметили, что вы не сможете прийти'),
      );
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="invite-card" style={eventVars(event.color)}>
      <span className="invite-card__stripe" />
      <div className="invite-card__main">
        <p className="invite-card__when">
          {formatRelativeDay(event.date)} · {event.startTime}–{event.endTime}
        </p>
        <h3 className="invite-card__title">{event.name}</h3>
        <p className="invite-card__from">
          {owner ? `${owner.name} приглашает` : 'Вас приглашают'}
          {event.description ? ` · ${event.description}` : ''}
        </p>
      </div>
      <div className="invite-card__actions">
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={busy !== null}
          onClick={() => handle('going')}
        >
          {busy === 'going' ? <Spinner className="spinner--sm" /> : <Check size={16} />}
          Пойду
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={busy !== null}
          onClick={() => handle('declined')}
        >
          {busy === 'declined' ? <Spinner className="spinner--sm" /> : <X size={16} />}
          Не смогу
        </button>
      </div>
    </article>
  );
}

/* ============================================================
   Строка ближайших событий
   ============================================================ */
function AgendaRow({ event, userId }: { event: EventItem; userId: number }) {
  const dispatch = useAppDispatch();
  const date = parseISODate(event.date);
  const going = countGoing(event);

  return (
    <button
      type="button"
      className="agenda-row"
      style={eventVars(event.color)}
      onClick={() => dispatch(openEventView(event.id))}
    >
      <span className="agenda-row__date">
        <strong>{date.getDate()}</strong>
        <span>{MONTHS_SHORT[date.getMonth()]}</span>
      </span>
      <span className="agenda-row__info">
        <span className="agenda-row__title">{event.name}</span>
        <span className="agenda-row__meta">
          <Clock size={13} />
          {event.startTime}–{event.endTime}
          <span className="agenda-row__dot" />
          <Users size={13} />
          {going} {plural(going, ['идёт', 'идут', 'идут'])}
        </span>
      </span>
      <span className="agenda-row__side">
        <MyRsvpChip status={event.myStatus} isOwner={event.ownerId === userId} />
        <ChevronRight size={18} className="agenda-row__arrow" />
      </span>
    </button>
  );
}

/* ============================================================
   Мини-календарь в сайдбаре
   ============================================================ */
function MiniCalendar({ events }: { events: EventItem[] }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  // Используем тот же календарный стор с оригинальной логикой createCalendar/changeMonth.
  const { year, month, calendar } = useAppSelector((state) => state.calendar);
  const grouped = useMemo(() => groupEventsByDate(events), [events]);
  const today = todayISO();
  const monthIndex = months.indexOf(month);

  const openDay = (iso: string) => {
    dispatch(selectDate(iso));
    const cellMonth = monthKeyFromISO(iso);
    const cellYear = Number(iso.slice(0, 4));
    if (cellMonth !== month) dispatch(setMonth(cellMonth));
    if (cellYear !== year) dispatch(setYear(cellYear));
    navigate('/calendar');
  };

  return (
    <>
      <div className="mini-cal__head">
        <h2 className="panel__title">{formatMonthYear(year, monthIndex)}</h2>
        <div className="mini-cal__nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => dispatch(changeMonth({ plus: false }))}
            aria-label="Предыдущий месяц"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => dispatch(changeMonth({ plus: true }))}
            aria-label="Следующий месяц"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="mini-cal__weekdays" aria-hidden="true">
        {WEEKDAYS_SHORT.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="mini-cal__grid">
        {calendar.map((cell) => {
          const iso = cellDateToISO(cell.date);
          const dayEvents = grouped.get(iso) ?? [];
          const isPast = iso < today;
          return (
            <button
              type="button"
              key={cell.date}
              disabled={isPast}
              className={cx(
                'mini-cal__cell',
                cell.notThisMount && 'is-out',
                iso === today && 'is-today',
                isPast && 'is-past',
                dayEvents.length > 0 && 'has-events',
              )}
              onClick={() => openDay(iso)}
              title={isPast ? 'Прошедшая дата' : undefined}
              aria-label={`${formatDateLong(iso)}${isPast ? ' — прошедшая дата' : ''}${dayEvents.length ? `, событий: ${dayEvents.length}` : ''}`}
            >
              <span>{parseISODate(iso).getDate()}</span>
              <span className="mini-cal__dots">
                {dayEvents.slice(0, 3).map((item) => (
                  <i key={item.id} style={{ background: item.color }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <Link to="/calendar" className="mini-cal__link">
        Открыть календарь
        <ArrowRight size={15} />
      </Link>
    </>
  );
}
