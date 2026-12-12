import User from '@/models/User';
import { EMAIL_COLLATION } from '@/lib/email';

export const EMAIL_INVALID = { success: false, message: 'Enter a valid email address' };

// Another account already has this (normalised) email, in any letter case.
export const emailTakenByOther = (email, userId) =>
  User.exists({ email, _id: { $ne: userId } }).collation(EMAIL_COLLATION);
