// The ?from= page to open after login, or null when it isn't a page on this site.
// Browsers read "//host" and "/\host" as another site and drop tabs and line breaks,
// so all of those are refused.
export function safeReturnPath(from) {
  return typeof from === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(from) ? from : null;
}
