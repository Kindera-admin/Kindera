import { getEventById, getEventRegisteredCount } from '@/app/actions';
import { notFound } from 'next/navigation';
import EventRegisterClient from './EventRegisterClient';
import { getCurrentUser } from '@/lib/auth';
import connectDB from '@/lib/db';
import User from '@/models/User';
import { getCompanyName, isCorporate } from '@/lib/company';

import { PAGE_WIDTH } from '@/components/PageHeader';
export const metadata = {
  title: 'Register for Event | Kindera',
  description: 'Register as a volunteer for this Kindera event',
};

export default async function EventRegisterPage({ params }) {
  const { eventId } = await params;
  const result = await getEventById(eventId);
  const user = await getCurrentUser();
  
  if (!result.success || !result.event) {
    notFound();
  }

  const { count: registeredCount = 0, spocCount = 0 } = await getEventRegisteredCount(eventId);

  let spocRegistered = false;
  // Fail closed: an employee with no company never matches a SPOC (companyId: null).
  if (user && user.role === 'org_member' && isCorporate(user)) {
    await connectDB();
    const spocDoc = await User.findOne({
      role: 'org_spoc',
      companyId: user.companyId,
      'eventRegistrations.eventId': eventId
    });
    spocRegistered = !!spocDoc;
  }

  const mine = user?.eventRegistrations?.find((r) => String(r.eventId) === eventId);
  const myRegistration = mine ? { status: mine.status, volunteersCount: mine.volunteersCount } : null;

  const companyName = user?.companyId ? await getCompanyName(user.companyId) : null;

  return (
    <div className={PAGE_WIDTH}>
      <EventRegisterClient 
        event={result.event} 
        currentUser={user} 
        registeredCount={registeredCount}
        spocCount={spocCount}
        spocRegistered={spocRegistered}
        companyName={companyName}
        myRegistration={myRegistration}
      />
    </div>
  );
}
