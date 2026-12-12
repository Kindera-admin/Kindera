'use server';

import crypto from 'node:crypto';
import connectDB from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import User from '@/models/User';
import AuthToken from '@/models/AuthToken';
import { sendEmail, appUrl, actionEmail, emailConfigured } from '@/lib/mailer';
import { normalizeEmail, EMAIL_COLLATION } from '@/lib/email';

const HOUR = 60 * 60 * 1000;
const VERIFY_TTL = 24 * HOUR;
const RESET_TTL = 30 * 60 * 1000;
const SENDS_PER_HOUR = 3;
const MIN_PASSWORD = 8;

// Same answer whether or not the account exists, so the form can't be used to discover accounts.
const RESET_REQUESTED = {
  success: true,
  message: "If that account has a verified email, we've sent a link to reset the password. It expires in 30 minutes.",
};
// Checked before any account lookup, so it says nothing about which accounts exist.
const EMAIL_NOT_SET_UP = { success: false, message: "Email isn't set up on this site yet. Please contact the Kindera team." };
const LINK_INVALID = { success: false, message: 'This link is invalid or has expired. Please request a new one.' };

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function recentSends(userId, type) {
  return AuthToken.countDocuments({ userId, type, createdAt: { $gte: new Date(Date.now() - HOUR) } });
}

// Creates a one-time token and returns the raw value (only its hash is stored).
async function issueToken(userId, type, ttl, email = null) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttl);
  await AuthToken.create({
    userId, type, email, tokenHash: hashToken(token), expiresAt,
    purgeAt: new Date(expiresAt.getTime() + 24 * HOUR),
  });
  return token;
}

// A valid, unused, unexpired token of this type, or null.
async function findLiveToken(token, type) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
  const doc = await AuthToken.findOne({ tokenHash: hashToken(token), type });
  if (!doc || doc.usedAt || doc.expiresAt <= new Date()) return null;
  return doc;
}

// Logged-in user: email a link that confirms they own their address.
export async function sendVerificationEmail() {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, message: 'Not authenticated' };
    if (!user.email) return { success: false, message: 'Add an email first.' };
    if (user.emailVerifiedAt) return { success: true, message: 'Your email is already verified.' };
    if (!emailConfigured()) return EMAIL_NOT_SET_UP;

    await connectDB();
    if (await recentSends(user._id, 'verify_email') >= SENDS_PER_HOUR) {
      return { success: false, message: 'Too many verification emails. Please try again in an hour.' };
    }

    const token = await issueToken(user._id, 'verify_email', VERIFY_TTL, user.email);
    const { html, text } = actionEmail({
      greeting: `Hi ${user.name || 'there'},`,
      intro: 'Please confirm this is your email address for your Kindera account.',
      buttonLabel: 'Verify my email',
      url: appUrl(`/verify-email?token=${token}`),
      outro: "This link expires in 24 hours. If you didn't ask for it, you can ignore this email.",
    });
    const sent = await sendEmail({ to: user.email, subject: 'Verify your email for Kindera', html, text });
    if (!sent.sent && sent.reason !== 'not_configured') {
      return { success: false, message: 'Could not send the email right now. Please try again later.' };
    }
    return { success: true, message: `We've sent a verification link to ${user.email}.` };
  } catch (error) {
    console.error('Error sending verification email:', error);
    return { success: false, message: 'Could not send the email right now. Please try again later.' };
  }
}

// From the emailed link. Works logged in or out.
export async function verifyEmail(token) {
  try {
    await connectDB();
    const doc = await findLiveToken(token, 'verify_email');
    if (!doc) return LINK_INVALID;

    const user = await User.findById(doc.userId).select('email');
    // The link only verifies the address it was sent to.
    if (!user || !user.email || user.email !== doc.email) return LINK_INVALID;

    await User.updateOne({ _id: user._id }, { $set: { emailVerifiedAt: new Date() } });
    await AuthToken.updateOne({ _id: doc._id }, { $set: { usedAt: new Date() } });
    return { success: true, message: 'Your email is verified.' };
  } catch (error) {
    console.error('Error verifying email:', error);
    return LINK_INVALID;
  }
}

// "Forgot password": by username or email. Always answers the same way.
export async function requestPasswordReset(identifier) {
  try {
    if (!emailConfigured()) return EMAIL_NOT_SET_UP;
    if (typeof identifier !== 'string' || !identifier.trim() || identifier.length > 254) return RESET_REQUESTED;
    const value = identifier.trim().toLowerCase();

    await connectDB();
    const byUsername = await User.findOne({ username: value }).select('email emailVerifiedAt status role name');
    const user = byUsername
      || await User.findOne({ email: normalizeEmail(value), emailVerifiedAt: { $ne: null } })
        .collation(EMAIL_COLLATION).select('email emailVerifiedAt status role name');

    const eligible = user && user.email && user.emailVerifiedAt
      && (user.role === 'admin' || user.status === 'approved');
    if (!eligible) return RESET_REQUESTED;
    if (await recentSends(user._id, 'reset_password') >= SENDS_PER_HOUR) return RESET_REQUESTED;

    // Only the newest link works.
    await AuthToken.updateMany({ userId: user._id, type: 'reset_password', usedAt: null }, { $set: { usedAt: new Date() } });
    const token = await issueToken(user._id, 'reset_password', RESET_TTL);
    const { html, text } = actionEmail({
      greeting: `Hi ${user.name || 'there'},`,
      intro: 'Someone asked to reset the password for your Kindera account. Use the button below to choose a new one.',
      buttonLabel: 'Reset my password',
      url: appUrl(`/reset-password?token=${token}`),
      outro: "This link works once and expires in 30 minutes. If you didn't ask for it, ignore this email — your password stays the same.",
    });
    await sendEmail({ to: user.email, subject: 'Reset your Kindera password', html, text });
    return RESET_REQUESTED;
  } catch (error) {
    console.error('Error requesting password reset:', error);
    return RESET_REQUESTED;
  }
}

// From the emailed link: set a new password.
export async function resetPassword(token, newPassword, confirmPassword) {
  try {
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD) {
      return { success: false, message: `Password must be at least ${MIN_PASSWORD} characters` };
    }
    if (newPassword.length > 128) return { success: false, message: 'Password is too long' };
    if (newPassword !== confirmPassword) return { success: false, message: 'Passwords do not match' };

    await connectDB();
    const doc = await findLiveToken(token, 'reset_password');
    if (!doc) return LINK_INVALID;

    const user = await User.findById(doc.userId);
    if (!user) return LINK_INVALID;

    // Claim the token first so a double submit can't use it twice.
    const claimed = await AuthToken.updateOne({ _id: doc._id, usedAt: null }, { $set: { usedAt: new Date() } });
    if (claimed.modifiedCount !== 1) return LINK_INVALID;

    user.password = newPassword; // hashed by the model's pre-save hook
    await user.save();
    await AuthToken.updateMany({ userId: user._id, type: 'reset_password', usedAt: null }, { $set: { usedAt: new Date() } });
    return { success: true, message: 'Your password has been changed. You can log in now.' };
  } catch (error) {
    console.error('Error resetting password:', error);
    return { success: false, message: 'Could not reset your password. Please try again.' };
  }
}
