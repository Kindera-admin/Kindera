import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getOrgMembers, getOrgStats } from '@/app/actions';
import { getCompanyName } from '@/lib/company';
import TeamClient from './TeamClient';

export default async function TeamPage() {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  if (user.role !== 'org_spoc' && user.role !== 'admin') redirect('/dashboard');

  const [membersResult, statsResult] = await Promise.all([
    getOrgMembers(user.companyId ? String(user.companyId) : null),
    getOrgStats(user.companyId ? String(user.companyId) : null),
  ]);
  const companyName = user.companyId ? await getCompanyName(user.companyId) : null;

  return (
    <div className="w-full">
      <TeamClient
        members={membersResult.members || []}
        stats={statsResult.stats || {}}
        orgName={companyName || 'Company'}
      />
    </div>
  );
}
