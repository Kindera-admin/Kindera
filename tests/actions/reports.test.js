import { describe, it, expect, beforeEach } from 'vitest';
import Report from '@/models/Report';
import { actAs } from '../helpers/auth.js';
import { makeUser, makeWorld } from '../helpers/factories.js';
import { getReports, getReportById, submitReport } from '@/app/actions';

const figures = { month: '2026-11', peopleHelped: 120, eventsConducted: 3, fundsUtilized: 4500 };
const form = (ngoId, month = '2026-12') => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...figures, ngoId, month })) fd.append(k, String(v));
  return fd;
};

describe('who can use NGO reports', () => {
  let w, otherNgo, mine, theirs;
  beforeEach(async () => {
    w = await makeWorld();
    otherNgo = await makeUser('ngo');
    mine = await Report.create({ ...figures, ngoId: w.ngo.ngoId });
    theirs = await Report.create({ ...figures, ngoId: otherNgo.ngoId });
  });

  it('refuses every other role, and signed-out visitors, on reading and submitting', async () => {
    for (const who of [w.employee, w.spocA, w.memberA, w.volunteer, null]) {
      await actAs(who);
      const list = await getReports();
      expect(list.success, who?.role).toBe(false);
      expect(list.reports).toBeUndefined();
      const one = await getReportById(String(mine._id));
      expect(one.success, who?.role).toBe(false);
      expect(one.report).toBeUndefined();
      expect((await submitReport(form(w.ngo.ngoId))).success, who?.role).toBe(false);
    }
    expect(await Report.countDocuments()).toBe(2);
  });

  it('shows an NGO only its own reports, whatever it asks for', async () => {
    await actAs(w.ngo);
    const list = await getReports('', otherNgo.ngoId);
    expect(list.reports.map((r) => r._id)).toEqual([String(mine._id)]);
    expect((await getReportById(String(mine._id))).success).toBe(true);
    expect((await getReportById(String(theirs._id))).success).toBe(false);
  });

  it('lets an NGO submit for itself and not for another NGO', async () => {
    await actAs(w.ngo);
    expect((await submitReport(form(otherNgo.ngoId))).success).toBe(false);
    expect((await submitReport(form(w.ngo.ngoId))).success).toBe(true);
    expect(await Report.countDocuments({ month: '2026-12' })).toBe(1);
  });

  it('shows an admin every report and lets them submit one', async () => {
    await actAs(w.admin);
    expect((await getReports()).count).toBe(2);
    expect((await getReportById(String(theirs._id))).success).toBe(true);
    expect((await submitReport(form(w.ngo.ngoId))).success).toBe(true);
  });
});
