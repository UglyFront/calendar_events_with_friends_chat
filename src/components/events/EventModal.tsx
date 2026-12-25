import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Avatar from '../Avatar';
import ConfirmDialog from '../ConfirmDialog';
import DatePickerField from '../fields/DatePickerField';
import Modal from '../Modal';
import Spinner from '../Spinner';
import { RsvpChip } from '../StatusChip';
import TimePickerField from '../fields/TimePickerField';
import { getErrorMessage } from '../../api/http';
import type { EventInput, EventItem } from '../../api/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { closeEventModal, openEventEdit, openEventView, pushToast } from '../../store/uiSlice';
import { createEvent, deleteEvent, setRsvp, updateEvent } from '../../store/eventsSlice';
import { fetchChats } from '../../store/chatsSlice';
import { focusCalendarDate } from '../../store/calendarSlice';
import { DEFAULT_EVENT_COLOR, EVENT_COLORS, contrastText } from '../../lib/colors';
import { formatDateLong, formatDuration, isValidISODate, timeToMinutes, todayISO } from '../../lib/date';
import { countGoing, getOwner } from '../../lib/events';
import { cx, plural } from '../../lib/format';

/* ============================================================
   Корневой компонент: смотрит на ui.eventModal и решает, что показать
   ============================================================ */
export default function EventModal() {
  const dispatch = useAppDispatch();
  const { open, mode, eventId, presetDate } = useAppSelector((state) => state.ui.eventModal);
  const events = useAppSelector((state) => state.events.items);

  // Событие могло исчезнуть (удалено или поллинг обновил список) — закрываем «висящую» модалку
  const missing = open && (mode === 'view' || mode === 'edit') && !events.some((item) => item.id === eventId);

  useEffect(() => {
    if (missing) dispatch(closeEventModal());
  }, [missing, dispatch]);

  if (!open || missing) return null;

  if (mode === 'view') {
    const event = eventId !== null ? events.find((item) => item.id === eventId) : undefined;
    if (!event) return null;
    return <EventDetails key={event.id} event={event} onClose={() => dispatch(closeEventModal())} />;
  }

  const editingEvent = mode === 'edit' && eventId !== null ? events.find((item) => item.id === eventId) ?? null : null;
  if (mode === 'edit' && !editingEvent) return null;

  return (
    <EventForm
      key={`${mode}-${eventId ?? 'new'}-${presetDate ?? ''}`}
      mode={mode}
      event={editingEvent}
      presetDate={presetDate}
    />
  );
}

/* ============================================================
   Просмотр события + RSVP + удаление
   ============================================================ */
