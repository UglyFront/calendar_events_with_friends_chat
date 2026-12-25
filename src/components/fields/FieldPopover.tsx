import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

interface FieldPopoverProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement>;
  popoverRef: RefObject<HTMLDivElement>;
  id?: string;
  className?: string;
  ariaLabel?: string;
  /** Горизонтальная привязка к триггеру: начало, конец или центр */
  align?: 'start' | 'end' | 'center';
  children: ReactNode;
}

const VIEWPORT_PADDING = 10;
const ANCHOR_GAP = 8;

/**
 * Поповер кастомных полей через портал в document.body с position: fixed.
 * Не обрезается скроллящимися модалками, переворачивается вверх при нехватке места
 * и прижимается к краям вьюпорта (в т.ч. на узких экранах и в ландшафте).
 */
export default function FieldPopover({
  open,
  anchorRef,
  popoverRef,
  id,
  className,
  ariaLabel = 'Выбор значения',
  align = 'start',
  children,
}: FieldPopoverProps) {
  const alignRef = useRef(align);
  alignRef.current = align;

  useLayoutEffect(() => {
    if (!open) return undefined;
    const pop = popoverRef.current;
    const anchor = anchorRef.current;
    if (!pop || !anchor) return undefined;

    const place = () => {
      const anchorRect = anchor.getBoundingClientRect();
      const popWidth = pop.offsetWidth;
      const popHeight = pop.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = VIEWPORT_PADDING;
      const gap = ANCHOR_GAP;

      // По вертикали: под полем, а если не помещается — над ним; иначе прижимаем и скроллим
      let top = anchorRect.bottom + gap;
      if (top + popHeight > vh - pad) {
        const above = anchorRect.top - gap - popHeight;
        top = above >= pad ? above : Math.max(pad, Math.min(top, vh - pad - popHeight));
      }
      top = Math.max(pad, top);

      // По горизонтали: привязка к триггеру и прижим к краям вьюпорта
      let left = anchorRect.left;
      if (alignRef.current === 'end') left = anchorRect.right - popWidth;
      else if (alignRef.current === 'center') left = anchorRect.left + anchorRect.width / 2 - popWidth / 2;
      left = Math.max(pad, Math.min(left, vw - pad - popWidth));

      pop.style.top = `${Math.round(top)}px`;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.visibility = 'visible';
    };

    place();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(place);
      observer.observe(pop);
      observer.observe(anchor);
    }
    window.addEventListener('resize', place);
    // capture: ловим скролл и модалки, и страницы
    window.addEventListener('scroll', place, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchorRef, popoverRef]);

  if (!open) return null;

  return createPortal(
    <div
      ref={popoverRef}
      id={id}
      className={className}
      role="dialog"
      aria-label={ariaLabel}
      data-modal-popover="true"
      style={{ position: 'fixed', top: 0, left: 0, visibility: 'hidden' }}
    >
      {children}
    </div>,
    document.body,
  );
}
