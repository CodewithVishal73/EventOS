import { describe, it, expect } from 'vitest';
import { computeAgendaStates } from './agendaState.js';

describe('computeAgendaStates', () => {
  const items = [
    { time: '09:00', endTime: '10:00', title: 'Doors open' },
    { time: '10:00', endTime: '10:30', title: 'Kick-off' },
    { time: '10:30', endTime: '12:00', title: 'Build starts' },
    { time: '12:00', endTime: '13:00', title: 'Lunch' },
  ];

  it('returns normal items with status null when event is not today', () => {
    const today = new Date('2026-11-13T10:15:00');
    const futureDate = '2026-11-20';
    const result = computeAgendaStates(items, today, futureDate);
    expect(result.every(r => r.status === null)).toBe(true);
  });

  it('marks past, now and next correctly when event is today', () => {
    // Current time: 10:15 (during Kick-off 10:00 - 10:30)
    const today = new Date('2026-11-13T10:15:00');
    const eventDate = '2026-11-13';
    const result = computeAgendaStates(items, today, eventDate);

    expect(result[0].status).toBe('past'); // Doors open 09:00 - 10:00
    expect(result[1].status).toBe('now');  // Kick-off 10:00 - 10:30
    expect(result[2].status).toBe('next'); // Build starts 10:30 - 12:00
    expect(result[3].status).toBe(null);  // Lunch 12:00 - 13:00
  });

  it('identifies next when before any session has started', () => {
    const morning = new Date('2026-11-13T08:30:00');
    const eventDate = '2026-11-13';
    const result = computeAgendaStates(items, morning, eventDate);

    expect(result[0].status).toBe('next'); // Doors open is next
    expect(result[1].status).toBe(null);
  });

  it('marks all as past when event day is completed', () => {
    const evening = new Date('2026-11-13T18:00:00');
    const eventDate = '2026-11-13';
    const result = computeAgendaStates(items, evening, eventDate);

    expect(result.every(r => r.status === 'past')).toBe(true);
  });
});

