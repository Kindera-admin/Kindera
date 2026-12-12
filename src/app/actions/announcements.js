'use server'

import connectDB from '@/lib/db';
import { getSession } from '@/lib/session';

export async function getMyAnnouncements() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    // Assuming Announcement model will be imported at top, or we can just require it
    const Announcement = (await import('@/models/Announcement')).default;
    
    const announcements = await Announcement.find({ recipient: session.userId })
      .sort({ createdAt: -1 })
      .lean();

    return {
      success: true,
      announcements: announcements.map(a => ({
        ...a,
        _id: a._id.toString(),
        recipient: a.recipient.toString(),
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      }))
    };
  } catch (error) {
    console.error('Error getting announcements:', error);
    return { success: false, message: error.message };
  }
}

export async function markAnnouncementRead(announcementId) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const Announcement = (await import('@/models/Announcement')).default;

    await Announcement.findOneAndUpdate(
      { _id: announcementId, recipient: session.userId },
      { read: true }
    );
    
    return { success: true };
  } catch (error) {
    console.error('Error marking announcement read:', error);
    return { success: false, message: error.message };
  }
}
