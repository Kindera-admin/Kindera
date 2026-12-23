'use server'

import connectDB from '@/lib/db';
import Report from '@/models/Report';
import User from '@/models/User';
import NGOPartner from '@/models/NGOPartner';
import { getCompaniesByIds } from '@/lib/company';
import { getCurrentUser } from '@/lib/auth';
import { picturesFor } from '@/lib/pictures';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

import Attendance from '@/models/Attendance';
export async function getAllUsers() {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated' };
    }
    
    await connectDB();
    
    const currentUser = await getCurrentUser();
    if (currentUser.role !== 'admin') {
      return { success: false, message: 'Only admin can access user management' };
    }
    
    // Get all users except the current admin (self)
    const users = await User.find({ _id: { $ne: currentUser._id } })
      .populate({
        path: 'eventRegistrations.eventId',
        select: 'title createdBy companyId',
        populate: { path: 'createdBy', select: 'name companyId' }
      })
      .select('-password').lean();

    // Events each person actually attended, and the SPOC who created each login.
    const ids = users.map((u) => u._id);
    const [attendedCounts, creators] = await Promise.all([
      Attendance.aggregate([
        { $match: { userId: { $in: ids }, attended: true } },
        { $group: { _id: '$userId', n: { $sum: 1 } } },
      ]),
      User.find({ _id: { $in: users.map((u) => u.spocId).filter(Boolean) } }).select('name').lean(),
    ]);
    const attended = new Map(attendedCounts.map((a) => [String(a._id), a.n]));
    const creatorName = new Map(creators.map((c) => [String(c._id), c.name]));
    const iso = (d) => (d ? new Date(d).toISOString() : null);

    const companies = await getCompaniesByIds([
      ...users.map((u) => u.companyId),
      ...users.flatMap((u) => (u.eventRegistrations || []).flatMap((r) => [r.eventId?.companyId, r.eventId?.createdBy?.companyId])),
    ]);
    const companyName = (id) => (id ? companies.get(String(id))?.name ?? null : null);

    const pictureOf = await picturesFor(users);

    return {
      success: true,
      users: users.map(user => ({
        _id: user._id.toString(),
        username: user.username,
        role: user.role,
        ngoId: user.ngoId,
        companyId: user.companyId ? String(user.companyId) : null,
        companyName: companyName(user.companyId),
        ngoName: user.ngoName || '',
        employerName: user.employerName || '',
        name: user.name,
        status: user.status || 'pending',
        mobile: user.mobile || '',
        email: user.email || '',
        emailVerified: Boolean(user.email && user.emailVerifiedAt),
        contactPersonName: user.contactPersonName || '',
        contactPersonPhone: user.contactPersonPhone || '',
        photoUrl: user.photoUrl || '',
        picture: user.photoUrl || pictureOf(user._id),
        registrationReason: user.registrationReason || '',
        totalVolunteerHours: user.totalVolunteerHours || 0,
        eventsAttended: attended.get(String(user._id)) || 0,
        createdByName: user.spocId ? creatorName.get(String(user.spocId)) ?? null : null,
        requiresNameUpdate: Boolean(user.requiresNameUpdate),
        documents: (user.documents || []).map((d) => ({
          docType: d.docType, label: d.label, url: d.url, status: d.status,
          adminNote: d.adminNote || '', uploadedAt: iso(d.uploadedAt),
        })),
        has12A: user.has12A || false,
        reg12A: user.reg12A || '',
        has80G: user.has80G || false,
        reg80G: user.reg80G || '',
        hasFCRA: user.hasFCRA || false,
        regFCRA: user.regFCRA || '',
        createdAt: iso(user.createdAt),
        updatedAt: iso(user.updatedAt),
        eventRegistrations: (user.eventRegistrations || []).map(reg => ({
          eventId: reg.eventId?._id?.toString(),
          title: reg.eventId?.title,
          organizerName: companyName(reg.eventId?.companyId) || companyName(reg.eventId?.createdBy?.companyId) || reg.eventId?.createdBy?.name || 'Unknown',
          status: reg.status,
          comment: reg.comment,
          volunteersCount: reg.volunteersCount || 1,
          appliedAt: iso(reg.appliedAt)
        }))
      }))
    };
  } catch (error) {
    console.error('Error fetching users:', error);
    return { success: false, message: error.message };
  }
}

export async function updateUserStatus(formData) {
  const session = await getSession();
  if (!session) return { success: false, message: 'Not authenticated' };

  try {
    await connectDB();
    const currentUser = await getCurrentUser();
    const userId = formData.get('userId');
    const status = formData.get('status');

    if (!['approved', 'rejected'].includes(status)) {
      return { success: false, message: 'Invalid status' };
    }

    if (currentUser.role !== 'admin') {
      return { success: false, message: 'Only admin can manage global user status' };
    }

    const result = await User.updateOne(
      { _id: userId },
      { $set: { status } }
    );

    if (result.matchedCount === 0) {
      return { success: false, message: 'User not found' };
    }

    revalidatePath('/admin/users');
    return { success: true, modifiedCount: result.modifiedCount };
  } catch (error) {
    console.error('Error updating user status:', error);
    return { success: false, message: error.message };
  }
}

export async function deleteUser(formData) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated' };
    }
    
    await connectDB();
    
    const currentUser = await getCurrentUser();
    if (currentUser.role !== 'admin') {
      return { success: false, message: 'Only admin can delete users' };
    }
    
    const userId = formData.get('userId');
    if (!userId) {
      return { success: false, message: 'User ID is required' };
    }
    
    // Prevent deleting the current admin user
    if (userId === currentUser._id.toString()) {
      return { success: false, message: 'You cannot delete your own account' };
    }
    
    // Get the user to be deleted to check role and ngoId
    const userToDelete = await User.findById(userId);
    if (!userToDelete) {
      return { success: false, message: 'User not found' };
    }
    
    // Delete all reports associated with the user if they are an NGO
    if (userToDelete.role === 'ngo' && userToDelete.ngoId) {
      await Report.deleteMany({ ngoId: userToDelete.ngoId });
    }
    
    // Delete the user
    await User.findByIdAndDelete(userId);

    // A card must not keep pointing at a deleted login, or no new login could ever be generated for it.
    await NGOPartner.updateMany({ loginUserId: userToDelete._id }, { $set: { loginUserId: null } });
    
    revalidatePath('/admin/users');
    return { success: true, message: 'User and associated data deleted successfully' };
  } catch (error) {
    console.error('Error deleting user:', error);
    return { success: false, message: error.message };
  }
}
