'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { updateContactDetails } from '@/app/actions';

// Mobile for everyone; the representing contact person for NGOs and company SPOCs;
// employer for volunteers. Admins see all of it on Manage Users.
export default function ContactDetailsCard({ user }) {
  const representsOrg = user.role === 'ngo' || user.role === 'org_spoc';
  const orgWord = user.role === 'ngo' ? 'NGO' : 'company';
  const [form, setForm] = useState({
    mobile: user.mobile || '',
    contactPersonName: user.contactPersonName || '',
    contactPersonPhone: user.contactPersonPhone || '',
    employerName: user.employerName || '',
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateContactDetails(form);
    setSaving(false);
    if (res.success) toast.success('Contact details saved');
    else toast.error(res.message || 'Could not save your contact details');
  };

  return (
    <Card className="shadow-sm mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Phone className="w-5 h-5 text-brand-accent" aria-hidden="true" /> Contact details
        </CardTitle>
        <CardDescription>
          {representsOrg
            ? `How Kindera reaches you, and who represents your ${orgWord}.`
            : 'How Kindera can reach you.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mobile">Mobile number</Label>
            <Input id="mobile" type="tel" autoComplete="tel" inputMode="tel" maxLength={20}
              value={form.mobile} onChange={set('mobile')} placeholder="+91 98000 00000" />
          </div>
          {representsOrg && (
            <>
              <div className="space-y-2">
                <Label htmlFor="contactPersonName">Contact person</Label>
                <Input id="contactPersonName" autoComplete="name" maxLength={100}
                  value={form.contactPersonName} onChange={set('contactPersonName')}
                  placeholder={`Who represents your ${orgWord}`} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPersonPhone">Contact person&apos;s phone</Label>
                <Input id="contactPersonPhone" type="tel" inputMode="tel" maxLength={20}
                  value={form.contactPersonPhone} onChange={set('contactPersonPhone')} placeholder="+91 98000 00000" />
              </div>
            </>
          )}
          {user.role === 'volunteer' && (
            <div className="space-y-2">
              <Label htmlFor="employerName">Employer <span className="font-normal text-gray-500">(optional)</span></Label>
              <Input id="employerName" autoComplete="organization" maxLength={100}
                value={form.employerName} onChange={set('employerName')} placeholder="Where you work" />
            </div>
          )}
          <Button type="submit" disabled={saving} className="w-full h-11 bg-brand hover:bg-brand-strong">
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />}
            Save Contact Details
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
