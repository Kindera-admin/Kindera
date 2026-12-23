// Attendance is marked once an event has started, so the latest one to start comes
// first, back through older ones. Upcoming events follow, soonest first.
export function attendanceOrder(events, now = new Date()) {
  const time = (e) => new Date(e.date).getTime();
  const started = events.filter((e) => time(e) <= now.getTime()).sort((a, b) => time(b) - time(a));
  const upcoming = events.filter((e) => time(e) > now.getTime()).sort((a, b) => time(a) - time(b));
  return [...started, ...upcoming];
}
