import { ArrowLeft, Building2, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import PageHeader, { PAGE_WIDTH } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';

// Logins always belong to a company, so an admin who arrives without one picks it here.
export default function ChooseCompany({ companies }) {
  return (
    <div className={PAGE_WIDTH}>
      <Link href="/admin/corporate" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 transition-colors hover:text-gray-900">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to Corporate Overview
      </Link>
      <PageHeader title="Generate Logins" description="Which company are these logins for?" />
      {companies.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white px-6 py-16 text-center text-gray-500 shadow-sm">
          <Building2 className="mx-auto mb-3 h-10 w-10 text-gray-300" aria-hidden="true" />
          <p className="mb-4">No companies yet. Add the company first, then generate logins for its team.</p>
          <Button asChild><Link href="/admin/companies">Add a company</Link></Button>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {companies.map((c) => (
            <li key={c._id}>
              <Link href={`/dashboard/team/generate?company=${c._id}`} className="flex h-full items-center gap-3 rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm transition-shadow hover:shadow-md">
                <Avatar name={c.name} src={c.logoUrl} className="size-10 rounded-lg bg-brand text-sm text-white" />
                <span className="min-w-0 flex-1 font-semibold text-gray-900 [overflow-wrap:anywhere]">{c.name}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
