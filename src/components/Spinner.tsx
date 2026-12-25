import { cx } from '../lib/format';

export default function Spinner({ className, label = 'Загрузка' }: { className?: string; label?: string }) {
  return <span className={cx('spinner', className)} role="status" aria-label={label} />;
}
