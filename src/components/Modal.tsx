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

interface ScrollLockSnapshot {
  scrollY: number;
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyOverflow: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyPaddingRight: string;
}

let scrollLock: ScrollLockSnapshot | null = null;

/**
 * Блокирует прокрутку документа на время открытой модалки.
 * Только `body { overflow: hidden }` недостаточно: страница остаётся выше вьюпорта
 * (например, календарь на 1440×900 — 983px), и при full-page рендере/на iOS
 * под фиксированным оверлеем виден «хвост» страницы. Поэтому фиксируем body
 * на текущей позиции прокрутки и скрываем overflow у html и body — высота
 * документа становится равной вьюпорту, оверлей закрывает всё.
 */
function lockDocumentScroll(): void {
  if (scrollLock) return;
  const body = document.body;
  const html = document.documentElement;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

  scrollLock = {
    scrollY,
    htmlOverflow: html.style.overflow,
    htmlOverscrollBehavior: html.style.overscrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyPaddingRight: body.style.paddingRight,
  };

  html.classList.add('modal-open');
  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  // Компенсируем исчезнувший скроллбар, чтобы контент под модалкой не сдвигался
  if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
}

function unlockDocumentScroll(): void {
  if (!scrollLock) return;
  const snapshot = scrollLock;
  scrollLock = null;
  const body = document.body;
  const html = document.documentElement;

  html.classList.remove('modal-open');
  html.style.overflow = snapshot.htmlOverflow;
  html.style.overscrollBehavior = snapshot.htmlOverscrollBehavior;
  body.style.overflow = snapshot.bodyOverflow;
  body.style.position = snapshot.bodyPosition;
  body.style.top = snapshot.bodyTop;
  body.style.left = snapshot.bodyLeft;
  body.style.right = snapshot.bodyRight;
  body.style.width = snapshot.bodyWidth;
  body.style.paddingRight = snapshot.bodyPaddingRight;
  window.scrollTo(0, snapshot.scrollY);
}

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
    if (modalStack.length === 1) lockDocumentScroll();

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
      if (modalStack.length === 0) unlockDocumentScroll();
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
