import { redirect } from 'next/navigation';
import { isValidObjectId } from 'mongoose';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getCompanyName } from '@/lib/company';
import { listCompanies } from '@/app/actions';
import ChooseCompany from './ChooseCompany';
import GenerateLoginsClient from './GenerateLoginsClient';

export default async function GenerateLoginsPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  if (user.role !== 'admin' && user.role !== 'org_spoc') redirect('/dashboard');

  // SPOCs: their own company. Admins: the company in the link, or they choose one here.
  // The query value comes from the URL, so a malformed one is treated as missing.
  const params = await searchParams;
  const requested = typeof params?.company === 'string' && isValidObjectId(params.company) ? params.company : null;
  const companyId = user.role === 'org_spoc' ? (user.companyId ? String(user.companyId) : null) : requested;
  const companyName = companyId ? await getCompanyName(companyId) : null;
  if (!companyName) {
    if (user.role !== 'admin') redirect('/dashboard');
    const { companies = [] } = await listCompanies();
    return <ChooseCompany companies={companies} />;
  }

  return (
    <GenerateLoginsClient role={user.role} companyId={companyId} companyName={companyName} />
  );
}
