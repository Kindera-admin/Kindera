import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getAllNGODocuments } from '@/app/actions';
import NGODocumentsClient from './NGODocumentsClient';

export default async function AdminNGODocumentsPage() {
  const user = await getCurrentUser();
  if (!user) await redirectToLogin();
  if (user.role !== 'admin') redirect('/dashboard');

  const { ngos = [] } = await getAllNGODocuments();

  return (
    <div className="w-full">
      <NGODocumentsClient ngos={ngos} />
    </div>
  );
}
