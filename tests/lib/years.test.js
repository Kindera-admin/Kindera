import { describe, it, expect } from 'vitest';
import { yearsSince } from '@/lib/years';

describe('year choices for exports', () => {
  it('start with the current year and go back to the first one', () => {
    expect(yearsSince(2023, new Date(2026, 5, 15))).toEqual([2026, 2025, 2024, 2023]);
  });
  it('gain the new year on 1 January without a code change', () => {
    expect(yearsSince(2023, new Date(2027, 0, 1))).toEqual([2027, 2026, 2025, 2024, 2023]);
  });
});
