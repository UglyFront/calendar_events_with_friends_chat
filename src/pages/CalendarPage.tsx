import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Plus } from 'lucide-react';
import Avatar from '../components/Avatar';
import DataErrorBanner from '../components/DataErrorBanner';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { MyRsvpChip } from '../components/StatusChip';
import { fetchEvents } from '../store/eventsSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  changeMonth,
  decrementYear,
  downRangeYear,
  incrementYear,
  selectDate,
  setMonth,
  setYear,
  upRangeYear,
} from '../store/calendarSlice';
import { openCreateEvent, openEventView } from '../store/uiSlice';
import { months } from '../model/calendar';
import { cellDateToISO, monthKeyFromISO } from '../lib/calendarAdapter';
import { eventVars } from '../lib/colors';
import {
  MONTHS_NOM,
  WEEKDAYS_SHORT,
  formatDateLong,
  formatMonthYear,
  parseISODate,
  todayISO,
  weekdayIndex,
} from '../lib/date';
import { countGoing, groupEventsByDate } from '../lib/events';
import { EVENT_FORMS, cx, plural } from '../lib/format';

export default function CalendarPage() {
  const dispatch = useAppDispatch();
  const { year, month, calendar, selectedDate } = useAppSelector((state) => state.calendar);
  const events = useAppSelector((state) => state.events.items);
  const eventsError = useAppSelector((state) => state.events.error);
  const user = useAppSelector((state) => state.auth.user);

  // События по-прежнему живут в ISO-датах нового API; ячейки календаря — в формате '26/Dec/2026'.
  const grouped = useMemo(() => groupEventsByDate(events), [events]);
  // 42 ячейки оригинального createCalendar раскладываем на 6 недель для корректной семантики role="grid"
  const weeks = useMemo(() => {
    const rows: typeof calendar[] = [];
    for (let i = 0; i < calendar.length; i += 7) rows.push(calendar.slice(i, i + 7));
    return rows;
  }, [calendar]);
  const monthIndex = months.indexOf(month);
  const dayEvents = grouped.get(selectedDate) ?? [];
  const today = todayISO();

  const monthEventsCount = useMemo(
    () =>
      events.filter((event) => {
        const [eventYear, eventMonth] = event.date.split('-').map(Number);
        return eventYear === year && eventMonth - 1 === monthIndex && event.myStatus !== 'declined';
      }).length,
    [events, year, monthIndex],
  );

  if (!user) return null;

  /** Выбрать день; если он из соседнего месяца — перелистнуть календарь (те же экшены стора). */
  const handleSelectDay = (iso: string) => {
    dispatch(selectDate(iso));
    const cellMonth = monthKeyFromISO(iso);
    const cellYear = Number(iso.slice(0, 4));
    if (cellMonth !== month) dispatch(setMonth(cellMonth));
    if (cellYear !== year) dispatch(setYear(cellYear));
  };

  const goToToday = () => {
    const now = new Date();
    dispatch(setMonth(months[now.getMonth()]));
    dispatch(setYear(now.getFullYear()));
    dispatch(selectDate(todayISO()));
  };

  return (
    <>
      <PageHeader
        title="Календарь"
        subtitle="Планируйте встречи и приглашайте друзей"
        actions={
          <>
            <button type="button" className="btn btn--secondary" onClick={goToToday}>
              Сегодня
            </button>
            <button type="button" className="btn btn--primary" onClick={() => dispatch(openCreateEvent(selectedDate))}>
              <Plus size={18} />
              Новое событие
            </button>
          </>
        }
      />

      {eventsError && <DataErrorBanner message={eventsError} onRetry={() => dispatch(fetchEvents())} />}

      <div className="cal-layout">
        <section className="cal-card panel" aria-label="Календарь на месяц">
          <div className="cal-toolbar">
            <div className="cal-toolbar__nav">
              <button
                type="button"
                className="icon-btn icon-btn--bordered"
                onClick={() => dispatch(changeMonth({ plus: false }))}
                aria-label="Предыдущий месяц"
              >
                <ChevronLeft size={20} />
              </button>
              <CalendarPicker />
              <button
                type="button"
                className="icon-btn icon-btn--bordered"
                onClick={() => dispatch(changeMonth({ plus: true }))}
                aria-label="Следующий месяц"
              >
                <ChevronRight size={20} />
              </button>
            </div>
            <span className="cal-toolbar__meta" aria-live="polite">
              {monthEventsCount > 0
                ? `${monthEventsCount} ${plural(monthEventsCount, EVENT_FORMS)}`
                : 'Свободный месяц'}
            </span>
          </div>

          <div className="cal-weekdays" aria-hidden="true">
            {WEEKDAYS_SHORT.map((day, index) => (
              <span key={day} className={cx('cal-weekday', index >= 5 && 'is-weekend')}>
                {day}
              </span>
            ))}
          </div>

          {/* Сетка строится функцией createCalendar из оригинального модуля */}
          <div className="cal-grid" role="grid" aria-label={`${MONTHS_NOM[monthIndex]} ${year}`}>
            {weeks.map((week, weekIndex) => (
              <div className="cal-row" role="row" key={`week-${weekIndex}`}>
                {week.map((cell) => {
                  const iso = cellDateToISO(cell.date);
              const inMonth = !cell.notThisMount;
              const isToday = iso === today;
              const isSelected = iso === selectedDate;
              const isWeekend = weekdayIndex(parseISODate(iso)) >= 5;
              const dayEventsList = grouped.get(iso) ?? [];
              // Прошедшие даты заблокированы: выбрать их и запланировать событие нельзя.
              const isPast = iso < today;

              return (
                <div
                  key={cell.date}
                  role="gridcell"
                  tabIndex={isPast ? -1 : 0}
                  className={cx(
                    'cal-cell',
                    !inMonth && 'is-out',
                    isToday && 'is-today',
                    isSelected && 'is-selected',
                    isWeekend && 'is-weekend',
                    isPast && 'is-past',
                  )}
                  onClick={() => {
                    if (isPast) return;
                    handleSelectDay(iso);
                  }}
                  onKeyDown={(event) => {
                    if (isPast || event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleSelectDay(iso);
                    }
                  }}
                  aria-label={isPast ? `${formatDateLong(iso)} — прошедшая дата` : formatDateLong(iso)}
                  aria-disabled={isPast || undefined}
                  aria-selected={isSelected}
                  title={isPast ? 'Прошедшие даты недоступны — выберите сегодняшний или будущий день' : undefined}
                >
                  <span className="cal-cell__num">{parseISODate(iso).getDate()}</span>
                  <span className="cal-cell__events">
                    {dayEventsList.slice(0, 2).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={cx('cal-chip', isPast && 'cal-chip--past')}
                        style={eventVars(item.color)}
                        title={
                          isPast
                            ? `Прошедшее событие · ${item.startTime} · ${item.name}`
                            : `${item.startTime} · ${item.name}`
                        }
                        aria-label={`${item.name}, ${item.startTime}${isPast ? ', прошедшее событие' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (!isPast) handleSelectDay(item.date);
                          dispatch(openEventView(item.id));
                        }}
                      >
                        <span className="cal-chip__name">{item.name}</span>
                      </button>
                    ))}
                    {dayEventsList.length > 2 && (
                      <span className="cal-more">
                        +{dayEventsList.length - 2}
                        <span className="cal-more__word"> ещё</span>
                      </span>
                    )}
                  </span>
                </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <aside className="day-panel panel" aria-label="События выбранного дня">
          <div className="day-panel__head">
            <div>
              <p className="day-panel__eyebrow">
                {dayEvents.length > 0
                  ? `${dayEvents.length} ${plural(dayEvents.length, EVENT_FORMS)}`
                  : 'Свободный день'}
              </p>
              <h2 className="day-panel__title">{formatDateLong(selectedDate)}</h2>
            </div>
            {selectedDate !== today && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => handleSelectDay(today)}>
                К сегодня
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--block day-panel__add"
            onClick={() => dispatch(openCreateEvent(selectedDate))}
          >
            <Plus size={17} />
            Добавить событие
          </button>

          {dayEvents.length === 0 ? (
            <EmptyState
              icon={CalendarPlus}
              tone="accent"
              title="Ничего не запланировано"
              description="Самое время придумать повод встретиться с друзьями."
            />
          ) : (
            <ul className="day-events">
              {dayEvents.map((item) => {
                const going = countGoing(item);
                const goingParticipants = item.participants.filter((participant) => participant.status === 'going');
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="day-event"
                      style={eventVars(item.color)}
                      onClick={() => dispatch(openEventView(item.id))}
                    >
                      <span className="day-event__bar" />
                      <span className="day-event__body">
                        <span className="day-event__time">
                          <Clock size={13} />
                          {item.startTime}–{item.endTime}
                        </span>
                        <span className="day-event__name">{item.name}</span>
                        {item.description && <span className="day-event__desc">{item.description}</span>}
                        <span className="day-event__foot">
                          <span className="day-event__people">
                            {goingParticipants.slice(0, 3).map((participant) => (
                              <Avatar
                                key={participant.user.id}
                                name={participant.user.name}
                                img={participant.user.img}
                                size={24}
                                className="day-event__avatar"
                              />
                            ))}
                            <span className="day-event__count">
                              {going} {plural(going, ['идёт', 'идут', 'идут'])}
                            </span>
                          </span>
                          <MyRsvpChip status={item.myStatus} isOwner={item.ownerId === user.id} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

/* ============================================================
   Переработанный выбор месяца и года.
   Использует ровно те же экшены оригинального стора:
   setMonth, setYear, incrementYear, decrementYear, upRangeYear, downRangeYear.
   ============================================================ */
function CalendarPicker() {
  const dispatch = useAppDispatch();
  const { year, month, yearRange } = useAppSelector((state) => state.calendar);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const monthIndex = months.indexOf(month);

  return (
    <div className="cal-picker" ref={rootRef}>
      <button
        type="button"
        className="cal-picker__trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <span>{formatMonthYear(year, monthIndex)}</span>
        <ChevronDown size={17} className={cx('cal-picker__chevron', open && 'is-open')} />
      </button>

      {open && (
        <div className="cal-picker__pop" role="dialog" aria-label="Выбор месяца и года">
          <div className="cal-picker__range-row">
            <button type="button" className="cal-picker__range" onClick={() => dispatch(upRangeYear())}>
              <ChevronUp size={14} />
              −10 лет
            </button>
            <button type="button" className="cal-picker__range" onClick={() => dispatch(downRangeYear())}>
              +10 лет
              <ChevronDown size={14} />
            </button>
          </div>

          <div className="cal-picker__year-switch">
            <button
              type="button"
              className="icon-btn icon-btn--bordered"
              onClick={() => dispatch(decrementYear())}
              aria-label="Предыдущий год"
            >
              <ChevronLeft size={18} />
            </button>
            <strong>{year}</strong>
            <button
              type="button"
              className="icon-btn icon-btn--bordered"
              onClick={() => dispatch(incrementYear())}
              aria-label="Следующий год"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="cal-picker__year-grid">
            {yearRange.map((item) => (
              <button
                type="button"
                key={item}
                className={cx('cal-picker__year', item === year && 'is-active')}
                onClick={() => dispatch(setYear(item))}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="cal-picker__divider" />

          <div className="cal-picker__months">
            {months.map((item, index) => (
              <button
                type="button"
                key={item}
                className={cx('cal-picker__month', item === month && 'is-active')}
                onClick={() => {
                  dispatch(setMonth(item));
                  setOpen(false);
                }}
              >
                {MONTHS_NOM[index]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
