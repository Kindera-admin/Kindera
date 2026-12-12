import { Badge } from '@/components/ui/badge';

// One colour and label per state, everywhere in the app: approvals, documents,
// registrations, event lifecycle and attendance all read the same.
const STATUSES = {
  // approval / review
  pending: { tone: 'warning', label: 'Pending' },
  approved: { tone: 'success', label: 'Approved' },
  rejected: { tone: 'danger', label: 'Rejected' },
  verified: { tone: 'success', label: 'Verified' },
  // event status and lifecycle
  upcoming: { tone: 'info', label: 'Upcoming' },
  live: { tone: 'success', label: 'Live', dot: true },
  ongoing: { tone: 'success', label: 'Ongoing', dot: true },
  ended: { tone: 'neutral', label: 'Ended' },
  completed: { tone: 'neutral', label: 'Completed' },
  cancelled: { tone: 'danger', label: 'Cancelled' },
  // attendance
  attended: { tone: 'success', label: 'Attended' },
  absent: { tone: 'neutral', label: 'Absent' },
  // companies
  active: { tone: 'success', label: 'Active' },
  archived: { tone: 'neutral', label: 'Archived' },
};

export default function StatusBadge({ status, label, className }) {
  const key = String(status || '').toLowerCase();
  const cfg = STATUSES[key] || { tone: 'neutral', label: status ? key.charAt(0).toUpperCase() + key.slice(1) : 'Unknown' };
  return (
    <Badge tone={cfg.tone} className={className}>
      {cfg.dot && <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" aria-hidden="true" />}
      {label || cfg.label}
    </Badge>
  );
}
