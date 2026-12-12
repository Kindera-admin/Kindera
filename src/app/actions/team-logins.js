'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Company from '@/models/Company';
import mongoose, { isValidObjectId } from 'mongoose';
import { resolveCompanyAccess } from '@/lib/company';
import { loginSlug, employeeLogin } from '@/lib/loginName';
import { normalizeEmail, isValidEmail, EMAIL_COLLATION } from '@/lib/email';
import bcrypt from 'bcryptjs';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

// Which active company new team logins go into: a SPOC's own; an admin must name one.
async function teamCompanyFor(caller, requestedCompanyId) {
  const id = caller.role === 'org_spoc' ? caller.companyId : requestedCompanyId;
  if (!id || !isValidObjectId(String(id))) return null;
  return Company.findOne({ _id: id, status: 'active' }).select('name').lean();
}

// Next free <slug>-<n> index across every user, not only this company's:
// two companies can share a slug ("Acme" and "ACME!").
async function nextLoginIndex(slug) {
  // loginSlug only yields [a-z0-9-], so the slug needs no regex escaping.
  // At most 9 digits, so the index stays a safe integer: employee-ID logins
  // (`<slug>-12345678901234567`) must not push generated ones into exponent form.
  const pattern = new RegExp(`^${slug}-(\\d{1,9})$`);
  const users = await User.find({ username: pattern }).select('username').lean();
  return users.reduce((max, u) => Math.max(max, Number(pattern.exec(u.username)?.[1]) || 0), 0) + 1;
}

// insertMany with ordered:false; returns whether every error was a duplicate key.
async function insertEach(docs) {
  try {
    await User.insertMany(docs, { ordered: false });
    return true;
  } catch (error) {
    console.error('Some accounts were not created:', error);
    const errs = error?.writeErrors || [];
    return error?.code === 11000 || (errs.length > 0 && errs.every((e) => (e.code ?? e.err?.code) === 11000));
  }
}

const savedIdsOf = async (docs) =>
  new Set((await User.find({ _id: { $in: docs.map((d) => d._id) } }).select('_id').lean()).map((u) => String(u._id)));

// Inserts every account it can. Returns the credentials of the rows actually
// created plus a generic message; never the driver's error text or other
// companies' usernames. A doc whose email is taken between the caller's check and
// the insert is saved again without it; `onEmailDropped(i)` hears about each one.
// `note` is appended to the message (and sets one when nothing failed).
async function insertAccounts(docs, credentials, { note = () => '', onEmailDropped = () => {} } = {}) {
  for (const d of docs) d._id = new mongoose.Types.ObjectId();
  let duplicate = await insertEach(docs);
  let savedIds = await savedIdsOf(docs);
  const retry = docs.filter((d) => !savedIds.has(String(d._id)) && d.email);
  if (retry.length) {
    const withoutEmail = retry.map((d) => { const copy = { ...d }; delete copy.email; return copy; });
    duplicate = (await insertEach(withoutEmail)) && duplicate;
    savedIds = await savedIdsOf(docs);
    docs.forEach((d, i) => { if (retry.includes(d) && savedIds.has(String(d._id))) onEmailDropped(i); });
  }
  const savedAt = docs.map((d) => savedIds.has(String(d._id)));
  const created = credentials.filter((_, i) => savedAt[i]);
  const failed = docs.length - created.length;
  const extra = note(savedAt);
  if (failed === 0) {
    return { success: true, created: created.length, failed: 0, credentials: created, ...(extra ? { message: extra } : {}) };
  }
  const why = duplicate
    ? 'The others were not created because their usernames are already taken.'
    : 'The others could not be created. Please try again.';
  return {
    success: created.length > 0,
    created: created.length,
    failed,
    credentials: created,
    message: [`Created ${created.length} of ${docs.length} accounts. ${why}`, extra].filter(Boolean).join(' '),
  };
}

/**
 * Generate N pre-approved org_member accounts for a company.
 * Can be called by a SPOC (for their own company) or an Admin (for any active company).
 * Returns array of plain-text credentials for one-time CSV download.
 */
export async function generateTeamLogins(formData) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin' && caller.role !== 'org_spoc') {
      return { success: false, message: 'Only Admin or SPOC can generate team logins' };
    }

    await connectDB();

    const company = await teamCompanyFor(caller, formData.get('companyId'));
    const count   = parseInt(formData.get('count'));

    if (!company || !count || count < 1 || count > 500) {
      return { success: false, message: 'Choose a company and a count (1–500)' };
    }
    const orgName = company.name;
    const orgSlug = loginSlug(orgName);
    const startIndex = await nextLoginIndex(orgSlug);

    const plainCredentials = [];
    const usersToCreate    = [];
    const salt = await bcrypt.genSalt(10);

    for (let i = 0; i < count; i++) {
      const idx      = String(startIndex + i).padStart(3, '0');
      const username = `${orgSlug}-${idx}`;
      const password = Math.random().toString(36).slice(2, 10); // 8-char random
      const hashed   = await bcrypt.hash(password, salt);

      usersToCreate.push({
        username,
        password: hashed,
        name: `${orgName} Volunteer ${idx}`,
        role: 'org_member',
        companyId: company._id,
        status: 'approved',
        spocId: caller.role === 'org_spoc' ? caller._id : null,
        requiresNameUpdate: true,
      });
      plainCredentials.push({ username, password, name: `${orgName} Volunteer ${idx}` });
    }

    const result = await insertAccounts(usersToCreate, plainCredentials);
    revalidatePath('/admin/corporate');
    revalidatePath('/dashboard/team');
    return result;
  } catch (error) {
    console.error('Error generating team logins:', error);
    return { success: false, message: 'Could not generate team logins. Please try again.' };
  }
}

