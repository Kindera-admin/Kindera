// The part of the signed-in user that the menus need in the browser: nothing private.
export function menuUser(user, picture = '') {
  return user ? { name: user.name, role: user.role, picture } : null;
}
