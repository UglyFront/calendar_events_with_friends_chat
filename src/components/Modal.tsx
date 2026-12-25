import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from '../lib/format';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  closeOnOverlay?: boolean;
  /** Доступное имя для модалок без видимого заголовка (например, подтверждение). */
  ariaLabel?: string;
}

/** Стек открытых модалок: Escape и focus trap работают только для верхней. */
const modalStack: symbol[] = [];
let savedBodyOverflow: string | null = null;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  className,
  closeOnOverlay = true,
  ariaLabel,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // onClose почти всегда новая стрелка: держим её в ref, чтобы эффект не перезапускался на каждый рендер
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const id = Symbol('modal');
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    modalStack.push(id);
    if (modalStack.length === 1) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    // Начальный фокус: первое поле ввода, иначе кнопка закрытия, иначе сама модалка
    if (dialog) {
      const firstField = dialog.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])',
      );
      const closeButton = dialog.querySelector<HTMLElement>('.modal__close');
      const focusTarget = firstField ?? closeButton ?? dialog;
      focusTarget.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== id) return;

      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialog) {
        const active = document.activeElement as HTMLElement | null;
        // Поповер кастомного поля живёт в портале в document.body — замыкаем Tab внутри него,
        // пока он открыт, чтобы фокус не «улетал» из поповера в модалку
        const activePopover = active?.closest<HTMLElement>('[data-modal-popover="true"]');
        const scope = activePopover ?? dialog;
        const nodes = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          // tabIndex >= 0: отсекаем roving-tabindex элементы (например, дни/часы с tabindex="-1")
          (element) => element.tabIndex >= 0 && (element.offsetParent !== null || element === document.activeElement),
        );
        if (nodes.length === 0) {
          if (!activePopover) {
            event.preventDefault();
            dialog.focus({ preventScroll: true });
          }
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];

        if (event.shiftKey) {
          if (active === first || !scope.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !scope.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const index = modalStack.indexOf(id);
      if (index >= 0) modalStack.splice(index, 1);
      if (modalStack.length === 0) {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && closeOnOverlay) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={cx('modal', `modal--${size}`, className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel : undefined}
        tabIndex={-1}
      >
        <button type="button" className="modal__close" onClick={onClose} aria-label="Закрыть">
          <X size={18} />
        </button>
        {(title || subtitle) && (
          <header className="modal__head">
            {title && (
              <h2 id={titleId} className="modal__title">
                {title}
              </h2>
            )}
            {subtitle && <p className="modal__subtitle">{subtitle}</p>}
          </header>
        )}
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
