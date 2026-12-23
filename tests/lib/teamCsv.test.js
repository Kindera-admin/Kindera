import { describe, it, expect } from 'vitest';
import { teamCsv } from '@/lib/teamCsv';

describe('team export', () => {
  it('has the columns and values the team table shows, one row per member', () => {
    expect(teamCsv([
      { _id: '1', name: 'Asha "Ash" Rao', username: 'asha', totalVolunteerHours: 7.5, status: 'approved' },
      { _id: '2', name: 'Bo, Jr', username: 'bo', totalVolunteerHours: 0, status: 'rejected' },
    ])).toBe(
      '"Name","Username","Hours","Status"\n'
      + '"Asha ""Ash"" Rao","asha","7.5","approved"\n'
      + '"Bo, Jr","bo","0","rejected"\n',
    );
  });
  it('shows a member with no status as pending, like the table does', () => {
    expect(teamCsv([{ name: 'Cy', username: 'cy', totalVolunteerHours: 0 }])).toContain('"cy","0","pending"');
  });
});
