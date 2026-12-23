import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { canUseReports } from '@/lib/reports';
import SubmitForm from './SubmitForm';

import { FORM_WIDTH } from '@/components/PageHeader';
export default async function SubmitReportPage() {
  const user = await getCurrentUser();

  if (!user) {
    await redirectToLogin();
  }
  if (!canUseReports(user)) redirect('/dashboard');

  // Convert user to a plain object
  const plainUser = JSON.parse(JSON.stringify(user));

  return (
    <div className={FORM_WIDTH}>
      <SubmitForm user={plainUser} />
    </div>
  );
}