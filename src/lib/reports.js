// NGO reports are for the NGO that sent them and for admins. Which reports an NGO sees
// is narrowed to its own ngoId where they are read.
export function canUseReports(user) {
  return user?.role === 'admin' || user?.role === 'ngo';
}
