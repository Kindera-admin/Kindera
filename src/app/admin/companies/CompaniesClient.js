'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Building2, Loader2, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Avatar from '@/components/Avatar';
import ConfirmModal from '@/components/ConfirmModal';
import { createCompany, archiveCompany, restoreCompany } from '@/app/actions/companies';
import EditCompanyDialog from './EditCompanyDialog';

import { PageTitle, PAGE_HEADER_ROW, PAGE_WIDTH } from '@/components/PageHeader';
export default function CompaniesClient({ companies }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(null);

  const editing = companies.find((c) => c._id === editingId);
  const visible = companies.filter((c) => showArchived || c.status === 'active');

  const act = (fn, successMessage, after) => startTransition(async () => {
    const res = await fn();
    if (res.success) {
      toast.success(successMessage);
      after?.();
      router.refresh();
    } else {
      toast.error(res.message);
    }
  });

  const handleCreate = (e) => {
    e.preventDefault();
    act(() => createCompany(newName), `${newName.trim()} added`, () => setNewName(''));
  };

  return (
    <div className={`${PAGE_WIDTH} space-y-6`}>
      <div className={PAGE_HEADER_ROW}>
        <PageTitle title="Companies" description="Corporate clients. SPOCs and employees are attached to one of these." />
        <label className="inline-flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
          Show archived
        </label>
      </div>

      <form onSubmit={handleCreate} className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row">
        <label htmlFor="new-company" className="sr-only">New company name</label>
        <Input id="new-company" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New company name, e.g. Tata Consultancy Services" className="flex-1" />
        <Button type="submit" disabled={isPending || newName.trim().length < 2}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          Add company
        </Button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-6 py-3">Company</th>
              <th className="px-6 py-3 text-right">SPOCs</th>
              <th className="px-6 py-3 text-right">Employees</th>
              <th className="px-6 py-3 text-right">Hours</th>
              <th className="px-6 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-16 text-center text-gray-500">
                  <Building2 className="mx-auto mb-3 h-10 w-10 text-gray-300" aria-hidden="true" />
                  No companies yet. Add your first corporate client above.
                </td>
              </tr>
            )}
            {visible.map((c) => (
              <tr key={c._id} className={`border-t border-gray-50 ${c.status === 'archived' ? 'opacity-60' : ''}`}>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} src={c.logoUrl} className="size-9 rounded-lg bg-brand text-xs text-white" />
                    <div>
                      <p className="font-medium text-gray-900">{c.name}</p>
                      {c.status === 'archived' && <p className="text-xs text-gray-500">Archived</p>}
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 text-right tabular-nums">{c.spocCount}</td>
                <td className="px-6 py-4 text-right tabular-nums">{c.memberCount}</td>
                <td className="px-6 py-4 text-right font-semibold text-brand tabular-nums">{c.volunteerHours.toLocaleString()}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center justify-end gap-2">
                    <Button variant="outline" className="hit-target gap-2" aria-label={`Edit ${c.name}`} onClick={() => setEditingId(c._id)}>
                      <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
                    </Button>
                    {c.status === 'active' ? (
                      <Button variant="outline" size="icon" className="hit-target" aria-label={`Archive ${c.name}`} disabled={isPending} onClick={() => setConfirmArchive({ id: c._id, name: c.name })}>
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button variant="outline" size="icon" className="hit-target" aria-label={`Restore ${c.name}`} disabled={isPending} onClick={() => act(() => restoreCompany(c._id), `${c.name} restored`)}>
                        <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <EditCompanyDialog key={editing._id} company={editing} onClose={() => setEditingId(null)} />}

      <ConfirmModal
        isOpen={!!confirmArchive}
        onClose={() => !isPending && setConfirmArchive(null)}
        onConfirm={() => act(
          () => archiveCompany(confirmArchive.id),
          `${confirmArchive.name} archived`,
          () => setConfirmArchive(null),
        )}
        title="Archive company"
        message={`Archive "${confirmArchive?.name}"? It will disappear from company pickers, the corporate overview and new logins. Its SPOCs keep their accounts, and you can restore it later.`}
        confirmText="Archive company"
        confirmPhrase={confirmArchive?.name || ''}
        isLoading={isPending}
      />
    </div>
  );
}
