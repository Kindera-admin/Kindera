'use client';

import { useEffect } from 'react';
import useAuthStore from '@/store/authStore';

export default function SessionSync({ user }) {
  const setUser = useAuthStore((state) => state.setUser);
  const name = user?.name;
  const role = user?.role;
  const picture = user?.picture;
  useEffect(() => setUser(role ? { name, role, picture } : null), [name, role, picture, setUser]);
  // Earlier versions kept the session token here; do not leave it behind.
  useEffect(() => { try { localStorage.removeItem('auth-storage'); } catch {} }, []);
  return null;
}
