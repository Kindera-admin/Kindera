import { describe, it, expect } from 'vitest';
import User from '@/models/User';
import { actAs } from '../helpers/auth.js';
import { makeWorld, makeCompany, makeEvent } from '../helpers/factories.js';
import Attendance from '@/models/Attendance';
import { login, registerUser, signup, getAllUsers } from '@/app/actions';

const form = (fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};

describe('login', () => {
  it("returns the user's company id and name", async () => {
    const w = await makeWorld();
    const res = await login(form({ username: w.spocA.username, password: 'password123' }));
    expect(res.user).toMatchObject({ companyId: String(w.companyA._id), companyName: 'Acme' });
    expect(res.user).not.toHaveProperty('organizationName');
  });
});

describe('registerUser (admin)', () => {
  it('creates a SPOC attached to an active company', async () => {
    const w = await makeWorld();
    await actAs(w.admin);
    const res = await registerUser(form({ username: 'newspoc', password: 'secret123', name: 'New', role: 'org_spoc', companyId: String(w.companyB._id) }));
    expect(res.success).toBe(true);
    expect(String((await User.findOne({ username: 'newspoc' })).companyId)).toBe(String(w.companyB._id));
  });
  it('requires a company for SPOCs and employees', async () => {
    const w = await makeWorld();
    await actAs(w.admin);
    const res = await registerUser(form({ username: 'x', password: 'secret123', name: 'X', role: 'org_member' }));
    expect(res).toEqual({ success: false, message: 'Choose the company this person belongs to' });
  });
  it('rejects archived or unknown companies', async () => {
    const w = await makeWorld();
    const archived = await makeCompany('Old Co', { status: 'archived' });
    await actAs(w.admin);
    for (const companyId of [String(archived._id), 'aaaaaaaaaaaaaaaaaaaaaaaa', 'not-an-id']) {
      const res = await registerUser(form({ username: `u-${companyId}`, password: 'secret123', name: 'U', role: 'org_spoc', companyId }));
      expect(res.success).toBe(false);
    }
  });
});

describe('signup (public)', () => {
  const base = { name: 'Asha', password: 'secret123', confirmPassword: 'secret123' };
  it('creates a volunteer with an optional employer', async () => {
    const res = await signup(form({ ...base, username: 'asha', role: 'volunteer', employerName: 'Freelance' }));
    expect(res.success).toBe(true);
    expect((await User.findOne({ username: 'asha' })).employerName).toBe('Freelance');
  });
  it('creates an NGO with ngoName as its name', async () => {
    const res = await signup(form({ ...base, username: 'green', role: 'ngo', ngoName: 'Green Earth', ngoId: 'N-1' }));
    expect(res.success).toBe(true);
    const ngo = await User.findOne({ username: 'green' });
    expect(ngo).toMatchObject({ ngoName: 'Green Earth', name: 'Green Earth', status: 'pending' });
  });
  // NGO ID is optional. Reports are keyed by it and it is unique, so a blank one
  // is replaced by a generated internal id rather than stored empty.
  it('gives an NGO that signs up without an NGO ID a generated one', async () => {
    for (const username of ['no-id-1', 'no-id-2']) {
      const res = await signup(form({ ...base, username, role: 'ngo', ngoName: `Org ${username}`, ngoId: '  ' }));
      expect(res.success).toBe(true);
    }
    const ids = (await User.find({ username: /^no-id-/ }).lean()).map((u) => u.ngoId);
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(id).toMatch(/^NGO-[0-9A-F]{8}$/);
    expect(new Set(ids).size).toBe(2);
  });
  it('keeps the NGO ID an NGO does enter, trimmed', async () => {
    await signup(form({ ...base, username: 'with-id', role: 'ngo', ngoName: 'With Id', ngoId: '  DARPAN-42 ' }));
    expect((await User.findOne({ username: 'with-id' })).ngoId).toBe('DARPAN-42');
  });
  // The form asks every applicant why they are registering, for the admin.
  it('keeps the reason an applicant gives for registering', async () => {
    await signup(form({ ...base, username: 'why', role: 'volunteer', registrationReason: '  I teach on weekends ' }));
    expect((await User.findOne({ username: 'why' })).registrationReason).toBe('I teach on weekends');
  });
  it('requires an NGO name for NGOs', async () => {
    const res = await signup(form({ ...base, username: 'nameless', role: 'ngo', ngoId: 'N-2' }));
    expect(res).toEqual({ success: false, message: 'NGO name is required' });
  });
  it('no longer accepts SPOC, employee or staff self-signup', async () => {
    for (const role of ['org_spoc', 'org_member', 'employee', 'admin']) {
      const res = await signup(form({ ...base, username: `self-${role}`, role }));
      expect(res).toEqual({ success: false, message: 'Invalid role selected' });
    }
    expect(await User.countDocuments({ username: /^self-/ })).toBe(0);
  });
});

describe('getAllUsers', () => {
  it('shows company, NGO and employer names', async () => {
    const w = await makeWorld();
    await actAs(w.admin);
    const { users } = await getAllUsers();
    const byName = Object.fromEntries(users.map((u) => [u.username, u]));
    expect(byName[w.spocA.username].companyName).toBe('Acme');
    expect(byName[w.ngo.username].ngoName).toBe('Green Earth');
    expect(users.every((u) => !('organizationName' in u))).toBe(true);
  });

  // Admins see every slot we store about a person (never the password hash).
  it('returns every stored detail an admin needs, without the password', async () => {
    const w = await makeWorld();
    const verifiedAt = new Date('2026-03-01T00:00:00Z');
    await User.updateOne({ _id: w.memberA._id }, { $set: {
      email: 'member@acme.test', emailVerifiedAt: verifiedAt, photoUrl: 'https://x/p.png',
      registrationReason: 'Team volunteering', totalVolunteerHours: 5, spocId: w.spocA._id, requiresNameUpdate: true,
    } });
    await User.updateOne({ _id: w.ngo._id }, { $set: { documents: [{ docType: '12A', label: '12A certificate', url: 'https://x/12a.pdf', status: 'verified' }] } });
    const event = await makeEvent(w.admin);
    await Attendance.create({ eventId: event._id, userId: w.memberA._id, companyId: w.companyA._id, attended: true, hoursContributed: 5 });
    await Attendance.create({ eventId: (await makeEvent(w.admin))._id, userId: w.memberA._id, companyId: w.companyA._id, attended: false, hoursContributed: 0 });

    await actAs(w.admin);
    const { users } = await getAllUsers();
    const byName = Object.fromEntries(users.map((u) => [u.username, u]));
    expect(users.every((u) => !('password' in u))).toBe(true);

    expect(byName[w.memberA.username]).toMatchObject({
      email: 'member@acme.test', emailVerified: true, photoUrl: 'https://x/p.png',
      registrationReason: 'Team volunteering', totalVolunteerHours: 5, eventsAttended: 1,
      createdByName: w.spocA.name, requiresNameUpdate: true,
    });
    expect(byName[w.memberA.username].updatedAt).toEqual(expect.any(String));
    expect(byName[w.volunteer.username]).toMatchObject({ email: '', emailVerified: false, eventsAttended: 0, createdByName: null });
    expect(byName[w.employee.username].role).toBe('employee');
    expect(byName[w.ngo.username].documents).toEqual([
      expect.objectContaining({ docType: '12A', label: '12A certificate', url: 'https://x/12a.pdf', status: 'verified' }),
    ]);
  });

  it('refuses the user list to employees', async () => {
    const w = await makeWorld();
    await actAs(w.employee);
    expect((await getAllUsers()).success).toBe(false);
  });
});
