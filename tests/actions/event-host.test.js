import { describe, it, expect } from 'vitest';
import User from '@/models/User';
import { actAs } from '../helpers/auth.js';
import { makeWorld, makeEvent } from '../helpers/factories.js';
import { getEvents, getHomeEvents, getEventById } from '@/app/actions';
import { ngoHostName } from '@/lib/eventHost';

const hostByTitle = (events) => Object.fromEntries(events.map((e) => [e.title, e.host]));

describe('events created by an NGO name it as host', () => {
  async function setup() {
    const w = await makeWorld();
    const ngoEvent = await makeEvent(w.ngo, { title: 'NGO drive' });
    await makeEvent(w.admin, { title: 'Admin drive' });
    await makeEvent(w.spocA, { title: 'Company drive' });
    return { w, ngoEvent };
  }

  it('in the homepage list, for visitors who are not logged in', async () => {
    await setup();
    await actAs(null);
    expect(hostByTitle((await getHomeEvents()).events)).toEqual({
      'NGO drive': 'Green Earth', 'Admin drive': null, 'Company drive': null,
    });
  });

  it('in the events list and on the event page', async () => {
    const { w, ngoEvent } = await setup();
    await actAs(w.memberA);
    expect(hostByTitle((await getEvents('upcoming')).events)).toMatchObject({ 'NGO drive': 'Green Earth', 'Admin drive': null });
    expect((await getEventById(String(ngoEvent._id))).event.host).toBe('Green Earth');
  });

  it('falls back to the account name when the NGO has no organisation name', async () => {
    const { w } = await setup();
    await User.updateOne({ _id: w.ngo._id }, { $set: { ngoName: '' } });
    await actAs(null);
    const ngoName = (await User.findById(w.ngo._id).lean()).name;
    expect(hostByTitle((await getHomeEvents()).events)['NGO drive']).toBe(ngoName);
  });

  it('shows no host once the NGO account is deleted', async () => {
    const { w } = await setup();
    await User.deleteOne({ _id: w.ngo._id });
    await actAs(null);
    expect(hostByTitle((await getHomeEvents()).events)['NGO drive']).toBeNull();
  });
});

describe('ngoHostName', () => {
  it('only names NGO-created events with a populated creator', () => {
    expect(ngoHostName({ createdByRole: 'ngo', createdBy: { ngoName: ' Seva ', name: 'x' } })).toBe('Seva');
    expect(ngoHostName({ createdByRole: 'admin', createdBy: { name: 'Admin' } })).toBeNull();
    expect(ngoHostName({ createdByRole: 'ngo', createdBy: 'an-unpopulated-id' })).toBeNull();
    expect(ngoHostName({ createdByRole: 'ngo', createdBy: { ngoName: '  ', name: '' } })).toBeNull();
    expect(ngoHostName(null)).toBeNull();
  });
});
