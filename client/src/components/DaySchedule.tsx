import { formatMinutes, toZoned, type Booking, type ScheduleDay } from '@salon/shared';

/** Så högt att även den kortaste behandlingen, 20 minuter, får plats med kundens namn. */
const PX_PER_MIN = 1.6;
/** Från den här längden ryms även behandlingen, på en egen rad. */
const TWO_LINES_MIN = 30;

const localMinutes = (iso: string, date: string) => {
  const z = toZoned(new Date(iso));
  // Ledighet som börjar en tidigare dag eller slutar en senare dag kapas vid dygnsgränsen.
  if (z.date < date) return 0;
  if (z.date > date) return 24 * 60;
  return z.minutes;
};

/** Visningsfönster: från första arbetspasset eller bokningen till sista, i hela timmar. */
export function timeRange(day: ScheduleDay): [number, number] {
  const starts = [
    ...day.stylists.flatMap((s) => s.hours.map((h) => h.startMin)),
    ...day.bookings.map((b) => localMinutes(b.startsAt, day.date)),
  ];
  const ends = [...day.stylists.flatMap((s) => s.hours.map((h) => h.endMin)), ...day.bookings.map((b) => localMinutes(b.endsAt, day.date))];
  if (starts.length === 0) return [9 * 60, 17 * 60];
  return [Math.floor(Math.min(...starts) / 60) * 60, Math.ceil(Math.max(...ends) / 60) * 60];
}

interface DayScheduleProps {
  day: ScheduleDay;
  selectedId: string | null;
  onSelect: (booking: Booking) => void;
  now?: Date;
}

/**
 * Dagens schema som en tidslinje med en kolumn per frisör. Arbetstid är ljus,
 * övrig tid grå, ledighet randig och bokningar visas som block.
 */
export function DaySchedule({ day, selectedId, onSelect, now = new Date() }: DayScheduleProps) {
  const [start, end] = timeRange(day);
  const top = (m: number) => (Math.max(start, Math.min(end, m)) - start) * PX_PER_MIN;
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const nowZ = toZoned(now);
  const showNow = nowZ.date === day.date && nowZ.minutes >= start && nowZ.minutes <= end;
  const height = (end - start) * PX_PER_MIN;

  return (
    <div className="schedule" style={{ gridTemplateColumns: `3rem repeat(${day.stylists.length}, minmax(4.5rem, 1fr))` }}>
      <div className="schedule-corner" />
      {day.stylists.map((s) => (
        <div key={s.id} className="schedule-head">
          {s.name}
        </div>
      ))}

      <div className="schedule-axis" style={{ height }}>
        {hours.map((m) => (
          <span key={m} className="schedule-hour" style={{ top: top(m) }}>
            {formatMinutes(m)}
          </span>
        ))}
      </div>

      {day.stylists.map((s) => {
        const bookings = day.bookings.filter((b) => b.stylist.id === s.id);
        return (
          <div key={s.id} className="schedule-col" style={{ height }}>
            {hours.map((m) => (
              <div key={m} className="schedule-line" style={{ top: top(m) }} />
            ))}
            {s.hours.map((h) => (
              <div key={h.startMin} className="schedule-shift" style={{ top: top(h.startMin), height: top(h.endMin) - top(h.startMin) }} />
            ))}
            {s.timeOff.map((t) => {
              const a = localMinutes(t.startsAt, day.date);
              const b = localMinutes(t.endsAt, day.date);
              return (
                <div key={t.id} className="schedule-off" style={{ top: top(a), height: top(b) - top(a) }} title={t.reason || 'Ledig'}>
                  <span>{t.reason || 'Ledig'}</span>
                </div>
              );
            })}
            <ul aria-label={`Schema för ${s.name}`}>
              {bookings.map((b) => {
                const a = localMinutes(b.startsAt, day.date);
                const z = localMinutes(b.endsAt, day.date);
                return (
                  <li key={b.id} style={{ top: top(a), height: top(z) - top(a) - 2 }}>
                    <button
                      className="schedule-booking"
                      aria-pressed={selectedId === b.id}
                      onClick={() => onSelect(b)}
                    >
                      <strong>{b.customer.name}</strong>{' '}
                      <span className={z - a < TWO_LINES_MIN ? 'visually-hidden' : undefined}>{b.service.name}</span>{' '}
                      <span className="visually-hidden">
                        {formatMinutes(a)}–{formatMinutes(z)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {showNow && <div className="schedule-now" style={{ top: top(nowZ.minutes) }} aria-hidden />}
          </div>
        );
      })}
    </div>
  );
}
