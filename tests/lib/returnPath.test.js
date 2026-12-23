import { describe, it, expect } from 'vitest';
import { safeReturnPath } from '@/lib/returnPath';

describe('where login sends you afterwards', () => {
  it('goes back to the page you came from, query included', () => {
    expect(safeReturnPath('/events/64b7f0f0f0f0f0f0f0f0f0f0/register')).toBe('/events/64b7f0f0f0f0f0f0f0f0f0f0/register');
    expect(safeReturnPath('/reports?month=2026-11')).toBe('/reports?month=2026-11');
  });
  it('never leaves this site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '/\n/evil.example', 'javascript:alert(1)', 'events', '', null, undefined]) {
      expect(safeReturnPath(bad)).toBeNull();
    }
  });
});
