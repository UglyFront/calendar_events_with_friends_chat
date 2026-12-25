import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Spinner from './Spinner';
import { cx } from '../lib/format';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={loading ? () => undefined : onCancel} size="sm" closeOnOverlay={!loading} ariaLabel={title}>
      <div className="confirm">
        <div className={cx('confirm__icon', danger && 'confirm__icon--danger')}>
          <AlertTriangle size={22} />
        </div>
        <h2 className="confirm__title">{title}</h2>
        {description && <p className="confirm__text">{description}</p>}
        <div className="confirm__actions">
          <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cx('btn', danger ? 'btn--danger' : 'btn--primary')}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <Spinner className="spinner--sm spinner--light" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
