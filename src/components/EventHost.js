import { HeartHandshake } from 'lucide-react';
import Avatar from '@/components/Avatar';
import { cn } from '@/lib/utils';

// "Hosted by <NGO>", with the NGO's logo when it has one, on events an NGO created. Renders nothing for other events.
export default function EventHost({ host, logo, className }) {
  if (!host) return null;
  return (
    <p className={cn('flex items-center gap-1.5 text-sm text-ink-secondary', className)}>
      {logo
        ? <Avatar name={host} src={logo} className="size-6 rounded" />
        : <HeartHandshake className="size-4 shrink-0 text-brand-accent" aria-hidden="true" />}
      <span className="min-w-0 truncate">
        Hosted by <span className="font-semibold text-brand">{host}</span>
      </span>
    </p>
  );
}
