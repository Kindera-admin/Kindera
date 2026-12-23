'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import { getCurrentUser } from '@/lib/auth';
import { picturesFor } from '@/lib/pictures';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

/**
 * NGO uploads a certificate document (URL already uploaded to Cloudinary).
 */
export async function uploadNGODocument(formData) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'ngo') return { success: false, message: 'Only NGO users can upload documents' };

    await connectDB();

    const docType = formData.get('docType');
    const label   = formData.get('label')?.trim();
    const url     = formData.get('url');

    if (!docType || !label || !url) {
      return { success: false, message: 'Document type, label, and file URL are required' };
    }

    const newDoc = { docType, label, url, uploadedAt: new Date(), status: 'pending', adminNote: '' };

    await User.findByIdAndUpdate(caller._id, { $push: { documents: newDoc } });
    revalidatePath('/dashboard/documents');
    revalidatePath('/admin/ngo-documents');

    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Get all documents for the current NGO user.
 */
export async function getNGODocuments() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const caller = await getCurrentUser();

    const user = await User.findById(caller._id).select('documents').lean();
    return {
      success: true,
      documents: (user.documents || []).map(d => ({
        _id: d._id.toString(),
        docType: d.docType,
        label: d.label,
        url: d.url,
        uploadedAt: d.uploadedAt?.toISOString() || null,
        status: d.status,
        adminNote: d.adminNote,
      }))
    };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Admin fetches all NGOs with their document summaries.
 */
export async function getAllNGODocuments() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin') return { success: false, message: 'Admin only' };

    await connectDB();

    const ngos = await User.find({ role: 'ngo' })
      .select('name ngoId username mobile documents').lean();
    const logoOf = await picturesFor(ngos.map((n) => ({ _id: n._id, role: 'ngo' })));

    return {
      success: true,
      ngos: ngos.map(ngo => ({
        _id: ngo._id.toString(),
        name: ngo.name,
        logoUrl: logoOf(ngo._id),
        ngoId: ngo.ngoId,
        username: ngo.username,
        mobile: ngo.mobile || '',
        documents: (ngo.documents || []).map(d => ({
          _id: d._id.toString(),
          docType: d.docType,
          label: d.label,
          url: d.url,
          uploadedAt: d.uploadedAt?.toISOString() || null,
          status: d.status,
          adminNote: d.adminNote,
        })),
        pendingCount:  (ngo.documents || []).filter(d => d.status === 'pending').length,
        verifiedCount: (ngo.documents || []).filter(d => d.status === 'verified').length,
      }))
    };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Admin verifies or rejects an NGO document.
 */
export async function reviewNGODocument(ngoUserId, docId, status, adminNote = '') {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin') return { success: false, message: 'Admin only' };

    await connectDB();

    await User.updateOne(
      { _id: ngoUserId, 'documents._id': docId },
      { $set: { 'documents.$.status': status, 'documents.$.adminNote': adminNote } }
    );

    revalidatePath('/admin/ngo-documents');
    revalidatePath('/dashboard/documents');

    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Delete an NGO document (by the NGO owner).
 */
export async function deleteNGODocument(docId) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    await connectDB();

    await User.findByIdAndUpdate(caller._id, {
      $pull: { documents: { _id: docId } }
    });

    revalidatePath('/dashboard/documents');
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Admin uploads a document on behalf of an NGO user.
 */
export async function adminUploadNGODocument(ngoUserId, docType, label, url) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin' && caller.role !== 'employee') return { success: false, message: 'Unauthorized' };

    await connectDB();

    const newDoc = {
      docType,
      label,
      url,
      uploadedAt: new Date(),
      status: 'verified', // Admin-uploaded docs are auto-verified
      adminNote: 'Uploaded by admin',
    };

    await User.findByIdAndUpdate(ngoUserId, { $push: { documents: newDoc } });

    revalidatePath('/admin/ngo-documents');
    revalidatePath('/dashboard/documents');
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
}
