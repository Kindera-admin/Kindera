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

// Phone numbers: digits with optional +, spaces, dashes and brackets; 7 to 15 digits.
const PHONE_CHARS = /^[+0-9\s()-]*$/;
function cleanPhone(value) {
  const v = String(value ?? '').trim();
  if (!v) return { value: '' };
  const digits = v.replace(/\D/g, '').length;
  if (!PHONE_CHARS.test(v) || digits < 7 || digits > 15 || v.length > 20) return { error: true };
  return { value: v };
}
const cleanText = (value) => String(value ?? '').trim();

// The caller's own contact details from Settings. Everyone has a mobile; NGOs and
// company SPOCs also name the contact person who represents them; volunteers their employer.
export async function updateContactDetails(details = {}) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, message: 'Not authenticated' };

    const mobile = cleanPhone(details.mobile);
    if (mobile.error) return { success: false, message: 'Enter a valid mobile number (7 to 15 digits)' };
    const update = { mobile: mobile.value };

    if (user.role === 'ngo' || user.role === 'org_spoc') {
      const name = cleanText(details.contactPersonName);
      if (name.length > 100) return { success: false, message: 'Contact person name must be 100 characters or fewer' };
      const phone = cleanPhone(details.contactPersonPhone);
      if (phone.error) return { success: false, message: "Enter a valid phone number for the contact person (7 to 15 digits)" };
      update.contactPersonName = name;
      update.contactPersonPhone = phone.value;
    }
    if (user.role === 'volunteer') {
      const employer = cleanText(details.employerName);
      if (employer.length > 100) return { success: false, message: 'Employer must be 100 characters or fewer' };
      update.employerName = employer;
    }

    await connectDB();
    await User.updateOne({ _id: user._id }, { $set: update }, { runValidators: true });
    revalidatePath('/settings');
    revalidatePath('/admin/users');
    return { success: true, ...update };
  } catch (error) {
    console.error('Error updating contact details:', error);
    return { success: false, message: 'Could not save your contact details. Please try again.' };
  }
}
