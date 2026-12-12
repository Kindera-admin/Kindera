import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getMyImpact } from '@/app/actions';
import MyImpactClient from './MyImpactClient';

export default async function MyImpactPage() {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  // getMyImpact serves both; anyone else has no impact page of their own.
  if (user.role !== 'org_member' && user.role !== 'volunteer') redirect('/dashboard');

  const { events = [], stats = {} } = await getMyImpact();

  return (
    <>
      <MyImpactClient events={events} stats={stats} />
    </>
  );
}
