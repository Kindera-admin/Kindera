import { csvDocument } from '@/lib/csv';

// The team table as a spreadsheet: the same four columns, for the members passed in.
export function teamCsv(members) {
  return csvDocument(
    ['Name', 'Username', 'Hours', 'Status'],
    members.map((m) => [m.name, m.username, m.totalVolunteerHours, m.status || 'pending']),
  );
}
