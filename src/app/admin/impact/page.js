import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getAdminImpactStats } from '@/app/actions';
import ImpactDashboardClient from './ImpactDashboardClient';

export const dynamic = 'force-dynamic';

export default async function AdminImpactPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  if (user.role !== 'admin') redirect('/dashboard');

  const params = await searchParams;
  const year = params?.year || new Date().getFullYear();
  const { stats = {}, success } = await getAdminImpactStats(year);

  return (
    <ImpactDashboardClient stats={stats} selectedYear={year} />
  );
}
