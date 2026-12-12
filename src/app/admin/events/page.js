import { redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { getEvents } from '@/app/actions';
import EventsClient from '@/app/events/EventsClient';

export default async function AdminEventsPage() {
  const user = await getCurrentUser();

  if (!user) await redirectToLogin();
  if (user.role !== 'admin') redirect('/dashboard');

  const { events = [] } = await getEvents({ includeEnded: true });

  return (
    <EventsClient events={events} userRole="admin" />
  );
}
