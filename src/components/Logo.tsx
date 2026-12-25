import { Link } from 'react-router-dom';
import { cx } from '../lib/format';

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="logo__mark">
      <rect x="2" y="2" width="36" height="36" rx="12" fill="#FF5A2A" />
      <path d="M12 13.5h16M12 20h10" stroke="#1C1A16" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="27.5" cy="27" r="4" fill="#1C1A16" />
    </svg>
  );
}

interface LogoProps {
  /** light — светлый текст (для тёмного фона), dark — тёмный текст. */
  variant?: 'light' | 'dark';
  to?: string;
  className?: string;
}

export function Logo({ variant = 'dark', to = '/', className }: LogoProps) {
  return (
    <Link to={to} className={cx('logo', `logo--${variant}`, className)} aria-label="Повод — на главную">
      <LogoMark />
      <span className="logo__word">
        повод<i>.</i>
      </span>
    </Link>
  );
}