const cellText = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/**
 * Bulk create org_member accounts from parsed Excel rows.
 * Each row: { name, employeeId (optional), username (optional), email (optional) }
 * Username: <companySlug>-<employeeId>, else the Email/Username cell, else generated.
 * A username that is taken (by another account or an earlier row) fails that row only.
 */
export async function bulkCreateFromExcel(rows, companyId = null) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin' && caller.role !== 'org_spoc') {
      return { success: false, message: 'Only Admin or SPOC can bulk create accounts' };
    }

    await connectDB();

    const company = await teamCompanyFor(caller, companyId);
    if (!Array.isArray(rows) || !rows.length || !company) {
      return { success: false, message: 'Rows and a company are required' };
    }
    const orgName = company.name;
    const orgSlug = loginSlug(orgName);
    const salt    = await bcrypt.genSalt(10);
    const plainCredentials = [];
    const usersToCreate    = [];

    // Emails never block an account: an invalid one is ignored, and one already
    // used (by another account, in any case, or by an earlier row) is dropped.
    const emails = [];
    const emailIssue = []; // per row: 'invalid' | 'taken'
    const seen = new Set();
    for (let i = 0; i < rows.length; i++) {
      const email = normalizeEmail(cellText(rows[i]?.email));
      if (!email) continue;
      if (!isValidEmail(email)) emailIssue[i] = 'invalid';
      else if (seen.has(email)) emailIssue[i] = 'taken';
      else { seen.add(email); emails[i] = email; }
    }
    if (seen.size) {
      const used = await User.distinct('email', { email: { $in: [...seen] } }).collation(EMAIL_COLLATION);
      const usedSet = new Set(used.map((e) => String(e).toLowerCase()));
      emails.forEach((email, i) => {
        if (usedSet.has(email)) { emails[i] = undefined; emailIssue[i] = 'taken'; }
      });
    }

    for (let i = 0; i < rows.length; i++) {
      const row      = rows[i] || {};
      const username = employeeLogin(orgSlug, row.employeeId)
        || cellText(row.username)
        || `${orgSlug}-emp-${Date.now()}-${i}`;
      const name     = cellText(row.name) || `${orgName} Volunteer ${i + 1}`;
      const password = Math.random().toString(36).slice(2, 10);
      const hashed   = await bcrypt.hash(password, salt);

      usersToCreate.push({
        username,
        password: hashed,
        name,
        role: 'org_member',
        companyId: company._id,
        status: 'approved',
        spocId: caller.role === 'org_spoc' ? caller._id : null,
        ...(emails[i] ? { email: emails[i] } : {}),
      });
      plainCredentials.push({ username, password, name });
    }

    // Reported only for rows that were created; counts, never the addresses.
    const emailNote = (savedAt) => {
      const count = (kind) => emailIssue.filter((k, i) => k === kind && savedAt[i]).length;
      const taken = count('taken');
      const invalid = count('invalid');
      return [
        taken && `${taken} ${taken === 1 ? 'email was' : 'emails were'} not saved because another account or an earlier row already uses ${taken === 1 ? 'it' : 'them'}.`,
        invalid && `${invalid} ${invalid === 1 ? 'email was ignored because it is not a valid address' : 'emails were ignored because they are not valid addresses'}.`,
      ].filter(Boolean).join(' ');
    };
    const result = await insertAccounts(usersToCreate, plainCredentials, {
      note: emailNote,
      onEmailDropped: (i) => { emailIssue[i] = 'taken'; },
    });
    revalidatePath('/admin/corporate');
    revalidatePath('/dashboard/team');
    return result;
  } catch (error) {
    console.error('Error bulk creating accounts:', error);
    return { success: false, message: 'Could not create the accounts. Please try again.' };
  }
}

/**
 * Get all org_member users for a company. SPOCs see their own company's;
 * admins name one.
 */
export async function getOrgMembers(companyId) {
  try {
    await connectDB();
    const caller = await getCurrentUser();
    if (caller && caller.role !== 'admin' && caller.role !== 'org_spoc') {
      return { success: false, message: 'Not authorized' };
    }
    if (companyId && !isValidObjectId(String(companyId))) {
      return { success: false, message: 'Invalid company' };
    }
    const access = resolveCompanyAccess(caller, companyId);
    if (access.error) return { success: false, message: access.error };
    if (!access.companyId) return { success: true, members: [] };

    const members = await User.find({ companyId: access.companyId, role: 'org_member' })
      .select('-password').lean();

    return {
      success: true,
      members: members.map(m => ({
        _id: m._id.toString(),
        username: m.username,
        name: m.name,
        status: m.status,
        totalVolunteerHours: m.totalVolunteerHours || 0,
        createdAt: m.createdAt ? m.createdAt.toISOString() : null,
      }))
    };
  } catch (error) {
    return { success: false, message: error.message };
  }
}
