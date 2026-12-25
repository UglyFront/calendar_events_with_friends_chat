import { AlertCircle, RefreshCw } from 'lucide-react';

interface DataErrorBannerProps {
  message?: string | null;
  onRetry: () => void;
}

/** Ненавязчивый баннер ошибки загрузки данных с кнопкой повтора. */
export default function DataErrorBanner({ message, onRetry }: DataErrorBannerProps) {
  return (
    <div className="data-error" role="alert">
      <span className="data-error__icon">
        <AlertCircle size={18} />
      </span>
      <p className="data-error__text">{message || 'Не удалось загрузить данные'}</p>
      <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
        <RefreshCw size={15} />
        Повторить
      </button>
    </div>
  );
}
