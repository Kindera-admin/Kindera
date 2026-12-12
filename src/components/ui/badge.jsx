import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Read-only state chip (DESIGN.md "Chips"): a pill with a tinted fill and the
// matching dark text. Tones are semantic; never use them as decoration.
const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      tone: {
        success: 'bg-brand-tint text-brand',
        warning: 'bg-amber-50 text-amber-800',
        danger: 'bg-red-50 text-red-700',
        info: 'bg-blue-50 text-blue-700',
        neutral: 'bg-gray-100 text-gray-700',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({ tone, className, ...props }) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export { badgeVariants };
