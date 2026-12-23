'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml';
export const NO_CHANGE = { file: null, removed: false };

// The picture of a company or NGO in an edit form: how it looks now, a way to choose
// another and a way to remove it. `value` is { file, removed }; saving is up to the form.
export default function PictureField({ id, label, name, current, value, onChange, disabled }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!value.file) { setPreview(''); return; }
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file]);

  const shown = preview || (value.removed ? '' : current);

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label} <span className="text-xs text-gray-500">(optional)</span></Label>
      <div className="flex items-center gap-4">
        <Avatar name={name} src={shown} className="size-16 rounded-lg bg-brand text-xl text-white" />
        <div className="min-w-0 flex-1 space-y-2">
          {/* The key clears the browser's own "file chosen" text when the choice is undone. */}
          <Input key={value.file ? 'chosen' : 'empty'} id={id} type="file" accept={PICTURE_TYPES} disabled={disabled} onChange={(e) => { if (e.target.files[0]) onChange({ file: e.target.files[0], removed: false }); }} className="file:mr-4 file:rounded-full file:border-0 file:bg-emerald-50 file:px-4 file:py-1 file:text-sm file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100" />
          {value.file && <p className="truncate text-xs text-gray-500">{value.file.name}</p>}
          {shown && (
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange({ file: null, removed: !value.file && !!current })}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />{value.file ? 'Undo choice' : 'Remove picture'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
