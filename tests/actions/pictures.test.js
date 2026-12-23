import { describe, it, expect, beforeEach } from 'vitest';
import NGOPartner from '@/models/NGOPartner';
import User from '@/models/User';
import Message from '@/models/Message';
import Attendance from '@/models/Attendance';
import { menuPicture } from '@/lib/pictures';
import { actAs } from '../helpers/auth.js';
import { makeWorld, makePartner, makeEvent } from '../helpers/factories.js';
import {
  getAdminImpactStats, getAllCorporateStats, getAllNGODocuments, getAllUsers, getChatContacts,
  getDetailedDirectoryStats, getEvents, getHomeEvents, getMessages, updateNGOPartner,
} from '@/app/actions';
import { updateCompanyLogo } from '@/app/actions/companies';

const COMPANY = 'https://res.cloudinary.com/x/image/upload/v1/company.png';
const NGO = 'https://res.cloudinary.com/x/image/upload/v1/ngo.png';
const byId = (rows, id, key = '_id') => rows.find((r) => r[key] === String(id));

describe('a company or NGO picture is the same everywhere', () => {
  let w, partner;
  beforeEach(async () => {
    w = await makeWorld();
    partner = await makePartner({ name: 'Green Earth', loginUserId: w.ngo._id, logoUrl: NGO });
    await actAs(w.admin);
    await updateCompanyLogo(COMPANY, String(w.companyA._id));
  });

  // What each admin screen shows for company A and the NGO.
  const adminScreens = async () => {
    const [overview, directory, documents, contacts, users] = [
      await getAllCorporateStats(), await getDetailedDirectoryStats(), await getAllNGODocuments(), await getChatContacts(), await getAllUsers(),
    ];
    return {
      company: [
        byId(overview.orgs, w.companyA._id, 'companyId').logoUrl,
        byId(directory.spocs, w.spocA._id).companyLogo,
        byId(contacts.contacts, w.spocA._id).picture,
        byId(users.users, w.spocA._id).picture,
      ],
      ngo: [
        byId(directory.ngos, w.ngo._id).logoUrl,
        byId(documents.ngos, w.ngo._id).logoUrl,
        byId(contacts.contacts, w.ngo._id).picture,
        byId(users.users, w.ngo._id).picture,
      ],
      other: byId(overview.orgs, w.companyB._id, 'companyId').logoUrl,
    };
  };

  it('on every admin screen, and follows a change and a removal', async () => {
    expect(await adminScreens()).toEqual({ company: Array(4).fill(COMPANY), ngo: Array(4).fill(NGO), other: '' });
    await updateCompanyLogo(`${COMPANY}2`, String(w.companyA._id));
    expect((await adminScreens()).company).toEqual(Array(4).fill(`${COMPANY}2`));
    await updateCompanyLogo('', String(w.companyA._id));
    expect((await adminScreens()).company).toEqual(Array(4).fill(''));
  });

  it('in the menu of the people it belongs to, and nobody else', async () => {
    expect(await menuPicture(w.spocA)).toBe(COMPANY);
    expect(await menuPicture(w.memberA)).toBe(COMPANY);
    expect(await menuPicture(w.ngo)).toBe(NGO);
    for (const who of [w.spocB, w.admin, w.employee, w.volunteer, null]) expect(await menuPicture(who)).toBe('');
  });

  it('beside the NGO that hosts an event, for visitors too', async () => {
    await makeEvent(w.ngo, { title: 'NGO drive' });
    await makeEvent(w.admin, { title: 'Admin drive' });
    await actAs(null);
    for (const { events } of [await getHomeEvents(), await getEvents()]) {
      expect(Object.fromEntries(events.map((e) => [e.title, e.hostLogo]))).toEqual({ 'NGO drive': NGO, 'Admin drive': '' });
    }
  });

  it('in the top companies of the impact page', async () => {
    const event = await makeEvent(w.admin);
    await Attendance.create({ eventId: event._id, userId: w.memberA._id, companyId: w.companyA._id, attended: true, hoursContributed: 2, markedBy: w.admin._id, markedAt: new Date() });
    const { stats } = await getAdminImpactStats();
    expect(stats.topOrgs).toEqual([expect.objectContaining({ name: 'Acme', logoUrl: COMPANY })]);
  });

  it("does not put a person's own upload, which may be an ID, in front of anyone but admins", async () => {
    await User.updateOne({ _id: w.memberA._id }, { photoUrl: 'https://res.cloudinary.com/x/image/upload/v1/id-card.png' });
    await Message.create({ sender: w.memberA._id, receiver: w.spocA._id, content: 'Hello' });
    await actAs(w.spocA);
    const seen = JSON.stringify([await getChatContacts(), await getMessages(String(w.memberA._id))]);
    expect(seen).toContain('Hello');
    expect(seen).not.toContain('id-card');
  });

  it('can be removed from an NGO, and is kept when the form does not touch it', async () => {
    const form = (extra = {}) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ name: 'Green Earth', description: 'desc', ...extra })) fd.append(k, v);
      return fd;
    };
    expect((await updateNGOPartner(String(partner._id), form())).partner.logoUrl).toBe(NGO);
    expect((await updateNGOPartner(String(partner._id), form({ removeLogo: 'true' }))).partner.logoUrl).toBe('');
    expect((await NGOPartner.findById(partner._id)).logoUrl).toBe('');
  });
});
