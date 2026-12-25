import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  MONTHS_GEN,
  MONTHS_NOM,
  WEEKDAYS_SHORT,
  addDays,
  getMonthCells,
  isValidISODate,
  parseISODate,
  todayISO,
  weekdayIndex,
} from '../../lib/date';
import { cx } from '../../lib/format';
import FieldPopover from './FieldPopover';
import { useFieldPopover } from './useFieldPopover';

interface DatePickerFieldProps {
  /** id кнопки-триггера: с ней связывается <label htmlFor> */
  id: string;
  value: string; // 'YYYY-MM-DD'
  onChange: (iso: string) => void;
  /** Минимальная доступная дата ('YYYY-MM-DD'); более ранние дни блокируются */
  min?: string;
  error?: boolean;
}

function formatValue(iso: string): string {
  if (!isValidISODate(iso)) return 'Выберите дату';
  const date = parseISODate(iso);
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]} ${date.getFullYear()}`;
}

function isoOf(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Кастомный выбор даты: кнопка-триггер + поповер-календарь.
 * Клавиатура: стрелки — по дням/неделям, Home/End — начало/конец недели, PageUp/PageDown — месяц, Esc — закрыть.
 */
export default function DatePickerField({ id, value, onChange, min, error }: DatePickerFieldProps) {
  const { open, close, toggle, rootRef, triggerRef, popRef } = useFieldPopover();
  const popoverId = useId();
  const selectedIso = isValidISODate(value) ? value : todayISO();
  const [view, setView] = useState(() => {
    const date = parseISODate(selectedIso);
    return { year: date.getFullYear(), month: date.getMonth() };
  });
  const [focusedIso, setFocusedIso] = useState(selectedIso);
  const dayRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // При открытии показываем месяц выбранной даты и готовим фокус на ней
  useEffect(() => {
    if (!open) return;
    const base = isValidISODate(value) ? value : todayISO();
    const date = parseISODate(base);
    setView({ year: date.getFullYear(), month: date.getMonth() });
    setFocusedIso(base);
    // значение нужно только в момент открытия
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Переводим фокус на активную ячейку (открытие, стрелки, смена месяца)
  useEffect(() => {
    if (!open) return;
    dayRefs.current.get(focusedIso)?.focus({ preventScroll: true });
  }, [open, focusedIso, view]);

  const cells = useMemo(() => getMonthCells(view.year, view.month), [view]);
  const minDate = min && isValidISODate(min) ? min : undefined;
  const minDateObj = minDate ? parseISODate(minDate) : null;
  const viewIndex = view.year * 12 + view.month;
  const minIndex = minDateObj ? minDateObj.getFullYear() * 12 + minDateObj.getMonth() : null;
  const prevDisabled = minIndex !== null && viewIndex <= minIndex;

  const shiftView = (delta: number) => {
    const next = new Date(view.year, view.month + delta, 1);
    const targetYear = next.getFullYear();
    const targetMonth = next.getMonth();
    const currentDay = parseISODate(focusedIso).getDate();
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    let nextIso = isoOf(targetYear, targetMonth, Math.min(currentDay, daysInMonth));
    if (minDate && nextIso < minDate) nextIso = minDate;
    setView({ year: targetYear, month: targetMonth });
    setFocusedIso(nextIso);
  };

  const select = (iso: string) => {
    if (minDate && iso < minDate) return;
    onChange(iso);
    close();
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-iso]');
    if (!target) return;
    const current = target.dataset.iso as string;
    let next: string;

    switch (event.key) {
      case 'ArrowLeft':
        next = addDays(current, -1);
        break;
      case 'ArrowRight':
        next = addDays(current, 1);
        break;
      case 'ArrowUp':
        next = addDays(current, -7);
        break;
      case 'ArrowDown':
        next = addDays(current, 7);
        break;
      case 'Home':
        next = addDays(current, -weekdayIndex(parseISODate(current)));
        break;
      case 'End':
        next = addDays(current, 6 - weekdayIndex(parseISODate(current)));
        break;
      case 'PageUp':
      case 'PageDown': {
        const direction = event.key === 'PageUp' ? -1 : 1;
        const currentDate = parseISODate(current);
        const targetMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + direction, 1);
        const daysInMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
        next = isoOf(
          targetMonth.getFullYear(),
          targetMonth.getMonth(),
          Math.min(currentDate.getDate(), daysInMonth),
        );
        break;
      }
      default:
        return;
    }

    event.preventDefault();
    if (minDate && next < minDate) return;
    const nextDate = parseISODate(next);
    setView((prev) =>
      prev.year === nextDate.getFullYear() && prev.month === nextDate.getMonth()
        ? prev
        : { year: nextDate.getFullYear(), month: nextDate.getMonth() },
    );
    setFocusedIso(next);
  };

  return (
    <div className="picker" ref={rootRef}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={cx('picker-trigger', open && 'is-open', error && 'picker-trigger--error')}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-invalid={error || undefined}
      >
        <CalendarDays size={16} className="picker-trigger__icon" />
        <span className={cx('picker-trigger__value', !isValidISODate(value) && 'is-placeholder')}>
          {formatValue(value)}
        </span>
        <ChevronDown size={15} className="picker-trigger__chevron" />
      </button>

      <FieldPopover
        open={open}
        anchorRef={triggerRef}
        popoverRef={popRef}
        id={popoverId}
        className="picker-pop picker-pop--date"
        ariaLabel="Выбор даты"
      >
          <div className="picker-head">
            <button
              type="button"
              className="picker-nav"
              onClick={() => shiftView(-1)}
              disabled={prevDisabled}
              aria-label="Предыдущий месяц"
            >
              <ChevronLeft size={17} />
            </button>
            <span className="picker-head__title" aria-live="polite">
              {MONTHS_NOM[view.month]} {view.year}
            </span>
            <button type="button" className="picker-nav" onClick={() => shiftView(1)} aria-label="Следующий месяц">
              <ChevronRight size={17} />
            </button>
          </div>

          <div className="picker-grid picker-grid--head" aria-hidden="true">
            {WEEKDAYS_SHORT.map((day, index) => (
              <span key={day} className={cx('picker-weekday', index >= 5 && 'is-weekend')}>
                {day}
              </span>
            ))}
          </div>

          <div className="picker-grid" role="grid" aria-label="Дни месяца" onKeyDown={handleGridKeyDown}>
            {cells.map((cell) => {
              const disabled = Boolean(minDate && cell.iso < minDate);
              const selected = cell.iso === selectedIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  role="gridcell"
                  data-iso={cell.iso}
                  ref={(element) => {
                    if (element) dayRefs.current.set(cell.iso, element);
                    else dayRefs.current.delete(cell.iso);
                  }}
                  className={cx(
                    'picker-day',
                    !cell.inMonth && 'is-out',
                    cell.isToday && 'is-today',
                    selected && 'is-selected',
                  )}
                  disabled={disabled}
                  aria-selected={selected}
                  aria-label={formatValue(cell.iso)}
                  tabIndex={cell.iso === focusedIso ? 0 : -1}
                  onClick={() => select(cell.iso)}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="picker-foot">
            <span className="picker-foot__selected">{formatValue(value)}</span>
            <button
              type="button"
              className="picker-foot__btn"
              onClick={() => select(todayISO())}
              disabled={Boolean(minDate && todayISO() < minDate)}
            >
              Сегодня
            </button>
          </div>
      </FieldPopover>
    </div>
  );
}
