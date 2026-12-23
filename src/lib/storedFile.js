// PDF and Word files are stored without a type or a file name, so opened directly the
// browser saves something it cannot open. /api/file serves the same bytes with both.
export function fileHref(url, name = '') {
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/raw\/upload\//.test(url || '')) return url;
  return `/api/file?${new URLSearchParams({ url, name: name || '' })}`;
}
