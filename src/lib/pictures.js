import connectDB from '@/lib/db';
import NGOPartner from '@/models/NGOPartner';
import { getCompaniesByIds } from '@/lib/company';

// The picture that stands for an account: an NGO login shows its partner card's logo and
// a SPOC their company's. It is looked up each time and never copied onto the account, so
// a changed or removed logo changes everywhere. A person's own photoUrl is left out on
// purpose: it can be an ID document, and only admins may see it.
export async function picturesFor(users) {
  const list = users.filter(Boolean);
  const ngoIds = list.filter((u) => u.role === 'ngo').map((u) => u._id);
  const spocs = list.filter((u) => u.role === 'org_spoc' && u.companyId);
  await connectDB();
  const [cards, companies] = await Promise.all([
    ngoIds.length ? NGOPartner.find({ loginUserId: { $in: ngoIds } }).select('loginUserId logoUrl').lean() : [],
    getCompaniesByIds(spocs.map((u) => u.companyId)),
  ]);
  const pictures = new Map(cards.map((c) => [String(c.loginUserId), c.logoUrl || '']));
  for (const u of spocs) pictures.set(String(u._id), companies.get(String(u.companyId))?.logoUrl || '');
  return (id) => pictures.get(String(id)) || '';
}

// The logo beside "Hosted by", for events whose creator is populated.
export async function hostLogosFor(events) {
  const hosts = events.filter((e) => e.createdByRole === 'ngo' && e.createdBy?._id);
  const pictureOf = await picturesFor(hosts.map((e) => ({ _id: e.createdBy._id, role: 'ngo' })));
  return (event) => (event.createdByRole === 'ngo' && event.createdBy?._id ? pictureOf(event.createdBy._id) : '');
}

// The picture beside your own name in the menu: your NGO's or your company's.
export async function menuPicture(user) {
  if (!user) return '';
  if (user.role === 'org_member') {
    return (await getCompaniesByIds([user.companyId])).get(String(user.companyId))?.logoUrl || '';
  }
  return (await picturesFor([user]))(user._id);
}
