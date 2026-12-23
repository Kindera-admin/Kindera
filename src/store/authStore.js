'use client';

import { create } from 'zustand';

// Who the menus show as signed in. The sign-in cookie is the only record of a session:
// SessionUser reads it and puts the answer here on every page load. Do not
// keep a copy in browser storage, where it can outlive the cookie or vanish before it.
const useAuthStore = create((set, get) => ({
  user: undefined, // undefined until the server has answered, null when nobody is signed in
  setUser: (user) => set({ user }),
  clearAuth: () => set({ user: null }),
  isAuthenticated: () => !!get().user,
}));

export default useAuthStore;
