'use client';

import { cldImage } from '@/lib/cloudinary';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner'
import { registerForEvent, registerForEventLoggedIn } from '@/app/actions';
import { Loader2, Calendar, MapPin, Users, Info, Upload, UserCheck, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import LoginLink from '@/components/LoginLink';
import { uploadFile } from '@/lib/uploadFile';

import { Badge } from '@/components/ui/badge';
// What someone who has already registered sees instead of the form, which the server
// would refuse a second time.
const REGISTERED = {
  approved: { title: "You're registered", text: 'Your place at this event is confirmed.' },
  pending: { title: 'Waiting for approval', text: 'You have registered. The organiser still has to approve it.' },
  rejected: { title: 'Registration not approved', text: 'Your registration for this event was not approved.' },
};

export default function EventRegisterClient({ event, currentUser, registeredCount = 0, spocCount = 0, spocRegistered = false, companyName, myRegistration = null }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);

  const isSpoc = currentUser?.role === 'org_spoc';
  const isOrgMember = currentUser?.role === 'org_member';
  const isGlobalEvent = !event.companyId; // not scoped to a company

  const spotsLeft = event.capacity ? Math.max(0, event.capacity - registeredCount) : null;
  const isFull = event.capacity ? registeredCount >= event.capacity : false;

  const { register, handleSubmit, formState: { errors }, watch } = useForm({
    defaultValues: {
      name: '', username: '', password: '',
      email: '', mobile: '', age: '',
      comment: '',
      volunteersCount: '1',
      volunteerNames: '',
    },
  });

  const volunteersCount = watch('volunteersCount');

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      if (currentUser) {
        const result = await registerForEventLoggedIn(
          event._id,
          data.comment,
          isSpoc ? parseInt(data.volunteersCount) || 1 : 1,
          isSpoc ? data.volunteerNames : ''
        );
        if (result.success) {
          toast.success('Registration submitted!', {
            description: result.status === 'approved'
              ? 'You are approved to join this event.'
              : 'Your registration is pending approval.',
          });
          // Only members and volunteers have an impact page; a SPOC sees the booking on Events.
          router.push(isSpoc ? '/events' : '/dashboard/my-impact');
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } else {
        if (!photoFile) {
          toast.error('Please upload a photo/ID');
          return;
        }
        const uploadedUrl = await uploadFile(photoFile, 'kindera/volunteers');
        
        const fd = new FormData();
        Object.entries(data).forEach(([k, v]) => fd.append(k, v));
        fd.append('photoUrl', uploadedUrl);

        const result = await registerForEvent(fd, event._id);
        
        if (result.success) {
          toast.success('Account created & Registered!');
          router.push('/login');
        } else {
          toast.error(result.message);
        }
      }
    } catch (error) {
      toast.error(error.message || 'An error occurred during registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata',
      weekday: 'short', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit'
    });
  };

  const start = new Date(event.date);
  const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
  const isEnded = new Date() > end;

  const isHost = currentUser && event.createdBy && event.createdBy._id.toString() === currentUser._id.toString();
  const isAdmin = currentUser && currentUser.role === 'admin';

  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-8">

      {/* Event Details Sidebar */}
      <div className="md:col-span-2 space-y-4">
        <Card className="border-emerald-100 shadow-sm bg-emerald-50/30 overflow-hidden">
          {event.imageUrl && (
            <div className="w-full h-40">
              <img src={cldImage(event.imageUrl, 1200)} alt={event.title} className="w-full h-full object-cover" />
            </div>
          )}
          <CardHeader>
            <CardTitle as="h1" className="text-xl text-brand">{event.title}</CardTitle>
            <CardDescription className="text-sm">
              {isGlobalEvent ? 'Open / Global Event' : 'Corporate Event'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-gray-700">{event.description}</p>
            <div className="pt-4 border-t border-emerald-100 space-y-2">
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                <span className="text-gray-700">{formatDate(event.date)}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                <span className="text-gray-700">{event.location}</span>
              </div>
              
              {(isHost || isAdmin) && (
                <div className="flex flex-col gap-1 pt-3 pb-1 border-t border-emerald-100/50 mt-3">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-gray-900 font-semibold">{registeredCount} volunteers registered</span>
                  </div>
                  {spocCount > 0 && (
                    <div className="text-xs text-gray-500 pl-6">
                      (Including teams from {spocCount} SPOC{spocCount > 1 ? 's' : ''})
                    </div>
                  )}
                </div>
              )}

              {event.capacity && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-start gap-2">
                    <Info className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                    <span className="text-gray-700">Capacity: {event.capacity} volunteers</span>
                  </div>
                  <div className="pl-6">
                    {isFull ? (
                      <Badge tone="danger">Event Full</Badge>
                    ) : (
                      <Badge tone="success">{spotsLeft} spot{spotsLeft !== 1 ? 's' : ''} remaining</Badge>
                    )}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Info box */}
        {isSpoc && isGlobalEvent && (
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-800">
              As a <strong>Corporate SPOC</strong>, you are registering on behalf of your team.
              Specify how many employees you are sending and their names/notes below.
            </p>
          </div>
        )}

        {isOrgMember && isGlobalEvent && (
          <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800">
              <strong>Your SPOC registers for global events</strong> on your team&apos;s behalf.
              Please contact your SPOC to be included in the registration for this event.
            </p>
          </div>
        )}

        {!isOrgMember && !isSpoc && currentUser && !myRegistration && (
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-800">
              Your registration will be sent to the event organiser for approval.
            </p>
          </div>
        )}
      </div>

      {/* Registration Form */}
      <div className="md:col-span-3">
        {isEnded ? (
          <Card className="shadow-lg border-0 ring-1 ring-gray-100 h-full flex items-center justify-center p-8 text-center">
            <div>
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Calendar className="w-8 h-8 text-gray-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Registration Closed</h3>
              <p className="text-gray-500">This event has already ended.</p>
            </div>
          </Card>

        ) : myRegistration ? (
          <Card className="shadow-lg border-0 ring-1 ring-gray-100 h-full flex items-center justify-center p-8 text-center">
            <div>
              <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <UserCheck className="w-8 h-8 text-emerald-600" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{(REGISTERED[myRegistration.status] || REGISTERED.pending).title}</h3>
              <p className="text-gray-500 mb-6 max-w-sm mx-auto text-sm">
                {(REGISTERED[myRegistration.status] || REGISTERED.pending).text}
                {isSpoc && myRegistration.volunteersCount > 1 && ` You are sending ${myRegistration.volunteersCount} employees.`}
              </p>
              <Button asChild>
                <Link href={isSpoc ? '/events' : '/dashboard/my-impact'}>{isSpoc ? 'Back to events' : 'Open My Impact'}</Link>
              </Button>
            </div>
          </Card>

        ) : isOrgMember && isGlobalEvent && !spocRegistered ? (
          /* Org Members cannot register for global events unless SPOC has registered */
          <Card className="shadow-lg border-0 ring-1 ring-amber-100 h-full flex items-center justify-center p-8 text-center">
            <div>
              <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <UserCheck className="w-8 h-8 text-amber-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">SPOC Registration Required</h3>
              <p className="text-gray-500 mb-6 max-w-sm mx-auto text-sm">
                For global events, your <strong>Corporate SPOC</strong> must first register on behalf of your team.
                Please reach out to your SPOC to express interest.
              </p>
              <Button
                onClick={() => router.push('/messages')}
                className="bg-brand hover:bg-brand-strong text-white"
              >
                Message Your SPOC
              </Button>
            </div>
          </Card>

        ) : (
          <Card className="shadow-lg border-0 ring-1 ring-gray-100">
            <CardHeader>
              <CardTitle>
                {isSpoc && isGlobalEvent ? 'Group Registration' : 'Volunteer Details'}
              </CardTitle>
              <CardDescription>
                {isSpoc && isGlobalEvent
                  ? `Registering as SPOC for ${companyName || 'your company'}`
                  : currentUser
                    ? 'Confirm your registration below.'
                    : 'Fill in your details to register for this event'}
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardContent className="space-y-5">

                {isOrgMember && isGlobalEvent && spocRegistered && (
                  <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex gap-3 text-emerald-800 text-sm mb-4">
                    <UserCheck className="w-5 h-5 flex-shrink-0 text-emerald-600" />
                    <div>
                      Your Corporate SPOC has registered your organization for this event! You can register individually below to join the team.
                    </div>
                  </div>
                )}

                {currentUser ? (
                  <>
                    {/* SPOC group booking fields */}
                    {isSpoc && isGlobalEvent && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="volunteersCount">
                            Number of Employees Sending *
                          </Label>
                          <Input
                            id="volunteersCount"
                            type="number"
                            min="1"
                            max={spotsLeft !== null ? spotsLeft : 500}
                            placeholder="e.g. 10"
                            {...register('volunteersCount', {
                              required: 'Please enter the number of volunteers',
                              min: { value: 1, message: 'Must send at least 1 employee' },
                              max: { value: spotsLeft !== null ? spotsLeft : 500, message: spotsLeft !== null ? `Only ${spotsLeft} spots remaining` : 'Exceeds capacity' }
                            })}
                          />
                          {errors.volunteersCount && (
                            <p className="text-xs text-red-500">{errors.volunteersCount.message}</p>
                          )}
                          <p className="text-xs text-gray-500">
                            How many employees from <strong>{companyName || 'your company'}</strong> will attend?
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="volunteerNames">
                            Employee Names / Notes (Optional)
                          </Label>
                          <textarea
                            id="volunteerNames"
                            className="w-full min-h-[90px] px-3 py-2 border rounded-md text-sm"
                            placeholder="e.g. John Smith, Priya Sharma, Rahul Gupta..."
                            {...register('volunteerNames')}
                          />
                          <p className="text-xs text-gray-500">
                            List names or add any notes for the organiser.
                          </p>
                        </div>

                        <div className="h-px bg-gray-100" />
                      </>
                    )}

                    {/* Comment / reason */}
                    <div className="space-y-2">
                      <Label htmlFor="comment">
                        {isSpoc && isGlobalEvent ? 'Message to Organiser (Optional)' : 'Why are you registering? (Optional)'}
                      </Label>
                      <textarea
                        id="comment"
                        className="w-full min-h-[80px] px-3 py-2 border rounded-md text-sm"
                        placeholder={isSpoc && isGlobalEvent
                          ? 'E.g. Our team specialises in community outreach...'
                          : 'E.g. I have experience with this kind of work...'}
                        {...register('comment')}
                      />
                    </div>

                    {isFull && (
                      <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg flex items-start gap-2.5 text-sm">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Event is at full capacity</p>
                          <p className="text-xs text-red-700 mt-0.5">We are no longer accepting new registrations for this event.</p>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-gray-500">
                      Registering as <strong>{currentUser.name}</strong>
                      {isSpoc && volunteersCount > 1 && (
                        <span> · Sending <strong>{volunteersCount} employees</strong></span>
                      )}
                    </p>
                  </>
                ) : (
                  /* Guest registration form */
                  <>
                    {isFull && (
                      <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg flex items-start gap-2.5 text-sm mb-4">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Event is at full capacity</p>
                          <p className="text-xs text-red-700 mt-0.5">We are no longer accepting new registrations for this event.</p>
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="name">Full Name *</Label>
                        <Input id="name" placeholder="Enter full name" disabled={isFull} {...register('name', { required: !isFull && 'Name is required' })} />
                        {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="age">Age</Label>
                        <Input id="age" type="number" placeholder="Enter age" disabled={isFull} {...register('age')} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="email">Email Address</Label>
                        <Input id="email" type="email" placeholder="Enter email address" disabled={isFull} {...register('email')} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="mobile">Phone Number *</Label>
                        <Input id="mobile" placeholder="Enter phone number" disabled={isFull} {...register('mobile', { required: !isFull && 'Phone is required' })} />
                        {errors.mobile && <p className="text-xs text-red-500">{errors.mobile.message}</p>}
                      </div>
                    </div>

                    <div className="h-px bg-gray-100 my-2" />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="username">Choose Username *</Label>
                        <Input id="username" placeholder="Choose a username" disabled={isFull} {...register('username', { required: !isFull && 'Username is required' })} />
                        {errors.username && <p className="text-xs text-red-500">{errors.username.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="password">Create Password *</Label>
                        <Input id="password" type="password" placeholder="••••••••" disabled={isFull} {...register('password', { required: !isFull && 'Password is required', minLength: { value: 6, message: 'Min 6 chars' } })} />
                        {errors.password && <p className="text-xs text-red-500">{errors.password.message}</p>}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Photo / ID *</Label>
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden border border-gray-200">
                          {photoFile ? (
                            <img src={URL.createObjectURL(photoFile)} alt="Preview" className="h-full w-full object-cover" />
                          ) : (
                            <Upload className="w-5 h-5 text-gray-500" />
                          )}
                        </div>
                        <Input
                          type="file" accept="image/*"
                          disabled={isFull}
                          onChange={e => setPhotoFile(e.target.files[0] || null)}
                          className="flex-1 text-sm file:mr-4 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                        />
                      </div>
                    </div>
                  </>
                )}
              </CardContent>

              <CardFooter className="flex flex-col gap-3">
                <Button
                  type="submit"
                  disabled={isSubmitting || isFull}
                  className={`w-full text-white py-6 text-lg ${isFull ? 'bg-gray-300 hover:bg-gray-300 cursor-not-allowed text-gray-500' : 'bg-brand hover:bg-brand-strong'}`}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Submitting...</span>
                  ) : isFull ? (
                    'Event Fully Booked'
                  ) : isSpoc && isGlobalEvent
                    ? `Register ${volunteersCount || 1} Employee${parseInt(volunteersCount) > 1 ? 's' : ''}`
                    : 'Complete Registration'}
                </Button>
                {!currentUser && (
                  <p className="text-center text-sm text-gray-500">
                    Already have an account? <LoginLink href={`/login?from=/events/${event._id}/register`} className="text-brand font-medium hover:underline">Log in</LoginLink>
                  </p>
                )}
              </CardFooter>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
