'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import { normalizeEmail, isValidEmail } from '@/lib/email';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { EMAIL_INVALID, emailTakenByOther } from '@/lib/accountEmail';

export async function updatePassword(currentPassword, newPassword) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const user = await User.findById(session.userId);
    if (!user) return { success: false, message: 'User not found' };

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) return { success: false, message: 'Incorrect current password' };

    user.password = newPassword;
    await user.save();

    return { success: true };
  } catch (error) {
    console.error('Error updating password:', error);
    return { success: false, message: 'Could not update your password. Please try again.' };
  }
}

export async function updateMemberName(newName) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const caller = await getCurrentUser();
    if (!caller) return { success: false, message: 'User not found' };

    const nameToSave = newName?.trim();
    if (!nameToSave || nameToSave.length < 2) {
      return { success: false, message: 'Please provide a valid name (at least 2 characters).' };
    }

    await User.updateOne(
      { _id: caller._id },
      { $set: { name: nameToSave, requiresNameUpdate: false } }
    );

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error updating member name:', error);
    return { success: false, message: error.message };
  }
}

export async function updateProfileName(newName) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    if (!newName || newName.trim() === '') {
      return { success: false, message: 'Name cannot be empty' };
    }

    await connectDB();
    const User = (await import('@/models/User')).default;

    await User.findByIdAndUpdate(session.userId, { name: newName.trim() });
    
    return { success: true };
  } catch (error) {
    console.error('Error updating profile name:', error);
    return { success: false, message: error.message };
  }
}

const EMAIL_TAKEN = { success: false, message: 'That email is already used by another account' };

// The caller's own email. Empty removes it. Never says which account has a taken email.
export async function updateEmail(newEmail) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, message: 'Not authenticated' };
    if (typeof newEmail !== 'string') return EMAIL_INVALID;

    const email = normalizeEmail(newEmail);
    await connectDB();
    if (!email) {
      await User.updateOne({ _id: user._id }, { $unset: { email: 1, emailVerifiedAt: 1 } });
      return { success: true, email: '', verified: false };
    }
    if (!isValidEmail(email)) return EMAIL_INVALID;
    // Saving the same address keeps its verification.
    if (email === user.email) return { success: true, email, verified: !!user.emailVerifiedAt };
    if (await emailTakenByOther(email, user._id)) return EMAIL_TAKEN;

    // A new address must be verified again before it can be used for password resets.
    await User.updateOne({ _id: user._id }, { $set: { email }, $unset: { emailVerifiedAt: 1 } }, { runValidators: true });
    return { success: true, email, verified: false };
  } catch (error) {
    // The unique index catches what the check above missed in a race.
    if (error?.code === 11000) return EMAIL_TAKEN;
    console.error('Error updating email:', error);
    return { success: false, message: 'Could not update your email. Please try again.' };
  }
}
