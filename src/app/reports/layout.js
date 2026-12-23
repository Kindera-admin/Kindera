import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { canUseReports } from '@/lib/reports';

// Sends everyone else home before the loading screen is drawn. Each page checks again,
// because a page can be requested without its layout.
export default async function ReportsLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  if (!canUseReports(user)) redirect('/dashboard');
  return children;
}
