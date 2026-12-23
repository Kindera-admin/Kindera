import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';

// Sends people whose home is another page there before anything is drawn. A layout sits
// above loading.js; the same redirect inside page.js would arrive after the skeleton,
// which now and then crashed the page (React error 310).
export default async function DashboardHomeLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();

  // Bulk-made accounts stay to enter their real name first (page.js shows the form).
  if (!user.requiresNameUpdate) {
    // Kindera staff work from the admin area; members and volunteers from their impact page.
    if (user.role === 'admin' || user.role === 'employee') redirect('/admin');
    if (user.role === 'org_member' || user.role === 'volunteer') redirect('/dashboard/my-impact');
  }

  return children;
}
