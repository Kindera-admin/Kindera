'use server'

import connectDB from '@/lib/db';
import ImpactPhoto from '@/models/ImpactPhoto';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

export async function getImpactPhotos() {
  try {
    await connectDB();
    const photos = await ImpactPhoto.find().sort({ createdAt: -1 }).lean();
    return { success: true, photos: photos.map(p => ({ ...p, _id: p._id.toString() })) };
  } catch (error) {
    console.error('Error fetching impact photos:', error);
    return { success: false, message: error.message };
  }
}

export async function addImpactPhoto(url, publicId) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'admin') {
      return { success: false, message: 'Not authorized' };
    }

    await connectDB();
    const photo = await ImpactPhoto.create({ url, publicId });
    revalidatePath('/');
    return { success: true, photo: { ...photo.toObject(), _id: photo._id.toString() } };
  } catch (error) {
    console.error('Error adding impact photo:', error);
    return { success: false, message: error.message };
  }
}

export async function deleteImpactPhoto(id) {
  try {
    const session = await getSession();
    if (!session || session.role !== 'admin') {
      return { success: false, message: 'Not authorized' };
    }

    await connectDB();
    const photo = await ImpactPhoto.findByIdAndDelete(id);
    if (!photo) return { success: false, message: 'Photo not found' };

    revalidatePath('/');
    return { success: true };
  } catch (error) {
    console.error('Error deleting impact photo:', error);
    return { success: false, message: error.message };
  }
}
