'use client';

import { useState, Fragment } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Avatar from '@/components/Avatar';
import { fileHref } from '@/lib/storedFile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { deleteUser, updateUserStatus } from '@/app/actions';
import { useRouter } from 'next/navigation';
import { Download, Trash2, X } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import { useDialogA11y } from '@/hooks/useDialogA11y';

import PageHeader, { PAGE_WIDTH } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import StatusBadge from '@/components/StatusBadge';
import { csvDocument, csvDataUri } from '@/lib/csv';
function CertRow({ label, has, reg }) {
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0">
      <span className="text-sm font-medium text-gray-600">{label}</span>
      {has ? (
        <div className="text-right">
          <Badge tone="success">Yes</Badge>
          {reg && <p className="text-xs text-gray-500 mt-0.5">{reg}</p>}
        </div>
      ) : (
        <Badge tone="neutral">No</Badge>
      )}
    </div>
  );
}

const ROLE_LABELS = {
  admin: 'Administrator',
  employee: 'Kindera Employee',
  ngo: 'NGO',
  org_spoc: 'Company SPOC',
  org_member: 'Company Member',
  volunteer: 'Volunteer',
};
const roleLabel = (role) => ROLE_LABELS[role] || role;
const orgOf = (u) => u.companyName || u.ngoName || u.employerName || '';
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// One labelled value; an empty value reads "Not added" so admins can tell a gap from a zero.
function Field({ label, children, empty = 'Not added' }) {
  const blank = children === null || children === undefined || children === '';
  return (
    <div className="min-w-0">
      <dt className="text-gray-500 text-xs uppercase tracking-wide mb-0.5">{label}</dt>
      <dd className={`text-sm break-words ${blank ? 'text-gray-400' : 'font-medium text-gray-900'}`}>{blank ? empty : children}</dd>
    </div>
  );
}

// tel: needs the bare number; the label keeps the user's own formatting.
function PhoneLink({ value }) {
  return <a href={`tel:${value.replace(/[^+\d]/g, '')}`} className="text-brand underline underline-offset-4">{value}</a>;
}

function Section({ title, children }) {
  return (
    <section>
      <h3 className="text-xs uppercase tracking-wide text-gray-500 font-semibold mb-2">{title}</h3>
      {children}
    </section>
  );
}

