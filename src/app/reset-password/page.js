'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import LoginLink from '@/components/LoginLink';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resetPassword } from '@/app/actions/email-auth';

function ResetForm() {
  const token = useSearchParams().get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const res = await resetPassword(token, password, confirm);
    if (res.success) setDone(true);
    else setError(res.message);
    setSaving(false);
  };

  if (!token) {
    return (
      <CardContent className="px-4 sm:px-6 pb-6 text-sm">
        This link is incomplete. <Link href="/forgot-password" className="text-primary font-medium hover:underline">Request a new one</Link>.
      </CardContent>
    );
  }

  if (done) {
    return (
      <CardContent className="px-4 sm:px-6 pb-6">
        <div role="status" className="flex items-start gap-3 rounded-lg bg-green-50 p-4 text-sm text-green-800">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <p>Your password has been changed.</p>
        </div>
        <Button asChild className="w-full mt-4">
          <LoginLink>Go to login</LoginLink>
        </Button>
      </CardContent>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <CardContent className="space-y-4 px-4 sm:px-6">
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">At least 8 characters.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required
            value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}{' '}
            {error.includes('link') && <Link href="/forgot-password" className="font-medium underline">Request a new link</Link>}
          </p>
        )}
      </CardContent>
      <CardFooter className="px-4 sm:px-6 pt-2 pb-6">
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Saving…' : 'Set new password'}
        </Button>
      </CardFooter>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center pb-2 pt-6">
          <CardTitle as="h1" className="text-xl sm:text-2xl">Choose a new password</CardTitle>
          <CardDescription>For your Kindera account.</CardDescription>
        </CardHeader>
        <Suspense fallback={<div className="p-6 text-center">Loading…</div>}>
          <ResetForm />
        </Suspense>
      </Card>
    </div>
  );
}
