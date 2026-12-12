import crypto from 'node:crypto';
import User from '@/models/User';

// An NGO's registration number is optional to enter, but every NGO account still
// needs a unique ngoId: monthly reports are keyed by it. A blank one is replaced
// by a generated internal id such as NGO-3F9A1C2B.
export function generateNgoId() {
  return `NGO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

// The NGO ID to store for a new NGO account: the one entered (trimmed), or a
// generated id that no account uses yet.
export async function ngoIdFor(entered) {
  const clean = String(entered ?? '').trim();
  if (clean) return clean;
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = generateNgoId();
    if (!(await User.exists({ ngoId: id }))) return id;
  }
  throw new Error('Could not generate a unique NGO ID');
}
