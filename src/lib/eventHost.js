// The NGO shown as "Hosted by" on an event an NGO created: its organisation
// name, else the account name. Null for events created by anyone else, or when
// the creator is not populated (deleted account or no populate).
export function ngoHostName(event) {
  if (event?.createdByRole !== 'ngo') return null;
  const creator = event.createdBy;
  if (!creator || typeof creator !== 'object') return null;
  const name = (creator.ngoName || creator.name || '').trim();
  return name || null;
}
