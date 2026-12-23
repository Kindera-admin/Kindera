// Partner websites are often typed without https://, which a browser reads as a page of
// this site.
export function webAddress(typed) {
  const address = typed.trim();
  return /^https?:\/\//i.test(address) ? address : `https://${address}`;
}
