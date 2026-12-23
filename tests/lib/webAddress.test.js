import { describe, it, expect } from 'vitest';
import { webAddress } from '@/lib/webAddress';

describe('webAddress', () => {
  it('turns a typed address into one that leaves this site', () => {
    expect(webAddress('www.example.org')).toBe('https://www.example.org');
    expect(webAddress(' httpbin.example.org ')).toBe('https://httpbin.example.org');
    expect(webAddress('http://example.org/a')).toBe('http://example.org/a');
    expect(webAddress('HTTPS://example.org')).toBe('HTTPS://example.org');
  });
});
