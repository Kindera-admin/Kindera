import { describe, it, expect } from 'vitest';
import User from '@/models/User';
import { actAs } from '../helpers/auth.js';
import { makeWorld } from '../helpers/factories.js';
import { updateContactDetails, getAllUsers } from '@/app/actions';

const fresh = (u) => User.findById(u._id).lean();

describe('updateContactDetails', () => {
  it('lets an NGO set its mobile and the contact person who represents it', async () => {
    const w = await makeWorld();
    await actAs(w.ngo);
    const res = await updateContactDetails({ mobile: ' +91 98000 00001 ', contactPersonName: '  Meera Rao ', contactPersonPhone: '98000-00002' });
    expect(res.success).toBe(true);
    expect(await fresh(w.ngo)).toMatchObject({ mobile: '+91 98000 00001', contactPersonName: 'Meera Rao', contactPersonPhone: '98000-00002' });
  });

  it('lets a company SPOC set a contact person too', async () => {
    const w = await makeWorld();
    await actAs(w.spocA);
    expect((await updateContactDetails({ mobile: '', contactPersonName: 'HR Desk', contactPersonPhone: '' })).success).toBe(true);
    expect(await fresh(w.spocA)).toMatchObject({ contactPersonName: 'HR Desk', contactPersonPhone: '' });
  });

  it('lets a volunteer set mobile and employer, but ignores contact-person fields', async () => {
    const w = await makeWorld();
    await actAs(w.volunteer);
    await updateContactDetails({ mobile: '9800000003', employerName: ' Freelance ', contactPersonName: 'Nope', contactPersonPhone: '1234567' });
    const v = await fresh(w.volunteer);
    expect(v).toMatchObject({ mobile: '9800000003', employerName: 'Freelance' });
    expect(v.contactPersonName ?? '').toBe('');
    expect(v.contactPersonPhone ?? '').toBe('');
  });

  it('only changes the employer for volunteers', async () => {
    const w = await makeWorld();
    await actAs(w.ngo);
    await updateContactDetails({ mobile: '', employerName: 'Someone Else' });
    expect((await fresh(w.ngo)).employerName ?? '').toBe('');
  });

  it('refuses a phone number that is not a phone number, changing nothing', async () => {
    const w = await makeWorld();
    await actAs(w.ngo);
    for (const bad of [{ mobile: 'call me' }, { mobile: '12' }, { contactPersonPhone: '<script>' }, { mobile: '1'.repeat(25) }]) {
      const res = await updateContactDetails({ mobile: '', contactPersonName: 'X', contactPersonPhone: '', ...bad });
      expect(res.success).toBe(false);
    }
    expect((await fresh(w.ngo)).contactPersonName ?? '').toBe('');
  });

  it('refuses names over 100 characters and logged-out callers', async () => {
    const w = await makeWorld();
    await actAs(w.ngo);
    expect((await updateContactDetails({ contactPersonName: 'a'.repeat(101) })).success).toBe(false);
    await actAs(null);
    expect((await updateContactDetails({ mobile: '9800000004' })).success).toBe(false);
  });

  it('shows the contact person to admins', async () => {
    const w = await makeWorld();
    await User.updateOne({ _id: w.ngo._id }, { $set: { contactPersonName: 'Meera Rao', contactPersonPhone: '98000-00002' } });
    await actAs(w.admin);
    const { users } = await getAllUsers();
    expect(users.find((u) => u.username === w.ngo.username)).toMatchObject({ contactPersonName: 'Meera Rao', contactPersonPhone: '98000-00002' });
  });
});
