import { describe, it, expect } from 'vitest';
import { attendanceOrder } from '@/lib/attendanceOrder';

describe('events to mark attendance for', () => {
  it('put the event that started last first, then older ones, then upcoming ones soonest first', () => {
    const now = new Date('2026-12-23T10:00:00Z');
    const events = ['2026-06-14', '2026-12-22', '2027-02-01', '2026-11-05', '2026-12-28'].map((date) => ({ date }));
    const before = JSON.stringify(events);
    expect(attendanceOrder(events, now).map((e) => e.date)).toEqual(['2026-12-22', '2026-11-05', '2026-06-14', '2026-12-28', '2027-02-01']);
    expect(JSON.stringify(events)).toBe(before);
  });
});
