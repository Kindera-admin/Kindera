import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sent = [];
vi.mock('@/lib/mailer', async (orig) => {
  const real = await orig();
  return { ...real, sendEmail: vi.fn(async (msg) => { sent.push(msg); return { sent: true }; }) };
});

import User from '@/models/User';
import AuthToken from '@/models/AuthToken';
import { actAs } from '../helpers/auth.js';
import { makeUser } from '../helpers/factories.js';
import { login, updateEmail } from '@/app/actions';
import { sendVerificationEmail, verifyEmail, requestPasswordReset, resetPassword } from '@/app/actions/email-auth';

const GENERIC = "If that account has a verified email, we've sent a link to reset the password. It expires in 30 minutes.";
const LINK_INVALID = { success: false, message: 'This link is invalid or has expired. Please request a new one.' };
const tokenFrom = (msg) => new URL(msg.text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
const loginForm = (username, password) => {
  const fd = new FormData();
  fd.append('username', username);
  fd.append('password', password);
  return fd;
};

beforeEach(() => { sent.length = 0; });

async function verifiedUser(fields = {}) {
  return makeUser('volunteer', { email: 'asha@example.com', emailVerifiedAt: new Date(), ...fields });
}

describe('email verification', () => {
  it('sends a link that verifies the address it was sent to', async () => {
    const u = await makeUser('volunteer', { email: 'asha@example.com' });
    await actAs(u);
    expect((await sendVerificationEmail()).success).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('asha@example.com');

    await actAs(null); // works logged out
    expect((await verifyEmail(tokenFrom(sent[0]))).success).toBe(true);
    expect((await User.findById(u._id).lean()).emailVerifiedAt).toBeInstanceOf(Date);
    // Single use.
    expect(await verifyEmail(tokenFrom(sent[0]))).toEqual(LINK_INVALID);
  });

  it('does not verify an address changed after the link was sent', async () => {
    const u = await makeUser('volunteer', { email: 'old@example.com' });
    await actAs(u);
    await sendVerificationEmail();
    await updateEmail('new@example.com');
    expect(await verifyEmail(tokenFrom(sent[0]))).toEqual(LINK_INVALID);
    expect((await User.findById(u._id).lean()).emailVerifiedAt ?? null).toBeNull();
  });

  it('changing the email clears verification; saving the same email keeps it', async () => {
    const u = await verifiedUser();
    await actAs(u);
    expect(await updateEmail('ASHA@example.com ')).toMatchObject({ success: true, verified: true });
    expect((await User.findById(u._id).lean()).emailVerifiedAt).toBeInstanceOf(Date);
    expect(await updateEmail('asha.new@example.com')).toMatchObject({ success: true, verified: false });
    expect((await User.findById(u._id).lean()).emailVerifiedAt ?? null).toBeNull();
  });

  it('refuses without login or email, and limits sends to 3 an hour', async () => {
    await actAs(null);
    expect((await sendVerificationEmail()).success).toBe(false);
    const noEmail = await makeUser('volunteer');
    await actAs(noEmail);
    expect((await sendVerificationEmail()).success).toBe(false);

    const u = await makeUser('volunteer', { email: 'busy@example.com' });
    await actAs(u);
    for (let i = 0; i < 3; i++) expect((await sendVerificationEmail()).success).toBe(true);
    expect((await sendVerificationEmail()).success).toBe(false);
    expect(sent).toHaveLength(3);
  });

  it('rejects garbage and expired tokens', async () => {
    for (const t of ['', 'short', 'x'.repeat(500), null, { $ne: null }]) {
      expect(await verifyEmail(t)).toEqual(LINK_INVALID);
    }
    const u = await makeUser('volunteer', { email: 'late@example.com' });
    await actAs(u);
    await sendVerificationEmail();
    await AuthToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await verifyEmail(tokenFrom(sent[0]))).toEqual(LINK_INVALID);
  });

  it('stores only a hash of the token', async () => {
    const u = await makeUser('volunteer', { email: 'hash@example.com' });
    await actAs(u);
    await sendVerificationEmail();
    const raw = tokenFrom(sent[0]);
    const doc = await AuthToken.findOne().lean();
    expect(doc.tokenHash).not.toBe(raw);
    expect(JSON.stringify(doc)).not.toContain(raw);
  });
});