function EventDetails({ event, onClose }: { event: EventItem; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rsvpBusy, setRsvpBusy] = useState<'going' | 'declined' | null>(null);

  if (!user) return null;

  const isOwner = event.ownerId === user.id;
  const going = countGoing(event);
  const invited = event.participants.filter((participant) => participant.status === 'invited').length;
  const owner = getOwner(event);
  const textColor = contrastText(event.color);
  const softColor = `${event.color}24`;

  const handleRsvp = async (status: 'going' | 'declined') => {
    if (rsvpBusy || event.myStatus === status) return;
    setRsvpBusy(status);
    try {
      await dispatch(setRsvp({ id: event.id, status })).unwrap();
      dispatch(
        pushToast(
          'success',
          status === 'going' ? 'Отлично, ждём вас на событии!' : 'Отметили, что вы не сможете прийти',
        ),
      );
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setRsvpBusy(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await dispatch(deleteEvent(event.id)).unwrap();
      dispatch(pushToast('success', 'Событие удалено'));
      setConfirmOpen(false);
      onClose();
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
      setDeleting(false);
    }
  };

  const myStatusCaption =
    event.myStatus === 'going' ? 'вы идёте' : event.myStatus === 'invited' ? 'ждём ваш ответ' : 'вы не сможете прийти';

  return (
    <>
      <Modal open onClose={onClose} className="event-details" ariaLabel={`Событие «${event.name}»`}>
        <div className="event-view">
          <header className="event-view__banner" style={{ background: event.color, color: textColor }}>
            <div className="event-view__banner-top">
              <span className="event-view__eyebrow">
                <CalendarDays size={15} />
                {formatDateLong(event.date)}
              </span>
              <span className="event-view__time">
                <Clock size={15} />
                {event.startTime}–{event.endTime}
              </span>
            </div>
            <h2 className="event-view__title">{event.name}</h2>
            <div className="event-view__banner-meta">
              <span className="event-view__pill">{formatDuration(event.startTime, event.endTime)}</span>
              <span className="event-view__pill">
                {isOwner ? 'Вы организуете' : `Ваш ответ: ${myStatusCaption}`}
              </span>
            </div>
          </header>

          <div className="event-view__content">
            {event.description ? (
              <p className="event-view__desc">{event.description}</p>
            ) : (
              <p className="event-view__desc event-view__desc--empty">Организатор не добавил описание.</p>
            )}

            {!isOwner && (
              <div className="rsvp-box" style={{ background: softColor }}>
                <div className="rsvp-box__text">
                  <strong>Вы придёте?</strong>
                  <span>Ответ увидят организатор и участники</span>
                </div>
                <div className="rsvp-box__actions">
                  <button
                    type="button"
                    className={cx('btn btn--sm', event.myStatus === 'going' ? 'btn--primary' : 'btn--secondary')}
                    disabled={rsvpBusy !== null}
                    onClick={() => handleRsvp('going')}
                  >
                    {rsvpBusy === 'going' ? <Spinner className="spinner--sm" /> : <Check size={16} />}
                    Я пойду
                  </button>
                  <button
                    type="button"
                    className={cx('btn btn--sm', event.myStatus === 'declined' ? 'btn--dark' : 'btn--secondary')}
                    disabled={rsvpBusy !== null}
                    onClick={() => handleRsvp('declined')}
                  >
                    {rsvpBusy === 'declined' ? (
                      <Spinner className="spinner--sm spinner--light" />
                    ) : (
                      <X size={16} />
                    )}
                    Не смогу
                  </button>
                </div>
              </div>
            )}

            <section className="event-view__section">
              <div className="event-view__section-head">
                <h3>Участники</h3>
                <span className="count-pill">{event.participants.length}</span>
                <span className="event-view__going">
                  {going} {plural(going, ['идёт', 'идут', 'идут'])}
                  {invited > 0 && ` · ${invited} ${plural(invited, ['ждёт', 'ждут', 'ждут'])} ответа`}
                </span>
              </div>
              <ul className="participants">
                {event.participants.map(({ user: participant, status }) => (
                  <li key={participant.id} className="participant">
                    <Avatar
                      name={participant.name}
                      img={participant.img}
                      size={40}
                      online={participant.status === 'Online'}
                    />
                    <div className="participant__text">
                      <strong>
                        {participant.name}
                        {participant.id === user.id && <span className="participant__me">это вы</span>}
                      </strong>
                      <span>
                        {participant.id === event.ownerId ? 'Организатор' : `@${participant.login}`}
                      </span>
                    </div>
                    <RsvpChip status={status} />
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <footer className="event-view__actions">
            <button
              type="button"
              className="btn btn--dark"
              onClick={() => {
                onClose();
                navigate(`/chats/event-${event.id}`);
              }}
            >
              <MessageCircle size={17} />
              Чат события
            </button>
            {isOwner && (
              <>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => dispatch(openEventEdit(event.id))}
                >
                  <Pencil size={16} />
                  Редактировать
                </button>
                <button
                  type="button"
                  className="btn btn--ghost event-view__delete"
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 size={16} />
                  Удалить
                </button>
              </>
            )}
            {owner && owner.id !== user.id && (
              <span className="event-view__owner">Организатор — {owner.name}</span>
            )}
          </footer>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Удалить событие?"
        description={`«${event.name}» и чат события исчезнут для всех участников. Отменить это действие нельзя.`}
        confirmLabel="Удалить событие"
        loading={deleting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
      />
    </>
  );
}

/* ============================================================
   Создание / редактирование события
   ============================================================ */
interface EventFormProps {
  mode: 'create' | 'edit';
  event: EventItem | null;
  presetDate: string | null;
}

type FormErrors = Partial<Record<'name' | 'description' | 'date' | 'startTime' | 'endTime', string>>;

/** Предлагает время окончания на час позже начала (не выходя за 23:59). */
function suggestEndTime(startTime: string): string {
  const start = timeToMinutes(startTime);
  if (start === null) return startTime;
  const end = Math.min(start + 60, 23 * 60 + 59);
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

function EventForm({ mode, event, presetDate }: EventFormProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const friends = useAppSelector((state) => state.friends.items);
  const selectedDate = useAppSelector((state) => state.calendar.selectedDate);

  const acceptedFriends = useMemo(
    () =>
      friends
        .filter((item) => item.direction === 'friends')
        .sort((a, b) => {
          if (a.friend.status !== b.friend.status) return a.friend.status === 'Online' ? -1 : 1;
          return a.friend.name.localeCompare(b.friend.name, 'ru');
        }),
    [friends],
  );

  const [name, setName] = useState(event?.name ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [date, setDate] = useState(event?.date ?? presetDate ?? selectedDate ?? todayISO());
  const [startTime, setStartTime] = useState(event?.startTime ?? '19:00');
  const [endTime, setEndTime] = useState(event?.endTime ?? '20:30');
  const [color, setColor] = useState(event?.color ?? DEFAULT_EVENT_COLOR);
  const [inviteeIds, setInviteeIds] = useState<number[]>(() =>
    event
      ? event.participants.filter((participant) => participant.user.id !== event.ownerId).map((p) => p.user.id)
      : [],
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof FormErrors) => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const toggleInvitee = (id: number) => {
    setInviteeIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const validate = (): boolean => {
    const next: FormErrors = {};
    const trimmed = name.trim();
    if (trimmed.length < 2) next.name = 'Название — минимум 2 символа';
    else if (trimmed.length > 80) next.name = 'Название — не больше 80 символов';

    if (!isValidISODate(date)) next.date = 'Укажите дату события';
    else if (date < todayISO() && !(mode === 'edit' && event && date === event.date)) {
      next.date = 'Нельзя выбрать прошедшую дату';
    }

    const start = timeToMinutes(startTime);
    const end = timeToMinutes(endTime);
    if (start === null) next.startTime = 'Укажите начало';
    if (end === null) next.endTime = 'Укажите окончание';
    else if (start !== null && end <= start) next.endTime = 'Окончание должно быть позже начала';

    if (description.length > 1000) next.description = 'Описание — не больше 1000 символов';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    setFormError(null);
    if (!validate()) return;

    const input: EventInput = {
      name: name.trim(),
      description: description.trim(),
      date,
      startTime,
      endTime,
      color,
      inviteeIds,
    };

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await dispatch(createEvent(input)).unwrap();
        dispatch(pushToast('success', 'Событие создано — друзья получат приглашения'));
        // Прошедшие даты не выбираем: после сохранения старого события календарь не уезжает в прошлое
        dispatch(focusCalendarDate(created.date));
        dispatch(fetchChats());
        dispatch(closeEventModal());
      } else if (event) {
        const updated = await dispatch(updateEvent({ id: event.id, input })).unwrap();
        dispatch(pushToast('success', 'Изменения сохранены'));
        dispatch(focusCalendarDate(updated.date));
        dispatch(fetchChats());
        dispatch(openEventView(updated.id));
      }
    } catch (error) {
      setFormError(getErrorMessage(error, 'Не удалось сохранить событие'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) dispatch(closeEventModal());
      }}
      title={mode === 'create' ? 'Новое событие' : 'Редактировать событие'}
      subtitle={
        mode === 'create'
          ? 'Заполните детали — приглашённые друзья сразу увидят событие в своём календаре.'
          : 'Изменения увидят все участники события.'
      }
      size="md"
      closeOnOverlay={!submitting}
      footer={
        <>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => dispatch(closeEventModal())}
            disabled={submitting}
          >
            Отмена
          </button>
          <button type="submit" form="event-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? (
              <Spinner className="spinner--sm" />
            ) : mode === 'create' ? (
              <Plus size={17} />
            ) : (
              <Check size={17} />
            )}
            {mode === 'create' ? 'Создать событие' : 'Сохранить изменения'}
          </button>
        </>
      }
    >
      <form id="event-form" className="event-form" onSubmit={onSubmit} noValidate>
        {formError && (
          <div className="form-error" role="alert">
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        <div className="field">
          <label className="field__label" htmlFor="event-name">
            Название
          </label>
          <input
            id="event-name"
            className={cx('input', errors.name && 'input--error')}
            type="text"
            placeholder="Например, ужин с друзьями"
            maxLength={80}
            value={name}
            onChange={(changeEvent) => {
              setName(changeEvent.target.value);
              clearError('name');
            }}
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name && <span className="field__error">{errors.name}</span>}
        </div>

        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="event-description">
              Описание
            </label>
            <span className="field__counter">{description.length}/1000</span>
          </div>
          <textarea
            id="event-description"
            className={cx('textarea', errors.description && 'textarea--error')}
            placeholder="Где встречаемся, что взять с собой, чем займёмся…"
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(changeEvent) => {
              setDescription(changeEvent.target.value);
              clearError('description');
            }}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description && <span className="field__error">{errors.description}</span>}
        </div>

        <div className="event-form__row">
          <div className="field">
            <label className="field__label" htmlFor="event-date">
              Дата
            </label>
            <DatePickerField
              id="event-date"
              value={date}
              min={
                mode === 'edit' && event && event.date < todayISO() && date === event.date
                  ? event.date
                  : todayISO()
              }
              error={Boolean(errors.date)}
              onChange={(nextDate) => {
                setDate(nextDate);
                clearError('date');
              }}
            />
            {errors.date && <span className="field__error">{errors.date}</span>}
          </div>
          <div className="field">
            <label className="field__label" htmlFor="event-start">
              Начало
            </label>
            <TimePickerField
              id="event-start"
              value={startTime}
              error={Boolean(errors.startTime)}
              onChange={(nextStart) => {
                setStartTime(nextStart);
                clearError('startTime');
                clearError('endTime');
                // Если окончание оказалось раньше нового начала — мягко переносим его на час вперёд
                const startMinutes = timeToMinutes(nextStart);
                const endMinutes = timeToMinutes(endTime);
                if (startMinutes !== null && endMinutes !== null && endMinutes <= startMinutes) {
                  setEndTime(suggestEndTime(nextStart));
                }
              }}
            />
            {errors.startTime && <span className="field__error">{errors.startTime}</span>}
          </div>
          <div className="field">
            <label className="field__label" htmlFor="event-end">
              Окончание
            </label>
            <TimePickerField
              id="event-end"
              value={endTime}
              align="end"
              error={Boolean(errors.endTime)}
              onChange={(nextEnd) => {
                setEndTime(nextEnd);
                clearError('endTime');
              }}
            />
            {errors.endTime && <span className="field__error">{errors.endTime}</span>}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="event-color-label">
            Цвет события
          </span>
          <div className="swatches" role="group" aria-labelledby="event-color-label">
            {EVENT_COLORS.map((option) => {
              const active = color.toUpperCase() === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={cx('swatch', active && 'is-active')}
                  style={{ background: option.value, color: contrastText(option.value) }}
                  onClick={() => setColor(option.value)}
                  aria-label={option.name}
                  aria-pressed={active}
                  title={option.name}
                >
                  {active && <Check size={16} strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <div className="field__label-row">
            <span className="field__label">Пригласить друзей</span>
            {inviteeIds.length > 0 && (
              <span className="count-pill count-pill--accent">{inviteeIds.length}</span>
            )}
          </div>

          {acceptedFriends.length === 0 ? (
            <div className="invite-empty">
              <Users size={18} />
              <span>
                У вас пока нет друзей. <Link to="/friends" onClick={() => dispatch(closeEventModal())}>Найдите друзей</Link>{' '}
                — и приглашайте их на встречи.
              </span>
            </div>
          ) : (
            <ul className="invite-list">
              {acceptedFriends.map(({ friend }) => {
                const active = inviteeIds.includes(friend.id);
                return (
                  <li key={friend.id}>
                    <button
                      type="button"
                      className={cx('invite-row', active && 'is-active')}
                      onClick={() => toggleInvitee(friend.id)}
                      aria-pressed={active}
                    >
                      <Avatar
                        name={friend.name}
                        img={friend.img}
                        size={36}
                        online={friend.status === 'Online'}
                      />
                      <span className="invite-row__name">
                        {friend.name}
                        <small>@{friend.login}</small>
                      </span>
                      <span className={cx('invite-row__check', active && 'is-active')}>
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <span className="field__hint">
            Приглашённые смогут ответить «Пойду» или «Не смогу» и зайти в чат события.
          </span>
        </div>
      </form>
    </Modal>
  );
}
