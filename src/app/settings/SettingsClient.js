'use client';

import { cldImage } from '@/lib/cloudinary';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { User, Loader2, Building2, ImagePlus, X, Lock, Mail, MailCheck } from 'lucide-react';
import { uploadFile } from '@/lib/uploadFile';
import useAuthStore from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { updateProfileName, updatePassword, updateEmail } from '@/app/actions';
import { sendVerificationEmail } from '@/app/actions/email-auth';
import { updateCompanyLogo } from '@/app/actions/companies';

import PageHeader, { FORM_WIDTH } from '@/components/PageHeader';
import ContactDetailsCard from './ContactDetailsCard';
// The save already refreshes the page, but the menu sits in its own Suspense boundary and
// now and then was not redrawn for seconds, so it is told directly.
const showInMenu = (change) => useAuthStore.setState(({ user }) => ({ user: user && { ...user, ...change } }));

export default function SettingsClient({ user, companyLogo = '' }) {
  const router = useRouter();
  
  // Nickname State
  const [name, setName] = useState(user.name || '');
  const [isUpdatingName, setIsUpdatingName] = useState(false);

  const handleUpdateName = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    setIsUpdatingName(true);
    const res = await updateProfileName(name);
    setIsUpdatingName(false);

    if (res.success) {
      showInMenu({ name: name.trim() });
      toast.success('Nickname updated successfully!');
      router.refresh();
    } else {
      toast.error(res.message || 'Failed to update nickname');
    }
  };

  // Email State
  const [email, setEmail] = useState(user.email || '');
  const [savedEmail, setSavedEmail] = useState(user.email || '');
  const [emailVerified, setEmailVerified] = useState(!!user.emailVerified);
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
  const [isSendingVerify, setIsSendingVerify] = useState(false);

  const sendVerification = async () => {
    setIsSendingVerify(true);
    const res = await sendVerificationEmail();
    setIsSendingVerify(false);
    if (res.success) toast.success(res.message);
    else toast.error(res.message);
  };

  const handleUpdateEmail = async (e) => {
    e.preventDefault();

    setIsUpdatingEmail(true);
    const res = await updateEmail(email);
    setIsUpdatingEmail(false);

    if (res.success) {
      const changed = res.email !== savedEmail;
      setEmail(res.email);
      setSavedEmail(res.email);
      setEmailVerified(!!res.verified);
      if (!res.email) toast.success('Email removed');
      else if (!changed) toast.success('Email saved');
      else {
        toast.success('Email updated');
        if (!res.verified) await sendVerification();
      }
      router.refresh();
    } else {
      toast.error(res.message || 'Failed to update email');
    }
  };

  // Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) return;

    setIsUpdatingPassword(true);
    const res = await updatePassword(currentPassword, newPassword);
    setIsUpdatingPassword(false);

    if (res.success) {
      toast.success('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
    } else {
      toast.error(res.message || 'Failed to update password');
    }
  };

  const [logo, setLogo] = useState(companyLogo);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    setIsUploadingLogo(true);
    const toastId = toast.loading('Uploading logo...');

    try {
      const url = await uploadFile(file, 'kindera/organization-logos');
      const saveRes = await updateCompanyLogo(url);
      if (saveRes.success) {
        setLogo(url);
        showInMenu({ picture: url });
        toast.success('Organization logo updated!', { id: toastId });
      } else {
        throw new Error(saveRes.message);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to upload logo', { id: toastId });
    } finally {
      setIsUploadingLogo(false);
      e.target.value = ''; // Reset input
    }
  };

  const handleRemoveLogo = async () => {
    setIsUploadingLogo(true);
    const toastId = toast.loading('Removing logo...');
    try {
      const saveRes = await updateCompanyLogo('');
      if (saveRes.success) {
        setLogo('');
        showInMenu({ picture: '' });
        toast.success('Organization logo removed!', { id: toastId });
      } else {
        throw new Error(saveRes.message);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to remove logo', { id: toastId });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  return (
    <div className={`${FORM_WIDTH} space-y-6`}>
      <PageHeader title="Settings" description="Manage your profile and security preferences." className="mb-2" />

      <div>
        {/* Profile Settings */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <User className="w-5 h-5 text-brand-accent" /> Profile
            </CardTitle>
            <CardDescription>Update your display name.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateName} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="nickname">Nickname / Full Name</Label>
                <Input
                  id="nickname"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>
              <Button type="submit" disabled={isUpdatingName} className="w-full bg-brand hover:bg-brand-strong">
                {isUpdatingName && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Update Name
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Email Settings */}
        <Card className="shadow-sm mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Mail className="w-5 h-5 text-brand-accent" /> Email
            </CardTitle>
            <CardDescription>Used for event updates, notifications and resetting your password.</CardDescription>
          </CardHeader>
          <CardContent>
            {savedEmail && (
              <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-lg p-3 text-sm ${emailVerified ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'}`}>
                {emailVerified ? (
                  <span className="inline-flex items-center gap-2"><MailCheck className="w-4 h-4" aria-hidden="true" /> Verified</span>
                ) : (
                  <>
                    <span>Not verified yet — check your inbox for the link. Until then it can&apos;t be used to reset your password.</span>
                    <Button type="button" variant="outline" onClick={sendVerification} disabled={isSendingVerify} className="h-11 bg-white">
                      {isSendingVerify && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Send verification link
                    </Button>
                  </>
                )}
              </div>
            )}
            <form onSubmit={handleUpdateEmail} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Add your email"
                  maxLength={254}
                />
              </div>
              <Button type="submit" disabled={isUpdatingEmail} className="w-full h-11 bg-brand hover:bg-brand-strong">
                {isUpdatingEmail && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Email
              </Button>
            </form>
          </CardContent>
        </Card>

        <ContactDetailsCard user={user} />

        {/* Password Settings */}
        <Card className="shadow-sm mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="w-5 h-5 text-gray-500" /> Security
            </CardTitle>
            <CardDescription>Update your password.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current Password</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  required
                  minLength={6}
                />
              </div>
              <Button type="submit" disabled={isUpdatingPassword || !currentPassword || !newPassword} className="w-full bg-gray-900 hover:bg-gray-800 text-white">
                {isUpdatingPassword && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Change Password
              </Button>
            </form>
          </CardContent>
        </Card>
        
        {/* Organization Logo Settings (SPOC only) */}
        {user.role === 'org_spoc' && (
          <Card className="shadow-sm mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building2 className="w-5 h-5 text-data-blue" /> Corporate Branding
              </CardTitle>
              <CardDescription>Upload your organization logo to display on volunteer certificates.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {logo ? (
                  <div className="relative inline-block border rounded-lg p-2 bg-gray-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cldImage(logo, 400)} alt="Organization Logo" className="h-24 object-contain" />
                    <button
                      onClick={handleRemoveLogo}
                      disabled={isUploadingLogo}
                      className="hit-target absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-1 hover:bg-red-200 transition-colors"
                      title="Remove logo"
                      aria-label="Remove logo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-gray-200 rounded-lg p-8 text-center bg-gray-50">
                    <ImagePlus className="w-8 h-8 text-gray-500 mx-auto mb-2" />
                    <p className="text-sm text-gray-500 mb-4">No logo uploaded yet</p>
                  </div>
                )}
                
                <div className="flex items-center gap-4">
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    disabled={isUploadingLogo}
                    className="max-w-xs cursor-pointer"
                    id="logo-upload"
                  />
                  {isUploadingLogo && <Loader2 className="w-5 h-5 animate-spin text-gray-500" />}
                </div>
                <p className="text-xs text-gray-500">Recommended size: 400x150px. Max 4MB.</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
