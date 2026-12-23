import { describe, it, expect } from 'vitest';
import { activeHref } from '@/lib/activeLink';

const ADMIN = ['/admin', '/admin/events', '/admin/users', '/messages', '/admin/companies', '/admin/corporate', '/admin/ngo-partners'];
const SPOC = ['/dashboard', '/dashboard/team', '/events', '/messages', '/ngo-partners', '/dashboard/my-ngos'];
const EMPLOYEE = ['/admin', '/admin/ngo-partners', '/messages'];

describe('which menu link is lit', () => {
  it('is the link itself, or the longest one that contains the page', () => {
    expect(activeHref(ADMIN, '/admin')).toBe('/admin');
    expect(activeHref(ADMIN, '/admin/events')).toBe('/admin/events');
    expect(activeHref(SPOC, '/events/123/register')).toBe('/events');
  });
  it('is the section a page belongs to when its address says otherwise', () => {
    expect(activeHref(SPOC, '/dashboard/attendance/123')).toBe('/events');
    expect(activeHref(ADMIN, '/dashboard/attendance')).toBe('/admin/events');
    expect(activeHref(ADMIN, '/events/create')).toBe('/admin/events');
    expect(activeHref(ADMIN, '/admin/register')).toBe('/admin/users');
    expect(activeHref(ADMIN, '/dashboard/team/generate')).toBe('/admin/corporate');
    expect(activeHref(ADMIN, '/admin/ngo-documents')).toBe('/admin/ngo-partners');
    expect(activeHref(ADMIN, '/admin/directory')).toBe('/admin/ngo-partners');
  });
  it('falls back to the dashboard when the menu has no such section', () => {
    expect(activeHref(EMPLOYEE, '/admin/register')).toBe('/admin');
    expect(activeHref(SPOC, '/dashboard/events-history')).toBe('/dashboard');
    expect(activeHref(SPOC, '/dashboard/team/generate')).toBe('/dashboard/team');
  });
  it('is nothing on a page outside the menu', () => {
    expect(activeHref(ADMIN, '/settings')).toBeUndefined();
  });
});
