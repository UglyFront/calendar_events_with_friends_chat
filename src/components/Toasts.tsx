import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { dismissToast, type Toast, type ToastKind } from '../store/uiSlice';
import { cx } from '../lib/format';

const ICONS: Record<ToastKind, typeof Info> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

function ToastItem({ toast }: { toast: Toast }) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const timer = window.setTimeout(
      () => dispatch(dismissToast(toast.id)),
      toast.kind === 'error' ? 6000 : 4200,
    );
    return () => window.clearTimeout(timer);
  }, [dispatch, toast.id, toast.kind]);

  const Icon = ICONS[toast.kind];

  return (
    <div className={cx('toast', `toast--${toast.kind}`)} role={toast.kind === 'error' ? 'alert' : 'status'}>
      <span className="toast__icon">
        <Icon size={18} />
      </span>
      <p className="toast__text">{toast.message}</p>
      <button
        type="button"
        className="toast__close"
        onClick={() => dispatch(dismissToast(toast.id))}
        aria-label="Закрыть уведомление"
      >
        <X size={15} />
      </button>
    </div>
  );
}

export default function ToastHost() {
  const toasts = useAppSelector((state) => state.ui.toasts);
  if (!toasts.length) return null;

  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
