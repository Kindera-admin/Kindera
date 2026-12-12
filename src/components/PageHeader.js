import { cn } from '@/lib/utils';

// Page width for signed-in product pages (DESIGN.md "Layout").
export const PAGE_WIDTH = 'mx-auto w-full max-w-6xl';
// Single-column form pages (create event, settings, submit report).
export const FORM_WIDTH = 'mx-auto w-full max-w-2xl';

// Layout of the header row: title on the left, actions on the right, stacked on phones.
export const PAGE_HEADER_ROW = 'mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between';

// The one page title for product pages (DESIGN.md "Headline": Inter 700, 1.875rem).
export function PageTitle({ title, description, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <h1 className="text-balance text-3xl font-bold tracking-tight text-ink">{title}</h1>
      {description && <div className="mt-1 max-w-prose text-sm text-ink-secondary sm:text-base">{description}</div>}
    </div>
  );
}

export default function PageHeader({ title, description, actions, className }) {
  return (
    <header className={cn(PAGE_HEADER_ROW, className)}>
      <PageTitle title={title} description={description} />
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
