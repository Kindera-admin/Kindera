'use client';

import { useEffect, useId, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { renameCompany, updateCompanyLogo } from '@/app/actions/companies';
import PictureField, { NO_CHANGE } from '@/components/PictureField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { uploadFile } from '@/lib/uploadFile';

export default function EditCompanyDialog({ company, onClose }) {
  const [name, setName] = useState(company.name);
  const [picture, setPicture] = useState(NO_CHANGE);
  const [saving, setSaving] = useState(false);
  const titleId = useId();
  const close = () => !saving && onClose();
  const panelRef = useDialogA11y(true, close);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const renamed = name.trim() !== company.name;
  const changed = renamed || picture.file || picture.removed;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (renamed) {
        const res = await renameCompany(company._id, name);
        if (!res.success) throw new Error(res.message);
      }
      if (picture.file || picture.removed) {
        const url = picture.file ? await uploadFile(picture.file, 'kindera/organization-logos') : '';
        const res = await updateCompanyLogo(url, company._id);
        if (!res.success) throw new Error(res.message);
      }
      toast.success(`${name.trim()} updated`);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative z-10 max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-white shadow-xl outline-none">
        <form onSubmit={handleSubmit}>
          <div className="space-y-5 p-6">
            <div>
              <h2 id={titleId} className="text-lg font-bold text-gray-900">Edit company</h2>
              <p className="mt-1 text-sm text-gray-600">The name and picture change everywhere this company appears.</p>
            </div>
            <PictureField id="company-picture" label="Picture" name={name} current={company.logoUrl} value={picture} onChange={setPicture} disabled={saving} />
            <div className="space-y-1">
              <Label htmlFor="company-name">Company name</Label>
              <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} disabled={saving} required />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-gray-100 bg-gray-50/80 px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="bg-white">Cancel</Button>
            <Button type="submit" disabled={saving || !changed || name.trim().length < 2}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{saving ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
