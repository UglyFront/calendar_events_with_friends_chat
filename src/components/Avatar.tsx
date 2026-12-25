import { useEffect, useState } from 'react';
import { avatarColors } from '../lib/colors';
import { cx, getInitials } from '../lib/format';

interface AvatarProps {
  name: string;
  img?: string | null;
  size?: number;
  /** null/undefined — не показывать точку присутствия. */
  online?: boolean | null;
  className?: string;
}

export default function Avatar({ name, img, size = 44, online = null, className }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [img]);

  const colors = avatarColors(name || '?');
  const showImg = Boolean(img) && !failed;

  return (
    <span
      className={cx('avatar', className)}
      style={{
        width: size,
        height: size,
        background: showImg ? 'var(--surface-2)' : colors.bg,
        color: colors.fg,
        fontSize: Math.max(11, Math.round(size * 0.36)),
      }}
    >
      {showImg ? (
        <img src={img as string} alt={name} onError={() => setFailed(true)} draggable={false} />
      ) : (
        <span className="avatar__initials">{getInitials(name)}</span>
      )}
      {online !== null && (
        <span
          className={cx('avatar__dot', online && 'is-online')}
          title={online ? 'В сети' : 'Не в сети'}
        />
      )}
    </span>
  );
}