function UserModal({ user, onClose, onStatusUpdate, isUpdatingStatus }) {
  const panelRef = useDialogA11y(true, onClose);
  const isNgo = user.role === 'ngo';
  const isCompany = user.role === 'org_spoc' || user.role === 'org_member';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-modal-title"
        className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={user.name || user.username} src={user.picture} className="size-11 rounded-full bg-brand/10 text-brand" />
            <div className="min-w-0">
              <h2 id="user-modal-title" className="text-lg font-bold truncate">{user.name}</h2>
              <p className="text-sm text-gray-500 truncate">@{user.username} · {roleLabel(user.role)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={user.status || 'pending'} />
            <button
              onClick={onClose}
              aria-label="Close"
              className="inline-flex items-center justify-center w-11 h-11 -mr-3 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-4 space-y-5 overflow-y-auto">
          <Section title="Contact">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Field label="Email">
                {user.email && (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <a href={`mailto:${user.email}`} className="text-brand underline underline-offset-4 break-all">{user.email}</a>
                    <Badge tone={user.emailVerified ? 'success' : 'warning'}>{user.emailVerified ? 'Verified' : 'Not verified'}</Badge>
                  </span>
                )}
              </Field>
              <Field label="Mobile">{user.mobile && <PhoneLink value={user.mobile} />}</Field>
              {(isNgo || user.role === 'org_spoc') && (
                <Field label="Contact person">
                  {(user.contactPersonName || user.contactPersonPhone) && (
                    <span>
                      {user.contactPersonName}
                      {user.contactPersonPhone && <>{user.contactPersonName && <br />}<PhoneLink value={user.contactPersonPhone} /></>}
                    </span>
                  )}
                </Field>
              )}
            </dl>
          </Section>

          <Section title="Account">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Field label="Full name">{user.name}</Field>
              <Field label="Username">{user.username}</Field>
              <Field label="Role">{roleLabel(user.role)}</Field>
              <Field label="Joined">{fmtDate(user.createdAt)}</Field>
              <Field label="Last updated">{fmtDate(user.updatedAt)}</Field>
              {user.role === 'org_member' && <Field label="Login created by" empty="Admin or Excel upload">{user.createdByName}</Field>}
              {user.requiresNameUpdate && <Field label="Name">Still the generated name; asked to update it on next sign-in</Field>}
            </dl>
          </Section>

          <Section title="Organisation">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {isCompany && <Field label="Company">{user.companyName}</Field>}
              {isNgo && <Field label="NGO name">{user.ngoName}</Field>}
              {isNgo && <Field label="NGO ID / Registration no.">{user.ngoId}</Field>}
              {user.role === 'volunteer' && <Field label="Employer">{user.employerName}</Field>}
              {!isCompany && !isNgo && user.role !== 'volunteer' && <Field label="Organisation">Kindera</Field>}
            </dl>
          </Section>

          <Section title="Activity">
            <dl className="grid grid-cols-3 gap-3">
              <Field label="Volunteer hours" empty="0">{user.totalVolunteerHours || ''}</Field>
              <Field label="Events attended" empty="0">{user.eventsAttended || ''}</Field>
              <Field label="Registrations" empty="0">{user.eventRegistrations?.length || ''}</Field>
            </dl>
          </Section>

          <Section title="Why they registered">
            {user.registrationReason
              ? <p className="text-sm text-gray-800 bg-gray-50 rounded-lg p-3 border">{user.registrationReason}</p>
              : <p className="text-sm text-gray-400">Not given (accounts created by an admin or SPOC, or before this was saved)</p>}
          </Section>

          {user.eventRegistrations && user.eventRegistrations.length > 0 && (
            <Section title="Event registrations">
              <ul className="divide-y rounded-lg border">
                {user.eventRegistrations.map((reg, idx) => (
                  <li key={idx} className="px-3 py-2 text-sm flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{reg.title || 'Deleted event'}</p>
                      <p className="text-xs text-gray-500">
                        {reg.organizerName}{reg.appliedAt && ` · applied ${fmtDate(reg.appliedAt)}`}{reg.volunteersCount > 1 && ` · ${reg.volunteersCount} people`}
                      </p>
                      {reg.comment && <p className="mt-1 text-xs italic text-gray-600">&quot;{reg.comment}&quot;</p>}
                    </div>
                    <StatusBadge status={reg.status} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {isNgo && (
            <Section title="Documents">
              {user.documents?.length > 0 ? (
                <ul className="divide-y rounded-lg border">
                  {user.documents.map((d, idx) => (
                    <li key={idx} className="px-3 py-2 text-sm flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <a href={fileHref(d.url, d.label)} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline underline-offset-4">{d.label}</a>
                        <p className="text-xs text-gray-500">{d.docType}{d.uploadedAt && ` · uploaded ${fmtDate(d.uploadedAt)}`}{d.adminNote && ` · ${d.adminNote}`}</p>
                      </div>
                      <StatusBadge status={d.status} />
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-400">No documents uploaded</p>}
            </Section>
          )}

          {isNgo && (
            <Section title="Certifications">
              <div className="rounded-lg border px-3">
                <CertRow label="12A" has={user.has12A} reg={user.reg12A} />
                <CertRow label="80G" has={user.has80G} reg={user.reg80G} />
                <CertRow label="FCRA" has={user.hasFCRA} reg={user.regFCRA} />
              </div>
            </Section>
          )}
        </div>

        {/* Footer — approve/reject actions */}
        {(user.status === 'pending' || user.status === 'rejected') && (
          <div className="px-6 py-4 border-t flex gap-3">
            <Button
              className="flex-1"
              onClick={() => onStatusUpdate(user._id, 'approved')}
              disabled={isUpdatingStatus}
            >
              {isUpdatingStatus ? 'Saving...' : 'Approve'}
            </Button>
            {user.status === 'pending' && (
              <Button
                variant="outline"
                className="flex-1 text-red-600 border-red-300 hover:bg-red-50"
                onClick={() => onStatusUpdate(user._id, 'rejected')}
                disabled={isUpdatingStatus}
              >
                Reject
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function UsersClient({ initialUsers = [], currentUserId }) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState(initialUsers);
  const [isDeleting, setIsDeleting] = useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(null);
  const [showConfirmation, setShowConfirmation] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [roleFilter, setRoleFilter] = useState('all');

  const roleCounts = users.reduce((acc, u) => ({ ...acc, [u.role]: (acc[u.role] || 0) + 1 }), {});
  const filteredUsers = users.filter(user => {
    if (roleFilter !== 'all' && user.role !== roleFilter) return false;
    const searchLower = searchTerm.trim().toLowerCase();
    if (!searchLower) return true;
    return [user.name, user.username, user.email, user.mobile, user.ngoId, user.companyName, user.ngoName, user.employerName]
      .some((v) => v && String(v).toLowerCase().includes(searchLower));
  });

  // Every stored slot except the password, one row per person in the current view.
  const exportCsv = () => {
    const csv = csvDocument(
      ['Name', 'Username', 'Role', 'Status', 'Email', 'Email verified', 'Mobile', 'Contact person', 'Contact person phone', 'Company', 'NGO name', 'NGO ID', 'Employer',
        'Volunteer hours', 'Events attended', 'Event registrations', 'Why they registered', 'Login created by',
        '12A', '12A no.', '80G', '80G no.', 'FCRA', 'FCRA no.', 'Documents', 'Joined', 'Last updated'],
      filteredUsers.map((u) => [
        u.name, u.username, roleLabel(u.role), u.status, u.email, u.email ? (u.emailVerified ? 'Yes' : 'No') : '', u.mobile, u.contactPersonName, u.contactPersonPhone,
        u.companyName || '', u.ngoName, u.ngoId || '', u.employerName,
        u.totalVolunteerHours || 0, u.eventsAttended || 0, u.eventRegistrations?.length || 0, u.registrationReason, u.createdByName || '',
        u.has12A ? 'Yes' : 'No', u.reg12A, u.has80G ? 'Yes' : 'No', u.reg80G, u.hasFCRA ? 'Yes' : 'No', u.regFCRA,
        (u.documents || []).map((d) => `${d.label} (${d.status})`).join('; '), fmtDate(u.createdAt), fmtDate(u.updatedAt),
      ]),
    );
    const link = document.createElement('a');
    link.setAttribute('href', csvDataUri(csv));
    link.setAttribute('download', `kindera_users_${roleFilter}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleConfirmDelete = (userId) => setShowConfirmation(userId);
  const handleCancelDelete = () => setShowConfirmation(null);

  const handleDelete = async (userId) => {
    if (userId === currentUserId) {
      toast.error('Cannot delete your own account');
      return;
    }
    setIsDeleting(userId);
    try {
      const formData = new FormData();
      formData.append('userId', userId);
      const result = await deleteUser(formData);
      if (result.success) {
        setUsers(prev => prev.filter(u => u._id !== userId));
        toast.success('User deleted', { description: 'User and all associated data have been removed' });
      } else {
        toast.error('Failed to delete user', { description: result.message || 'An error occurred' });
      }
    } catch {
      toast.error('Failed to delete user', { description: 'An unexpected error occurred' });
    } finally {
      setIsDeleting(null);
      setShowConfirmation(null);
    }
  };

  const handleStatusUpdate = async (userId, status) => {
    setIsUpdatingStatus(userId);
    try {
      const formData = new FormData();
      formData.append('userId', userId);
      formData.append('status', status);
      const result = await updateUserStatus(formData);
      if (result.success) {
        if (result.modifiedCount === 0) {
          toast.error('Update had no effect', { description: 'Status may already be set or user not found in DB.' });
        } else {
          setUsers(prev => prev.map(u => u._id === userId ? { ...u, status } : u));
          // Keep modal in sync
          setSelectedUser(prev => prev?._id === userId ? { ...prev, status } : prev);
          toast.success(status === 'approved' ? 'User approved' : 'User rejected');
        }
      } else {
        toast.error('Failed to update status', { description: result.message });
      }
    } catch {
      toast.error('Failed to update status', { description: 'An unexpected error occurred' });
    } finally {
      setIsUpdatingStatus(null);
    }
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin': return 'text-brand font-semibold';
      case 'ngo': return 'text-blue-600';
      case 'org_spoc': return 'text-green-600 font-semibold';
      case 'org_member': return 'text-green-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusBadge = (status) => <StatusBadge status={status || 'pending'} />;

  const pendingCount = users.filter(u => u.status === 'pending').length;

  return (
    <div className={PAGE_WIDTH}>
      {/* Modal */}
      {selectedUser && (
        <UserModal
          user={selectedUser}
          onClose={() => setSelectedUser(null)}
          onStatusUpdate={handleStatusUpdate}
          isUpdatingStatus={isUpdatingStatus === selectedUser._id}
        />
      )}

      <PageHeader
        title="Manage Users"
        description={pendingCount > 0 && <Badge tone="warning">{pendingCount} user{pendingCount > 1 ? 's' : ''} pending approval</Badge>}
        actions={<>
          <Button variant="outline" onClick={exportCsv} disabled={filteredUsers.length === 0}><Download className="w-4 h-4 mr-2" aria-hidden="true" />Export CSV</Button>
          <Button onClick={() => router.push('/admin/register')}>Register New User</Button>
        </>}
      />

      <Card className="mb-6">
        <CardHeader className="pb-2">
          <CardTitle>User Management</CardTitle>
          <CardDescription>Click a row to see everything stored about that person. Approve, export and manage every account.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="Search name, username, email, mobile, NGO ID or organisation..."
              aria-label="Search users"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-md"
            />
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-white px-3 text-sm"
            >
              <option value="all">All roles ({users.length})</option>
              {Object.keys(ROLE_LABELS).filter((r) => roleCounts[r]).map((r) => (
                <option key={r} value={r}>{roleLabel(r)} ({roleCounts[r]})</option>
              ))}
            </select>
          </div>

          {users.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No users found.</div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No users match your search.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Organisation</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>Certs</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((user) => (
                    <Fragment key={user._id}>
                      <TableRow
                        className="cursor-pointer hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-accent"
                        onClick={() => setSelectedUser(user)}
                        tabIndex={0}
                        aria-label={`View details for ${user.name}`}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedUser(user); }
                        }}
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar name={user.name || user.username} src={user.picture} className="size-9 rounded-full bg-brand/10 text-sm text-brand" />
                            <div>
                              <div className="font-medium">{user.name}</div>
                              <div className="text-xs text-gray-500 mt-0.5">@{user.username}</div>
                              {user.eventRegistrations && user.eventRegistrations.length > 0 && (
                                <div className="text-xs text-emerald-600 mt-0.5 font-medium">
                                  Registered for {user.eventRegistrations.length} event(s)
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {user.email ? (
                            <>
                              <a href={`mailto:${user.email}`} onClick={(e) => e.stopPropagation()} className="text-sm break-all text-brand underline underline-offset-4">{user.email}</a>
                              <div className={`text-xs ${user.emailVerified ? 'text-brand' : 'text-gray-500'}`}>{user.emailVerified ? 'Verified' : 'Not verified'}</div>
                            </>
                          ) : <span className="text-xs text-gray-400">Not added</span>}
                        </TableCell>
                        <TableCell>
                          <span className={getRoleColor(user.role)}>{roleLabel(user.role)}</span>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">{orgOf(user) || '—'}</div>
                          {user.ngoId && <div className="text-xs text-gray-500">{user.ngoId}</div>}
                        </TableCell>
                        <TableCell onClick={(e) => user.mobile && e.stopPropagation()}>{user.mobile ? <PhoneLink value={user.mobile} /> : <span className="text-xs text-gray-400">Not added</span>}</TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {user.has12A && <span className="px-1.5 py-0.5 rounded text-xs bg-green-100 text-green-700 font-medium">12A</span>}
                            {user.has80G && <span className="px-1.5 py-0.5 rounded text-xs bg-blue-100 text-blue-700 font-medium">80G</span>}
                            {user.hasFCRA && <span className="px-1.5 py-0.5 rounded text-xs bg-indigo-50 text-indigo-700 font-medium">FCRA</span>}
                            {!user.has12A && !user.has80G && !user.hasFCRA && <span className="text-gray-500 text-xs">—</span>}
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(user.status)}</TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-2 flex-wrap">
                            {user.status === 'pending' && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-green-600 border-green-300 hover:bg-green-50"
                                  onClick={() => handleStatusUpdate(user._id, 'approved')}
                                  disabled={isUpdatingStatus === user._id}
                                >
                                  {isUpdatingStatus === user._id ? '...' : 'Approve'}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-red-600 border-red-300 hover:bg-red-50"
                                  onClick={() => handleStatusUpdate(user._id, 'rejected')}
                                  disabled={isUpdatingStatus === user._id}
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                            {user.status === 'rejected' && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-green-600 border-green-300 hover:bg-green-50"
                                onClick={() => handleStatusUpdate(user._id, 'approved')}
                                disabled={isUpdatingStatus === user._id}
                              >
                                Approve
                              </Button>
                            )}
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleConfirmDelete(user._id)}
                            >
                              <Trash2 className="w-4 h-4 mr-2" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="bg-amber-50 border border-amber-200 rounded-md p-4 mt-8">
        <h3 className="text-amber-800 font-semibold mb-2">Warning</h3>
        <p className="text-amber-800">
          Deleting a user will also remove all their associated data, including reports. This action cannot be undone.
        </p>
      </div>

      <ConfirmModal
        isOpen={!!showConfirmation}
        onClose={() => !isDeleting && setShowConfirmation(null)}
        onConfirm={() => handleDelete(showConfirmation)}
        title="Delete User"
        message="Are you sure you want to delete this user? All their associated data will be removed. This action cannot be undone."
        confirmText="Delete User"
        confirmPhrase={users.find((u) => u._id === showConfirmation)?.username || ''}
        isLoading={!!isDeleting}
      />
    </div>
  );
}
