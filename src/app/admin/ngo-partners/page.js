import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getAllNGOPartners } from '@/app/actions';
import { listCompanies } from '@/app/actions/companies';
import NGOPartnersClient from './NGOPartnersClient';

export default async function AdminNGOPartnersPage() {
  const user = await getCurrentUser();

  if (!user) await redirectToLogin();
  if (user.role !== 'admin' && user.role !== 'employee') redirect('/dashboard');

  const [{ partners = [] }, { companies = [] }] = await Promise.all([getAllNGOPartners(), listCompanies()]);

  return (
    <div className="p-6">
      <NGOPartnersClient initialPartners={partners} companies={companies} />
    </div>
  );
}