describe('password reset', () => {
  it('emails a link by username or email, and the link sets a new password once', async () => {
    const u = await verifiedUser({ username: 'asha' });
    for (const id of ['asha', ' ASHA@example.com ']) {
      expect(await requestPasswordReset(id)).toEqual({ success: true, message: GENERIC });
    }
    expect(sent).toHaveLength(2);
    // Only the newest link works.
    expect(await resetPassword(tokenFrom(sent[0]), 'brand-new-pass', 'brand-new-pass')).toEqual(LINK_INVALID);
    expect((await resetPassword(tokenFrom(sent[1]), 'brand-new-pass', 'brand-new-pass')).success).toBe(true);
    expect(await resetPassword(tokenFrom(sent[1]), 'another-pass1', 'another-pass1')).toEqual(LINK_INVALID);

    expect((await login(loginForm('asha', 'brand-new-pass'))).success).toBe(true);
    expect((await User.findById(u._id).lean()).password).not.toBe('brand-new-pass');
  });

  it('answers the same and sends nothing for unknown, unverified or inactive accounts', async () => {
    await makeUser('volunteer', { username: 'unverified', email: 'u@example.com' });
    await verifiedUser({ username: 'rejected', email: 'r@example.com', status: 'rejected' });
    await verifiedUser({ username: 'pending', email: 'p@example.com', status: 'pending' });
    for (const id of ['nobody', 'nobody@example.com', 'unverified', 'u@example.com', 'rejected', 'pending', '', null, { $ne: null }]) {
      expect(await requestPasswordReset(id)).toEqual({ success: true, message: GENERIC });
    }
    expect(sent).toHaveLength(0);
  });

  it('never matches an unverified email belonging to someone else', async () => {
    await verifiedUser({ username: 'owner', email: 'owner@example.com' });
    await makeUser('volunteer', { username: 'squatter', email: 'squat@example.com' });
    await requestPasswordReset('squat@example.com');
    expect(sent).toHaveLength(0);
  });

  it('limits reset emails to 3 an hour per account', async () => {
    await verifiedUser({ username: 'spammy' });
    for (let i = 0; i < 5; i++) await requestPasswordReset('spammy');
    expect(sent).toHaveLength(3);
  });

  it('checks the new password before touching the token', async () => {
    await verifiedUser({ username: 'careful' });
    await requestPasswordReset('careful');
    const t = tokenFrom(sent[0]);
    expect((await resetPassword(t, 'short', 'short')).message).toMatch(/at least 8/);
    expect((await resetPassword(t, 'long-enough-1', 'different-2')).message).toMatch(/do not match/);
    // Still usable after the failed attempts.
    expect((await resetPassword(t, 'long-enough-1', 'long-enough-1')).success).toBe(true);
  });

  it('rejects an expired reset link and leaves the password alone', async () => {
    await verifiedUser({ username: 'slow' });
    await requestPasswordReset('slow');
    await AuthToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await resetPassword(tokenFrom(sent[0]), 'brand-new-pass', 'brand-new-pass')).toEqual(LINK_INVALID);
    expect((await login(loginForm('slow', 'brand-new-pass'))).success).toBe(false);
  });

  it('a verification link cannot reset a password, and vice versa', async () => {
    const u = await makeUser('volunteer', { username: 'mixed', email: 'm@example.com' });
    await actAs(u);
    await sendVerificationEmail();
    expect(await resetPassword(tokenFrom(sent[0]), 'brand-new-pass', 'brand-new-pass')).toEqual(LINK_INVALID);
  });
});

describe('email not set up on the live site', () => {
  const NOT_SET_UP = { success: false, message: "Email isn't set up on this site yet. Please contact the Kindera team." };
  let saved;
  beforeEach(() => {
    saved = { key: process.env.RESEND_API_KEY, env: process.env.NODE_ENV };
    delete process.env.RESEND_API_KEY;
    vi.stubEnv('NODE_ENV', 'production');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    if (saved.key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = saved.key;
  });

  it('says so instead of claiming a verification link was sent', async () => {
    const u = await makeUser('volunteer', { email: 'v@example.com' });
    await actAs(u);
    expect(await sendVerificationEmail()).toEqual(NOT_SET_UP);
    expect(sent).toHaveLength(0);
  });

  it('says so on Forgot password for every account, so it reveals nothing about which exist', async () => {
    await verifiedUser({ username: 'real' });
    for (const id of ['real', 'nobody']) expect(await requestPasswordReset(id)).toEqual(NOT_SET_UP);
    expect(sent).toHaveLength(0);
    expect(await AuthToken.countDocuments()).toBe(0);
  });

  it('still works with a key set', async () => {
    process.env.RESEND_API_KEY = 're_test';
    await verifiedUser({ username: 'real' });
    expect(await requestPasswordReset('real')).toEqual({ success: true, message: GENERIC });
    expect(sent).toHaveLength(1);
  });
});
