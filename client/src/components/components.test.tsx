import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { addDays, zonedToUtc, type ScheduleDay } from '@salon/shared';
import { booking, mockApi, renderApp } from '../test/utils.tsx';
import { BookingCard } from './BookingCard.tsx';
import { DaySchedule, timeRange } from './DaySchedule.tsx';
import { SlotPicker, WeekStrip } from './TimePicker.tsx';

const at = (date: string, time: string) => {
  const [h, m] = time.split(':').map(Number);
  return zonedToUtc(date, h * 60 + m).toISOString();
};

describe('WeekStrip', () => {
  const now = new Date(at('2026-12-01', '08:00'));

  it('går inte att bläddra bakåt förbi i dag', () => {
    render(<WeekStrip from="2026-12-01" days={[]} selected={null} onSelect={() => {}} onWeek={() => {}} now={now} />);
    expect(screen.getByRole('button', { name: 'Föregående vecka' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Nästa vecka' })).toBeEnabled();
  });

  it('går inte att bläddra längre än 30 dagar fram', () => {
    render(<WeekStrip from={addDays('2026-12-01', 28)} days={[]} selected={null} onSelect={() => {}} onWeek={() => {}} now={now} />);
    expect(screen.getByRole('button', { name: 'Nästa vecka' })).toBeDisabled();
  });

  it('bläddrar en vecka i taget, men aldrig till före i dag', async () => {
    const onWeek = vi.fn();
    render(<WeekStrip from="2026-12-04" days={[]} selected={null} onSelect={() => {}} onWeek={onWeek} now={now} />);
    await userEvent.click(screen.getByRole('button', { name: 'Föregående vecka' }));
    expect(onWeek).toHaveBeenCalledWith('2026-12-01');
    await userEvent.click(screen.getByRole('button', { name: 'Nästa vecka' }));
    expect(onWeek).toHaveBeenCalledWith('2026-12-11');
  });
});

describe('WeekStrip på stängda dagar', () => {
  it('skiljer på stängt och fullbokat', () => {
    const days = [
      { date: '2026-12-31', closed: true, slots: [] },
      { date: '2027-01-02', closed: false, slots: [] },
    ];
    render(<WeekStrip from="2026-12-31" days={days} selected={null} onSelect={() => {}} onWeek={() => {}} now={new Date(at('2026-12-31', '08:00'))} />);
    expect(screen.getByRole('button', { name: /Stängt/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Fullt/ })).toBeDisabled();
  });
});

describe('SlotPicker', () => {
  it('grupperar tiderna i förmiddag, eftermiddag och kväll', () => {
    const slot = (time: string) => ({ startsAt: at('2026-12-01', time), time, stylistIds: ['a'] });
    render(<SlotPicker slots={['09:00', '11:45', '13:00', '17:30'].map(slot)} onSelect={() => {}} />);

    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings).toEqual(['Förmiddag', 'Eftermiddag', 'Kväll']);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['09:00', '11:45', '13:00', '17:30']);
  });
});

describe('BookingCard', () => {
  const future = { startsAt: new Date(Date.now() + 86_400_000).toISOString(), endsAt: new Date(Date.now() + 88_200_000).toISOString() };

  it('frågar innan den avbokar', async () => {
    const { calls } = mockApi({ 'POST /bookings/b1/cancel': booking({ status: 'CANCELLED' }) });
    renderApp(<BookingCard booking={booking(future)} />);

    await userEvent.click(screen.getByRole('button', { name: 'Avboka' }));
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Ja, avboka' }));
    expect(calls).toEqual([{ method: 'POST', path: '/bookings/b1/cancel', body: {} }]);
  });

  it('kan ångra sig', async () => {
    renderApp(<BookingCard booking={booking(future)} />);
    await userEvent.click(screen.getByRole('button', { name: 'Avboka' }));
    await userEvent.click(screen.getByRole('button', { name: 'Nej' }));
    expect(screen.getByRole('button', { name: 'Avboka' })).toBeInTheDocument();
  });

  it('förklarar varför det inte går att avboka nära inpå', () => {
    renderApp(<BookingCard booking={booking({ ...future, canCancel: false })} />);
    expect(screen.queryByRole('button', { name: 'Avboka' })).not.toBeInTheDocument();
    expect(screen.getByText(/Ring oss för att avboka/)).toBeInTheDocument();
  });

  it('visar avbokade tider utan knappar', () => {
    renderApp(<BookingCard booking={booking({ ...future, status: 'CANCELLED', canCancel: false })} />);
    expect(screen.getByText('Avbokad')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('DaySchedule', () => {
  const date = '2026-12-01';
  const day: ScheduleDay = {
    date,
    stylists: [
      { id: 'sty-anna', name: 'Anna Ek', hours: [{ weekday: 2, startMin: 9 * 60 + 30, endMin: 17 * 60 }], timeOff: [] },
      {
        id: 'sty-bo',
        name: 'Bo Berg',
        hours: [{ weekday: 2, startMin: 10 * 60, endMin: 18 * 60 + 15 }],
        timeOff: [{ id: 't1', startsAt: at(date, '12:00'), endsAt: at(date, '13:00'), reason: 'Tandläkare' }],
      },
    ],
    bookings: [
      booking({ id: 'b1', startsAt: at(date, '10:00'), endsAt: at(date, '11:00'), customer: { id: 'c', name: 'Cia', email: 'c@t.se', phone: null } }),
      booking({ id: 'b2', startsAt: at(date, '14:00'), endsAt: at(date, '14:30'), stylist: { id: 'sty-bo', name: 'Bo Berg' } }),
    ],
  };

  it('visar hela timmar från första passet till sista', () => {
    expect(timeRange(day)).toEqual([9 * 60, 19 * 60]);
  });

  it('placerar bokningarna i rätt kolumn och på rätt höjd', () => {
    render(<DaySchedule day={day} selectedId={null} onSelect={() => {}} now={new Date('2026-11-01')} />);

    const anna = screen.getByRole('list', { name: 'Schema för Anna Ek' });
    const cia = screen.getByRole('button', { name: 'Cia Klippning 10:00–11:00' });
    expect(anna).toContainElement(cia);
    // 1 timme efter 09:00 och 60 minuter lång, med 1,6 pixlar per minut.
    expect(cia.closest('li')).toHaveStyle({ top: '96px', height: '94px' });
    expect(screen.getByTitle('Tandläkare')).toBeInTheDocument();
  });

  it('visar kundens namn även på korta bokningar', () => {
    const short = booking({ id: 'b3', startsAt: at(date, '15:00'), endsAt: at(date, '15:20') });
    render(<DaySchedule day={{ ...day, bookings: [short] }} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /15:00–15:20/ })).toHaveTextContent('Kim Kund');
  });

  it('säger till när en bokning väljs', async () => {
    const onSelect = vi.fn();
    render(<DaySchedule day={day} selectedId={null} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /14:00–14:30/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'b2' }));
  });
});
