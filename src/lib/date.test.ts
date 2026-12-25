import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffInDays,
  formatDateLong,
  formatDateShort,
  formatDuration,
  formatMonthYear,
  formatRelativeDay,
  getMonthCells,
  isValidISODate,
  parseISODate,
  timeToMinutes,
  toISODate,
  weekdayIndex,
} from './date';
import { attachmentPreview, cx, formatFileSize, getFirstName, getInitials, messagePreview, plural, pluralize } from './format';
import { contrastText } from './colors';
import { cellDateToISO, monthKeyFromISO } from './calendarAdapter';

describe('date helpers', () => {
  it('toISODate / parseISODate — локальная дата без сдвигов часового пояса', () => {
    const date = new Date(2026, 11, 26, 23, 30);
    expect(toISODate(date)).toBe('2026-12-26');
    const parsed = parseISODate('2026-12-26');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(26);
  });

  it('isValidISODate отсекает несуществующие даты', () => {
    expect(isValidISODate('2026-12-26')).toBe(true);
    expect(isValidISODate('2026-02-31')).toBe(false);
    expect(isValidISODate('26.12.2026')).toBe(false);
  });

  it('форматирует даты по-русски', () => {
    expect(formatDateLong('2026-12-26')).toBe('26 декабря, суббота');
    expect(formatDateShort('2026-12-26')).toBe('26 дек');
    expect(formatDateShort('2026-12-26', true)).toBe('сб, 26 дек');
    expect(formatMonthYear(2026, 11)).toBe('Декабрь 2026');
  });

  it('formatRelativeDay и diffInDays', () => {
    const now = new Date(2026, 11, 26, 12);
    expect(formatRelativeDay('2026-12-26', now)).toBe('Сегодня');
    expect(formatRelativeDay('2026-12-27', now)).toBe('Завтра');
    expect(formatRelativeDay('2026-12-25', now)).toBe('Вчера');
    expect(formatRelativeDay('2027-01-05', now)).toBe('5 января 2027');
    expect(diffInDays('2026-12-26', '2027-01-05')).toBe(10);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('weekdayIndex считает понедельник нулём', () => {
    expect(weekdayIndex(new Date(2026, 11, 26))).toBe(5); // суббота
    expect(weekdayIndex(new Date(2026, 11, 28))).toBe(0); // понедельник
  });

  it('время и длительность', () => {
    expect(timeToMinutes('19:30')).toBe(1170);
    expect(timeToMinutes('25:00')).toBeNull();
    expect(formatDuration('19:00', '21:30')).toBe('2 ч 30 мин');
    expect(formatDuration('19:00', '20:00')).toBe('1 ч');
  });

  it('getMonthCells строит 42 ячейки с понедельника (для поповера выбора даты)', () => {
    const cells = getMonthCells(2026, 11); // декабрь 2026: 1-е число — вторник
    expect(cells).toHaveLength(42);
    expect(cells[0].iso).toBe('2026-11-30');
    expect(cells[0].inMonth).toBe(false);
    expect(cells[1].iso).toBe('2026-12-01');
    expect(cells[1].inMonth).toBe(true);
    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(31);
    // каждая строка из 7 дней начинается с понедельника
    for (let row = 0; row < 6; row += 1) {
      expect(weekdayIndex(parseISODate(cells[row * 7].iso))).toBe(0);
    }
    // високосный февраль
    expect(getMonthCells(2024, 1).filter((cell) => cell.inMonth)).toHaveLength(29);
  });
});

describe('format helpers', () => {
  it('plural — русские формы', () => {
    expect(plural(1, ['событие', 'события', 'событий'])).toBe('событие');
    expect(plural(2, ['событие', 'события', 'событий'])).toBe('события');
    expect(plural(5, ['событие', 'события', 'событий'])).toBe('событий');
    expect(plural(11, ['событие', 'события', 'событий'])).toBe('событий');
    expect(plural(21, ['событие', 'события', 'событий'])).toBe('событие');
    expect(pluralize(3, ['друг', 'друга', 'друзей'])).toBe('3 друга');
  });

  it('имена, инициалы, утилиты', () => {
    expect(getInitials('Аня Смирнова')).toBe('АС');
    expect(getInitials('Пётр')).toBe('П');
    expect(getFirstName('Аня Смирнова')).toBe('Аня');
    expect(cx('a', false, null, 'b')).toBe('a b');
    expect(attachmentPreview('image')).toBe('Фото');
    expect(attachmentPreview('file', 'doc.pdf')).toBe('doc.pdf');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2,0 МБ');
  });

  it('messagePreview: голосовое сообщение и вложения', () => {
    expect(messagePreview({ text: ' Привет ', fileType: '', fileName: '' })).toBe('Привет');
    expect(messagePreview({ text: '', fileType: 'audio', fileName: 'voice-123.webm' })).toBe('Голосовое сообщение');
    expect(messagePreview({ text: '', fileType: 'audio', fileName: 'track.mp3' })).toBe('Аудио');
    expect(messagePreview({ text: '', fileType: 'image', fileName: 'photo.png' })).toBe('Фото');
    expect(messagePreview({ text: '', fileType: 'file', fileName: 'doc.pdf' })).toBe('doc.pdf');
  });

  it('contrastText выбирает тёмный текст для ярких цветов и светлый для тёмных', () => {
    expect(contrastText('#FF5A2D')).toBe('#1C1A16');
    expect(contrastText('#1F9D6B')).toBe('#1C1A16');
    expect(contrastText('#3D3AE8')).toBe('#FFFDF8');
    expect(contrastText('#5B564C')).toBe('#FFFDF8');
    expect(contrastText('not-a-color')).toBe('#1C1A16');
  });
});

describe('calendarAdapter', () => {
  it('конвертирует формат ячейки createCalendar в ISO и обратно', () => {
    expect(cellDateToISO('26/Dec/2026')).toBe('2026-12-26');
    expect(cellDateToISO('1/Jan/2027')).toBe('2027-01-01');
    expect(monthKeyFromISO('2026-12-26')).toBe('Dec');
    expect(monthKeyFromISO('2027-01-01')).toBe('Jan');
  });
});
