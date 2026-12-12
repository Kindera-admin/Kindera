import { HeartHandshake } from 'lucide-react';
import { cn } from '@/lib/utils';

// "Hosted by <NGO>" on events an NGO created. Renders nothing for other events.
export default function EventHost({ host, className }) {
  if (!host) return null;
  return (
    <p className={cn('flex items-center gap-1.5 text-sm text-ink-secondary', className)}>
      <HeartHandshake className="size-4 shrink-0 text-brand-accent" aria-hidden="true" />
      <span className="min-w-0 truncate">
        Hosted by <span className="font-semibold text-brand">{host}</span>
      </span>
    </p>
  );
}
