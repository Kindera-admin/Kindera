import Link from 'next/link';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { verifyEmail } from '@/app/actions/email-auth';

export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage({ searchParams }) {
  const { token } = await searchParams;
  const res = await verifyEmail(typeof token === 'string' ? token : '');

  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center pb-2 pt-6">
          <CardTitle as="h1" className="text-xl sm:text-2xl">
            {res.success ? 'Email verified' : 'Link not valid'}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 sm:px-6 pb-6">
          <div
            role="status"
            className={`flex items-start gap-3 rounded-lg p-4 text-sm ${res.success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}
          >
            {res.success
              ? <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              : <XCircle className="w-5 h-5 shrink-0" aria-hidden="true" />}
            <p>
              {res.success
                ? 'Thanks — your email is confirmed. You can now use it to reset your password if you ever forget it.'
                : 'This verification link is invalid or has expired. Send a new one from Settings → Email.'}
            </p>
          </div>
          <Link href="/settings" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            Go to Settings
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
