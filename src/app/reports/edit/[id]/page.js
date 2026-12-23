import { notFound, redirect } from 'next/navigation';
import { getCurrentUser, redirectToLogin } from '@/lib/auth';
import { canUseReports } from '@/lib/reports';
import connectDB from '@/lib/db';
import Report from '@/models/Report';
import { isValidObjectId } from 'mongoose';
import EditForm from './EditForm';

import { FORM_WIDTH } from '@/components/PageHeader';
export default async function ViewReportPage({ params }) {
  const { id } = await params;
  
  const user = await getCurrentUser();
  
  if (!user) {
    await redirectToLogin();
  }
  if (!canUseReports(user)) redirect('/dashboard');
  
  if (!isValidObjectId(id)) {
    notFound();
  }

  await connectDB();
  
  const report = await Report.findById(id);
  
  if (!report) {
    notFound();
  }
  
  // Check if NGO is trying to view another NGO's report
  if (user.role === 'ngo' && report.ngoId !== user.ngoId) {
    redirect('/reports');
  }
  
  // Convert to plain object
  const serializedReport = {
    _id: report._id.toString(),
    ngoId: report.ngoId,
    month: report.month,
    peopleHelped: report.peopleHelped,
    eventsConducted: report.eventsConducted,
    fundsUtilized: report.fundsUtilized,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString()
  };
  
  return (
    <div className={FORM_WIDTH}>
      <EditForm report={serializedReport} user={user} />
    </div>
  );
}