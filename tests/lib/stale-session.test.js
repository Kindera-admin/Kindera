import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';
import { middleware } from '@/middleware';
import { redirectToLogin } from '@/lib/auth';
import { authState } from '../helpers/auth';

// A signed-in cookie whose user no longer exists (deleted account, reset database)
// used to bounce forever: the page sent it to /login and the middleware, which only
// checks the signature, sent it straight back.

async function tokenFor(role) {
  const key = new TextEncoder().encode(process.env.JWT_SECRET);
  return new SignJWT({ userId: '000000000000000000000000', role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
}

function requestTo(path, token) {
  const req = new NextRequest(new URL(path, 'http://localhost:3000'));
  if (token) req.cookies.set('auth-token', token);
  return req;
}

async function redirectTarget(fn) {
  try {
    await fn();
  } catch (error) {
    // next/navigation's redirect() throws; its digest carries the target URL.
    return String(error.digest || '').split(';')[2];
  }
  throw new Error('expected a redirect');
}

describe('stale session', () => {
  beforeEach(() => {
    authState.token = null;
  });

  it('sends a page with a dead cookie to the expired-session login', async () => {
    authState.token = await tokenFor('admin');
    expect(await redirectTarget(() => redirectToLogin())).toBe('/login?session=expired');
  });

  it('sends an anonymous visitor to the plain login page', async () => {
    expect(await redirectTarget(() => redirectToLogin())).toBe('/login');
  });

  it('clears the cookie and shows login on the expired-session URL instead of bouncing', async () => {
    const res = await middleware(requestTo('/login?session=expired', await tokenFor('admin')));
    expect(res.headers.get('location')).toBeNull();
    const cleared = res.cookies.get('auth-token');
    expect(cleared?.value).toBe('');
    expect(cleared?.maxAge === 0 || (cleared?.expires && new Date(cleared.expires).getTime() <= Date.now())).toBe(true);
  });

  it('still sends a signed-in user who opens /login to their dashboard', async () => {
    const res = await middleware(requestTo('/login', await tokenFor('admin')));
    expect(new URL(res.headers.get('location')).pathname).toBe('/admin');
    const res2 = await middleware(requestTo('/login', await tokenFor('org_member')));
    expect(new URL(res2.headers.get('location')).pathname).toBe('/dashboard');
  });
});
