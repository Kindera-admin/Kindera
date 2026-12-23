import { getCurrentUser } from '@/lib/auth';
import { menuUser } from '@/lib/menuUser';
import { menuPicture } from '@/lib/pictures';
import SessionSync from '@/components/SessionSync';

// Tells the menus who is signed in, from the sign-in cookie. The root layout renders it
// inside Suspense and must not await it: an async root layout made the first load of a
// page fail to hydrate now and then (React error 418).
export default async function SessionUser() {
  const user = await getCurrentUser();
  // The menu matters more than the picture in it.
  const picture = await menuPicture(user).catch(() => '');
  return <SessionSync user={menuUser(user, picture)} />;
}
