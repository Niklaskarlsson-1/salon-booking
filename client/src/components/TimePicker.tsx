import { addDays, BOOKING_RULES, parseMinutes, todayIn, type DayAvailability, type Slot } from '@salon/shared';
import { dayOfMonth, formatDate, formatWeekdayShort } from '../lib/format.ts';

interface WeekStripProps {
  from: string;
  days: DayAvailability[] | undefined;
  selected: string | null;
  onSelect: (date: string) => void;
  onWeek: (from: string) => void;
  now?: Date;
}

/** En vecka i taget, med antal lediga tider per dag. Dagar utan tider går inte att välja. */
export function WeekStrip({ from, days, selected, onSelect, onWeek, now = new Date() }: WeekStripProps) {
  const today = todayIn(now);
  const lastBookable = addDays(today, BOOKING_RULES.horizonDays);
  const canGoBack = from > today;
  const canGoForward = addDays(from, 7) <= lastBookable;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));

  return (
    <div className="week">
      <div className="week-nav">
        <button className="icon-button" onClick={() => onWeek(addDays(from, -7) < today ? today : addDays(from, -7))} disabled={!canGoBack} aria-label="Föregående vecka">
          ‹
        </button>
        <span className="week-label">
          {formatDate(from)} – {formatDate(addDays(from, 6)).replace(/^\S+ /, '')}
        </span>
        <button className="icon-button" onClick={() => onWeek(addDays(from, 7))} disabled={!canGoForward} aria-label="Nästa vecka">
          ›
        </button>
      </div>
      <div className="week-days" role="radiogroup" aria-label="Välj dag">
        {dates.map((date) => {
          const count = days?.find((d) => d.date === date)?.slots.length;
          const loading = count === undefined;
          return (
            <button
              key={date}
              role="radio"
              aria-checked={selected === date}
              aria-label={`${formatDate(date)}, ${loading ? 'laddar' : count ? `${count} lediga tider` : 'inga lediga tider'}`}
              className={`day${selected === date ? ' selected' : ''}`}
              disabled={!count}
              onClick={() => onSelect(date)}
            >
              <span className="day-name">{formatWeekdayShort(date)}</span>
              <span className="day-number">{dayOfMonth(date)}</span>
              <span className="day-count">{loading ? '…' : count ? `${count} tider` : 'Fullt'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PERIODS = [
  { label: 'Förmiddag', until: 12 * 60 },
  { label: 'Eftermiddag', until: 17 * 60 },
  { label: 'Kväll', until: 24 * 60 },
];

/** Lediga tider en dag, grupperade i förmiddag, eftermiddag och kväll. */
export function SlotPicker({ slots, onSelect }: { slots: Slot[]; onSelect: (slot: Slot) => void }) {
  let start = 0;
  return (
    <div className="slots">
      {PERIODS.map((period) => {
        const group = slots.filter((s) => {
          const m = parseMinutes(s.time)!;
          return m >= start && m < period.until;
        });
        start = period.until;
        if (group.length === 0) return null;
        return (
          <div key={period.label} className="slot-group">
            <h3 className="slot-heading">{period.label}</h3>
            <div className="slot-grid">
              {group.map((s) => (
                <button key={s.startsAt} className="slot" onClick={() => onSelect(s)}>
                  {s.time}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
