import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { cx } from '../../lib/format';
import FieldPopover from './FieldPopover';
import { useFieldPopover } from './useFieldPopover';

interface TimePickerFieldProps {
  /** id кнопки-триггера: с ней связывается <label htmlFor> */
  id: string;
  value: string; // 'HH:mm'
  onChange: (value: string) => void;
  error?: boolean;
  /** Куда раскрывать поповер: влево (end) или вправо (start) от поля */
  align?: 'start' | 'end';
}

const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const BASE_MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function splitTime(value: string): { hour: string; minute: string } {
  const match = TIME_RE.exec(value);
  if (!match) return { hour: '19', minute: '00' };
  return { hour: match[1], minute: match[2] };
}

/**
 * Кастомный выбор времени: две прокручиваемые колонки (часы и минуты с шагом 5).
 * Выбор часа применяется сразу, выбор минуты подтверждает время и закрывает поповер.
 */
export default function TimePickerField({ id, value, onChange, error, align = 'start' }: TimePickerFieldProps) {
  const { open, close, toggle, rootRef, triggerRef, popRef } = useFieldPopover();
  const popoverId = useId();
  const { hour, minute } = splitTime(value);
  const minutes = useMemo(
    () => (BASE_MINUTES.includes(minute) ? BASE_MINUTES : [...BASE_MINUTES, minute].sort()),
    [minute],
  );

  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);
  const hourRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const minuteRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // При открытии прокручиваем колонки к выбранному времени и ставим фокус на активный час
  useEffect(() => {
    if (!open) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const scrollColumn = (list: HTMLDivElement | null, item?: HTMLButtonElement) => {
        if (list && item) {
          list.scrollTop = Math.max(0, item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2);
        }
      };
      scrollColumn(hourListRef.current, hourRefs.current.get(hour));
      scrollColumn(minuteListRef.current, minuteRefs.current.get(minute));
      hourRefs.current.get(hour)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
    // прокручиваем и фокусируем только в момент открытия
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleColumnKeyDown = (event: KeyboardEvent<HTMLDivElement>, refs: Map<string, HTMLButtonElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(refs.values());
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex < 0) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = Math.min(buttons.length - 1, currentIndex + 1);
    else if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = buttons.length - 1;
    buttons[nextIndex]?.focus();
  };

  const pickHour = (nextHour: string) => onChange(`${nextHour}:${minute}`);
  const pickMinute = (nextMinute: string) => {
    onChange(`${hour}:${nextMinute}`);
    close();
  };

  const valid = TIME_RE.test(value);
  const currentTime = `${hour}:${minute}`;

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
        <Clock size={16} className="picker-trigger__icon" />
        <span className={cx('picker-trigger__value', !valid && 'is-placeholder')}>{valid ? value : '--:--'}</span>
        <ChevronDown size={15} className="picker-trigger__chevron" />
      </button>

      <FieldPopover
        open={open}
        anchorRef={triggerRef}
        popoverRef={popRef}
        id={popoverId}
        className="picker-pop picker-pop--time"
        ariaLabel="Выбор времени"
        align={align}
      >
          <div className="picker-time-top">
            <span className="picker-time-top__value">{currentTime}</span>
            <span className="picker-time-top__hint">24 часа</span>
          </div>

          <div className="picker-time-cols">
            <div className="picker-time-col">
              <span className="picker-time-col__label" id={`${popoverId}-hours`}>
                Часы
              </span>
              <div
                ref={hourListRef}
                className="picker-time-col__list"
                role="group"
                aria-labelledby={`${popoverId}-hours`}
                onKeyDown={(event) => handleColumnKeyDown(event, hourRefs.current)}
              >
                {HOURS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    data-hour={item}
                    ref={(element) => {
                      if (element) hourRefs.current.set(item, element);
                      else hourRefs.current.delete(item);
                    }}
                    className={cx('picker-time-option', item === hour && 'is-active')}
                    aria-pressed={item === hour}
                    tabIndex={item === hour ? 0 : -1}
                    onClick={() => pickHour(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="picker-time-col">
              <span className="picker-time-col__label" id={`${popoverId}-minutes`}>
                Минуты
              </span>
              <div
                ref={minuteListRef}
                className="picker-time-col__list"
                role="group"
                aria-labelledby={`${popoverId}-minutes`}
                onKeyDown={(event) => handleColumnKeyDown(event, minuteRefs.current)}
              >
                {minutes.map((item) => (
                  <button
                    key={item}
                    type="button"
                    data-minute={item}
                    ref={(element) => {
                      if (element) minuteRefs.current.set(item, element);
                      else minuteRefs.current.delete(item);
                    }}
                    className={cx('picker-time-option', item === minute && 'is-active')}
                    aria-pressed={item === minute}
                    tabIndex={item === minute ? 0 : -1}
                    onClick={() => pickMinute(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="picker-time-foot">
            <button type="button" className="picker-foot__btn" onClick={() => close()}>
              Готово
            </button>
          </div>
      </FieldPopover>
    </div>
  );
}
