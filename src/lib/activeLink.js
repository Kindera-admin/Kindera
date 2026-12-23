// Pages whose address sits outside the menu section they belong to. The first section
// the person's own menu has is the one that lights up.
const BELONGS_TO = [
  ['/dashboard/attendance', ['/admin/events', '/events']],
  ['/events', ['/admin/events', '/events']],
  ['/admin/register', ['/admin/users']],
  ['/dashboard/team/generate', ['/admin/corporate', '/dashboard/team']],
  ['/admin/ngo-documents', ['/admin/ngo-partners']],
  ['/admin/directory', ['/admin/ngo-partners']],
];

const contains = (parent, pathname) => pathname === parent || pathname.startsWith(`${parent}/`);

// The menu link to light up for a page: its section, or else the longest link that
// contains it, so /admin/impact falls back to Dashboard.
export function activeHref(hrefs, pathname) {
  const sections = BELONGS_TO.find(([page]) => contains(page, pathname))?.[1] || [];
  return sections.find((href) => hrefs.includes(href))
    || hrefs.filter((href) => contains(href, pathname)).sort((a, b) => b.length - a.length)[0];
}
