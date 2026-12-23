// The years to offer in a picker, newest first: the current year back to `first`.
export function yearsSince(first, now = new Date()) {
  const current = now.getFullYear();
  return Array.from({ length: current - first + 1 }, (_, i) => current - i);
}
