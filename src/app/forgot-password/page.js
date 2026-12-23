'use client';

import { useState } from 'react';
import LoginLink from '@/components/LoginLink';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestPasswordReset } from '@/app/actions/email-auth';

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setSending(true);
    const res = await requestPasswordReset(identifier);
    if (res.success) { setError(''); setMessage(res.message); }
    else setError(res.message);
    setSending(false);
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-4">
      <div className="w-full max-w-md mb-4">
        <LoginLink className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-brand transition-colors py-2">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to login
        </LoginLink>
      </div>
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center pb-2 pt-6">
          <CardTitle as="h1" className="text-xl sm:text-2xl">Forgot your password?</CardTitle>
          <CardDescription>
            Enter your username or email. If your account has a verified email, we&apos;ll send a reset link.
          </CardDescription>
        </CardHeader>
        {message ? (
          <CardContent className="px-4 sm:px-6 pb-6">
            <div role="status" className="flex items-start gap-3 rounded-lg bg-green-50 p-4 text-sm text-green-800">
              <MailCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p>{message}</p>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              No verified email on your account? Ask your SPOC or a Kindera admin to help you get back in.
            </p>
          </CardContent>
        ) : (
          <form onSubmit={onSubmit}>
            <CardContent className="space-y-2 px-4 sm:px-6">
              {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
              )}
              <Label htmlFor="identifier">Username or email</Label>
              <Input
                id="identifier"
                className="w-full"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </CardContent>
            <CardFooter className="px-4 sm:px-6 pt-4 pb-6">
              <Button type="submit" className="w-full" disabled={sending || !identifier.trim()}>
                {sending ? 'Sending…' : 'Send reset link'}
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
