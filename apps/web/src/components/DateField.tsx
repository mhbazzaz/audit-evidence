import { CalendarDays } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import {
  calendarMonthGrid,
  calendarMonthTitle,
  parseDateInput,
  shiftCalendarMonth,
  weekdayLabels,
} from '../lib/calendar';
import { nowLocalInput, todayIso } from '../lib/dates';

type DateChange = (event: ChangeEvent<HTMLInputElement>) => void;

function emitChange(onChange: DateChange | undefined, value: string) {
  if (!onChange) return;
  onChange({
    target: { value },
    currentTarget: { value },
  } as ChangeEvent<HTMLInputElement>);
}

function DateCalendar({
  value,
  onPick,
  onClose,
}: {
  value: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const { locale, t, formatNumber } = useI18n();
  const today = todayIso();
  const [cursor, setCursor] = useState(value || today);
  const cells = useMemo(() => calendarMonthGrid(cursor, locale), [cursor, locale]);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);

  return (
    <div className="date-calendar" role="dialog" aria-label={t('openCalendar')}>
      <div className="date-calendar-head">
        <button className="btn" type="button" onClick={() => setCursor((current) => shiftCalendarMonth(current, locale, -1))}>
          {t('previous')}
        </button>
        <strong>{calendarMonthTitle(cursor, locale)}</strong>
        <button className="btn" type="button" onClick={() => setCursor((current) => shiftCalendarMonth(current, locale, 1))}>
          {t('next')}
        </button>
      </div>
      <div className="date-calendar-week">
        {weekdays.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="date-calendar-grid">
        {cells.map((cell) => (
          <button
            key={cell.iso}
            type="button"
            className={`date-calendar-day${cell.inMonth ? '' : ' is-outside'}${cell.iso === (value || today) ? ' is-selected' : ''}${cell.iso === today ? ' is-today' : ''}`}
            onClick={() => {
              onPick(cell.iso);
              onClose();
            }}
          >
            {formatNumber(cell.day)}
          </button>
        ))}
      </div>
      <div className="date-calendar-foot">
        <button
          className="btn"
          type="button"
          onClick={() => {
            onPick(today);
            onClose();
          }}
        >
          {t('today')}
        </button>
        <button className="btn" type="button" onClick={onClose}>
          {t('dismiss')}
        </button>
      </div>
    </div>
  );
}

export function DateInput({
  id,
  name,
  value,
  defaultValue,
  required,
  optional,
  onChange,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  required?: boolean;
  optional?: boolean;
  onChange?: DateChange;
}) {
  const { locale, t, formatDate } = useI18n();
  const today = todayIso();
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const controlled = value !== undefined;
  const fallback = defaultValue || (optional ? '' : today);
  const [internal, setInternal] = useState(fallback);
  const iso = (controlled ? value : internal) ?? '';
  const formatted = iso ? formatDate(iso) : '';
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? formatted;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const commit = (next: string) => {
    if (!controlled) setInternal(next);
    setDraft(null);
    emitChange(onChange, next);
  };

  return (
    <div className="date-field" ref={rootRef}>
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      <input
        id={fieldId}
        className="field date-field-input"
        value={text}
        placeholder={formatDate(today)}
        required={required}
        inputMode="numeric"
        autoComplete="off"
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          const parsed = parseDateInput(next, locale);
          if (parsed) commit(parsed);
          if (!next && optional) commit('');
        }}
        onBlur={() => {
          const parsed = parseDateInput(text, locale);
          if (parsed) {
            commit(parsed);
            return;
          }
          setDraft(null);
        }}
      />
      <button
        className="date-field-toggle"
        type="button"
        aria-label={t('openCalendar')}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <CalendarDays size={16} strokeWidth={1.75} />
      </button>
      {optional && iso ? (
        <button className="date-field-clear" type="button" onClick={() => commit('')}>
          {t('clearDate')}
        </button>
      ) : null}
      {open ? <DateCalendar value={iso || today} onPick={commit} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export function DateTimeInput({
  id,
  name,
  defaultValue,
  required,
}: {
  id?: string;
  name?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  const { t } = useI18n();
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const initial = defaultValue || nowLocalInput();
  const [iso, setIso] = useState(initial);
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16) || '00:00';

  return (
    <div className="date-time-field">
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      <DateInput
        id={fieldId}
        value={date}
        required={required}
        onChange={(event) => setIso(`${event.target.value || date}T${time}`)}
      />
      <input
        className="field date-time-clock"
        type="time"
        value={time}
        aria-label={t('time')}
        required={required}
        onChange={(event) => setIso(`${date}T${event.target.value || '00:00'}`)}
      />
    </div>
  );
}
