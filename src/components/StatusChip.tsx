import type { RsvpStatus } from '../api/types';
import { cx } from '../lib/format';

const RSVP_LABELS: Record<RsvpStatus, string> = {
  going: 'Идёт',
  invited: 'Приглашён',
  declined: 'Не сможет',
};

export function RsvpChip({ status, className }: { status: RsvpStatus; className?: string }) {
  return <span className={cx('chip', `chip--rsvp-${status}`, className)}>{RSVP_LABELS[status]}</span>;
}

export function MyRsvpChip({
  status,
  isOwner,
  className,
}: {
  status: RsvpStatus;
  isOwner: boolean;
  className?: string;
}) {
  const label = isOwner
    ? 'Вы организуете'
    : status === 'going'
      ? 'Вы идёте'
      : status === 'invited'
        ? 'Вас пригласили'
        : 'Вы не идёте';
  const tone = isOwner ? 'owner' : status;
  return <span className={cx('chip', `chip--my-${tone}`, className)}>{label}</span>;
}
