import { describe, it, expect } from 'vitest';
import { computeAgendaStates } from '../../ui/agendaState';

describe('computeAgendaStates', () => {
  it('returns empty array when items are empty', () => {
    expect(computeAgendaStates([])).toEqual([]);
    expect(computeAgendaStates(null)).toEqual([]);
  });

  it('marks items as upcoming when event is on another day', () => {
    const items = [{ title: 'Keynote', startTime: '10:00' }];
    const now = new Date('2026-11-10T10:30:00');
    const futureDate = new Date('2026-11-15T10:00:00');

    const result = computeAgendaStates(items, now, futureDate);
    expect(result[0].state).toBe('upcoming');
    expect(result[0].isNow).toBe(false);
  });

  it('identifies done, now, and next items correctly on event day', () => {
    const items = [
      { title: 'Morning Check-in', startTime: '09:00', endTime: '10:00' },
      { title: 'Keynote Speech', startTime: '10:00', endTime: '11:00' },
      { title: 'Workshop 1', startTime: '11:00', endTime: '12:00' },
      { title: 'Lunch Break', startTime: '12:00', endTime: '13:00' },
    ];
    // Time is 10:30 AM
    const now = new Date('2026-11-10T10:30:00');
    const today = new Date('2026-11-10T09:00:00');

    const result = computeAgendaStates(items, now, today);
    expect(result[0].state).toBe('done');
    expect(result[0].isDone).toBe(true);

    expect(result[1].state).toBe('now');
    expect(result[1].isNow).toBe(true);

    expect(result[2].state).toBe('next');
    expect(result[2].isNext).toBe(true);

    expect(result[3].state).toBe('upcoming');
    expect(result[3].isNow).toBe(false);
    expect(result[3].isNext).toBe(false);
  });
});

