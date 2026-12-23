import { describe, it, expect } from 'vitest';
import { menuUser } from '@/lib/menuUser';
import { getCurrentUser } from '@/lib/auth';
import useAuthStore from '@/store/authStore';
import { actAs, authState } from '../helpers/auth.js';
import { makeUser } from '../helpers/factories.js';

describe('who the menu and Login button think you are', () => {
  it('comes from the sign-in cookie, and carries only a name, role and picture to the browser', async () => {
    await actAs(await makeUser('volunteer', { name: 'Asha', email: 'asha@example.com' }));
    expect(menuUser(await getCurrentUser(), 'logo.png')).toEqual({ name: 'Asha', role: 'volunteer', picture: 'logo.png' });
  });

  it('is nobody without a cookie, or with one the server does not accept', async () => {
    await actAs(null);
    expect(menuUser(await getCurrentUser())).toBeNull();
    authState.token = 'not-a-real-token';
    expect(menuUser(await getCurrentUser())).toBeNull();
  });

  it('is signed in as soon as the server names a user, and signed out when it names none', () => {
    useAuthStore.getState().setUser({ name: 'Asha', role: 'volunteer' });
    expect(useAuthStore.getState().isAuthenticated()).toBe(true);
    useAuthStore.getState().setUser(null);
    expect(useAuthStore.getState().isAuthenticated()).toBe(false);
  });
});
