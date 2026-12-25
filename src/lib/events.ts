import type { EventItem, RsvpStatus } from '../api/types';
import { parseISODate } from './date';

export function eventStart(event: { date: string; startTime: string }): Date {
  const date = parseISODate(event.date);
  const [hours, minutes] = event.startTime.split(':').map(Number);
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date;
}

export function eventEnd(event: { date: string; endTime: string }): Date {
  const date = parseISODate(event.date);
  const [hours, minutes] = event.endTime.split(':').map(Number);
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date;
}

export function sortEvents(events: EventItem[]): EventItem[] {
  return [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
    return a.id - b.id;
  });
}

export function isEventPast(event: Pick<EventItem, 'date' | 'endTime'>, now = new Date()): boolean {
  return eventEnd(event).getTime() < now.getTime();
}

export function isEventUpcoming(event: Pick<EventItem, 'date' | 'endTime'>, now = new Date()): boolean {
  return eventEnd(event).getTime() >= now.getTime();
}

/** Ближайшее событие, в котором я участвую (иду или ещё приглашён). */
export function getNextEvent(events: EventItem[], now = new Date()): EventItem | null {
  return (
    sortEvents(events).find((event) => event.myStatus !== 'declined' && isEventUpcoming(event, now)) ?? null
  );
}

/** Приглашения, на которые я ещё не ответил(а) и которые не прошли. */
export function getInvitations(events: EventItem[], now = new Date()): EventItem[] {
  return sortEvents(events).filter((event) => event.myStatus === 'invited' && isEventUpcoming(event, now));
}

export function getUpcoming(events: EventItem[], now = new Date()): EventItem[] {
  return sortEvents(events).filter((event) => event.myStatus !== 'declined' && isEventUpcoming(event, now));
}

export function getPast(events: EventItem[], now = new Date()): EventItem[] {
  return sortEvents(events)
    .filter((event) => !isEventUpcoming(event, now))
    .reverse();
}

export function groupEventsByDate(events: EventItem[]): Map<string, EventItem[]> {
  const map = new Map<string, EventItem[]>();
  sortEvents(events).forEach((event) => {
    const list = map.get(event.date);
    if (list) list.push(event);
    else map.set(event.date, [event]);
  });
  return map;
}

export function countGoing(event: EventItem): number {
  return event.participants.filter((participant) => participant.status === 'going').length;
}

export function countInvited(event: EventItem): number {
  return event.participants.filter((participant) => participant.status === 'invited').length;
}

export function statusLabel(status: RsvpStatus): string {
  if (status === 'going') return 'Идёт';
  if (status === 'invited') return 'Приглашён';
  return 'Не сможет';
}

export function myStatusLabel(event: Pick<EventItem, 'myStatus' | 'ownerId'>, userId: number): string {
  if (event.ownerId === userId) return 'Вы организуете';
  if (event.myStatus === 'going') return 'Вы идёте';
  if (event.myStatus === 'invited') return 'Вас пригласили';
  return 'Вы не идёте';
}

export function getOwner(event: EventItem) {
  return event.participants.find((participant) => participant.user.id === event.ownerId)?.user ?? null;
}

/** Сколько дней осталось до события (для бейджа «Сегодня» / «Завтра»). */
export function isEventToday(event: Pick<EventItem, 'date'>, todayIso: string): boolean {
  return event.date === todayIso;
}
