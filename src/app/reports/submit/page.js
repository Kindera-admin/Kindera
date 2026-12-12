import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import SubmitForm from './SubmitForm';

import { FORM_WIDTH } from '@/components/PageHeader';
export default async function SubmitReportPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  // Convert user to a plain object
  const plainUser = JSON.parse(JSON.stringify(user));

  return (
    <div className={FORM_WIDTH}>
      <SubmitForm user={plainUser} />
    </div>
  );
}