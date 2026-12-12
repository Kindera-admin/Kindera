'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Event from '@/models/Event';
import { isValidObjectId } from 'mongoose';
import { canSeeEvent, canManageEvent, getCompaniesByIds, isCorporate } from '@/lib/company';
import { normalizeEmail, isValidEmail } from '@/lib/email';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { EMAIL_INVALID, emailTakenByOther } from '@/lib/accountEmail';

export async function getMyRegisteredEventIds() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: true, approvedEventIds: [], pendingEventIds: [] };
    await connectDB();
    const user = await User.findById(currentUser._id).select('eventRegistrations').lean();
    const approvedEventIds = (user?.eventRegistrations || [])
      .filter(r => r.status === 'approved')
      .map(r => r.eventId.toString());
    const pendingEventIds = (user?.eventRegistrations || [])
      .filter(r => r.status === 'pending')
      .map(r => r.eventId.toString());
    return { success: true, approvedEventIds, pendingEventIds };
  } catch (error) {
    return { success: true, approvedEventIds: [], pendingEventIds: [] };
  }
}

export async function getPendingEventRegistrations() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const currentUser = await getCurrentUser();

    // Admin: all events. SPOC: every event of their company. Others: events they created.
    let eventQuery = { createdBy: currentUser._id };
    if (currentUser.role === 'admin') eventQuery = {};
    else if (currentUser.role === 'org_spoc' && currentUser.companyId) eventQuery = { companyId: currentUser.companyId };
    const userEvents = await Event.find(eventQuery).select('_id title').lean();
    const eventIds = userEvents.map(e => e._id);

    // Find all users who have at least one pending registration for these events
    const users = await User.find({
      'eventRegistrations.status': 'pending',
      'eventRegistrations.eventId': { $in: eventIds }
    }).populate('eventRegistrations.eventId', 'title').lean();
    const companies = await getCompaniesByIds(users.map((u) => u.companyId));

    // Flatten and format the response: one entry per pending registration
    const pendingRegistrations = [];
    users.forEach(user => {
      user.eventRegistrations.forEach(reg => {
        if (reg.status === 'pending' && reg.eventId && eventIds.some(id => id.toString() === reg.eventId._id.toString())) {
          pendingRegistrations.push({
            _id: user._id.toString(),
            name: user.name,
            username: user.username,
            role: user.role,
            companyName: companies.get(String(user.companyId))?.name || '',
            mobile: user.mobile || '',
            email: user.email || '',
            age: user.age || null,
            photoUrl: user.photoUrl || '',
            registrationReason: reg.comment || '',
            volunteersCount: reg.volunteersCount || 1,
            volunteerNames: reg.volunteerNames || '',
            registeredForEvent: {
              _id: reg.eventId._id.toString(),
              title: reg.eventId.title
            }
          });
        }
      });
    });

    return {
      success: true,
      users: pendingRegistrations
    };
  } catch (error) {
    console.error('Error fetching pending registrations:', error);
    return { success: false, message: error.message };
  }
}

export async function registerForEvent(formData, eventId) {
  try {
    await connectDB();
    
    if (!isValidObjectId(eventId)) return { success: false, message: 'Event not found' };

    const event = await Event.findById(eventId);
    // Guests are logged out, so they can only see public events. Anything else behaves as missing.
    if (!event || !canSeeEvent(null, event)) return { success: false, message: 'Event not found' };

    const start = new Date(event.date);
    const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
    if (new Date() > end) {
      return { success: false, message: 'Registration is closed. This event has ended.' };
    }

    // Capacity check
    if (event.capacity) {
      const registeredUsers = await User.find({ 'eventRegistrations.eventId': eventId, 'eventRegistrations.status': { $in: ['pending', 'approved'] } });
      const totalRegistered = registeredUsers.reduce((sum, u) => {
        const reg = u.eventRegistrations.find(r => r.eventId.toString() === eventId.toString());
        return sum + (reg ? (reg.volunteersCount || 1) : 0);
      }, 0);
      if (totalRegistered >= event.capacity) {
        return { success: false, message: 'This event is fully booked. No spots remaining.' };
      }
    }

    const username = formData.get('username');
    const password = formData.get('password');
    const name = formData.get('name');
    const age = formData.get('age');
    const mobile = formData.get('mobile');
    let email = normalizeEmail(formData.get('email'));
    const photoUrl = formData.get('photoUrl');

    if (!username || !password || !name) {
      return { success: false, message: 'Username, password and name are required' };
    }
    if (email && !isValidEmail(email)) return EMAIL_INVALID;

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return { success: false, message: 'Username already exists' };
    }
    // A public form must not reveal which emails have accounts: an email that is
    // already used is left off, and the guest can add one later in Settings.
    if (email && (await emailTakenByOther(email, null))) email = undefined;

    const userData = {
      username,
      password,
      role: 'volunteer',
      name,
      status: 'pending',
      age: age ? parseInt(age, 10) : null,
      mobile: mobile || '',
      ...(email ? { email } : {}),
      photoUrl: photoUrl || '',
      eventRegistrations: [{
        eventId,
        status: 'pending',
        comment: `I want to volunteer for this event: ${event.title}`,
        appliedAt: new Date()
      }]
    };

    try {
      await User.create(userData);
    } catch (error) {
      // Lost a race for the email: register without it rather than leak or fail.
      if (error?.code !== 11000 || !error.keyPattern?.email) throw error;
      delete userData.email;
      await User.create(userData);
    }
    
    revalidatePath('/admin/users');
    revalidatePath('/dashboard/registrations');
    return { success: true, pending: true };
  } catch (error) {
    console.error('Event registration error:', error);
    return { success: false, message: error.message };
  }
}

const MAX_VOLUNTEERS = 500;

export async function registerForEventLoggedIn(eventId, comment, volunteersCount = 1, volunteerNames = '') {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    await connectDB();
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: false, message: 'Not authenticated' };

    if (!isValidObjectId(eventId)) return { success: false, message: 'Event not found' };

    const event = await Event.findById(eventId);
    // An event the caller cannot see behaves exactly like a missing one.
    if (!event || !canSeeEvent(currentUser, event)) return { success: false, message: 'Event not found' };

    // A whole number of volunteers, 1–500. Only a SPOC registers more than one.
    const requested = typeof volunteersCount === 'string' && /^\d+$/.test(volunteersCount.trim())
      ? Number(volunteersCount.trim())
      : volunteersCount;
    if (!Number.isInteger(requested) || requested < 1 || requested > MAX_VOLUNTEERS) {
      return { success: false, message: `Choose between 1 and ${MAX_VOLUNTEERS} volunteers.` };
    }

    // Internal company events: employees of that company only.
    // Public events: an employee joins once any SPOC of their company has registered it.
    if (event.companyId) {
      if (currentUser.role === 'org_spoc') {
        return { success: false, message: 'This is an internal event for your company. Ask your team to register.' };
      }
      if (currentUser.role !== 'org_member') {
        return { success: false, message: 'Only members of the hosting company can register for this event.' };
      }
    } else if (currentUser.role === 'org_member') {
      // Fail closed: without a company, companyId: null could match a stray SPOC.
      if (!isCorporate(currentUser)) {
        return { success: false, message: 'Your account is not linked to a company. Please contact your SPOC.' };
      }
      const spocDoc = await User.findOne({
        role: 'org_spoc',
        companyId: currentUser.companyId,
        'eventRegistrations.eventId': eventId,
      });
      if (!spocDoc) {
        return { success: false, message: 'Your company has not registered for this event yet. Please contact your SPOC.' };
      }
    }

    const start = new Date(event.date);
    const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
    if (new Date() > end) {
      return { success: false, message: 'Registration is closed. This event has ended.' };
    }

    const user = await User.findById(currentUser._id);
    
    // Check if already registered
    const alreadyRegistered = user.eventRegistrations.some(r => r.eventId.toString() === eventId.toString());
    if (alreadyRegistered) {
      return { success: false, message: 'You are already registered for this event' };
    }

    // Capacity check
    if (event.capacity) {
      const registeredUsers = await User.find({ 'eventRegistrations.eventId': eventId, 'eventRegistrations.status': { $in: ['pending', 'approved'] } });
      const totalRegistered = registeredUsers.reduce((sum, u) => {
        const reg = u.eventRegistrations.find(r => r.eventId.toString() === eventId.toString());
        return sum + (reg ? (reg.volunteersCount || 1) : 0);
      }, 0);
      const incomingCount = currentUser.role === 'org_spoc' ? requested : 1;
      if (totalRegistered + incomingCount > event.capacity) {
        const spotsLeft = event.capacity - totalRegistered;
        if (spotsLeft <= 0) return { success: false, message: 'This event is fully booked. No spots remaining.' };
        return { success: false, message: `Only ${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left. You requested ${incomingCount}.` };
      }
    }

    // Auto-approve all registrations
    let status = 'approved';

    const count = currentUser.role === 'org_spoc' ? requested : 1;

    user.eventRegistrations.push({
      eventId,
      status,
      comment: comment || `Registering ${count} volunteer${count > 1 ? 's' : ''} for: ${event.title}`,
      volunteersCount: count,
      volunteerNames: volunteerNames || '',
      appliedAt: new Date()
    });

    await user.save();
    
    revalidatePath('/dashboard/my-impact');
    revalidatePath('/dashboard/registrations');
    return { success: true, status };
  } catch (error) {
    console.error('Logged in registration error:', error);
    return { success: false, message: 'Could not register you for this event. Please try again.' };
  }
}

export async function updateEventRegistrationStatus(formData) {
  const session = await getSession();
  if (!session) return { success: false, message: 'Not authenticated' };

  try {
    await connectDB();
    const currentUser = await getCurrentUser();

    const userId = formData.get('userId');
    const eventId = formData.get('eventId');
    const status = formData.get('status');

    if (!['approved', 'rejected'].includes(status)) {
      return { success: false, message: 'Invalid status' };
    }

    if (!isValidObjectId(userId) || !isValidObjectId(eventId)) {
      return { success: false, message: 'Registration not found' };
    }

    // Check the caller may manage the event before revealing whether the user or registration exists.
    const event = await Event.findById(eventId);
    if (!event || !canManageEvent(currentUser, event)) {
      return { success: false, message: 'Not authorized. This user registered for another organizer\'s event.' };
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) return { success: false, message: 'User not found' };

    const regIndex = targetUser.eventRegistrations.findIndex(r => r.eventId.toString() === eventId.toString());
    if (regIndex === -1) return { success: false, message: 'Registration not found' };

    targetUser.eventRegistrations[regIndex].status = status;
    await targetUser.save();

    revalidatePath('/admin/users');
    revalidatePath('/dashboard/registrations');
    return { success: true };
  } catch (error) {
    console.error('Error updating event registration status:', error);
    return { success: false, message: 'Could not update the registration. Please try again.' };
  }
}

// Get registered count for an event (for capacity display and breakdown)
export async function getEventRegisteredCount(eventId) {
  const notFound = { success: false, message: 'Event not found' };
  try {
    if (typeof eventId !== 'string' || !isValidObjectId(eventId)) return notFound;
    await connectDB();
    const currentUser = await getCurrentUser();
    const event = await Event.findById(eventId).select('companyId').lean();
    // An event the caller cannot see answers exactly like a missing one.
    if (!event || !canSeeEvent(currentUser, event)) return notFound;
    const registeredUsers = await User.find({
      'eventRegistrations.eventId': eventId,
      'eventRegistrations.status': 'approved'
    });
    
    let spocCount = 0;
    let totalCount = 0;

    registeredUsers.forEach((u) => {
      const reg = u.eventRegistrations.find(r => r.eventId.toString() === eventId.toString());
      const count = reg ? (reg.volunteersCount || 1) : 0;
      totalCount += count;
      if (u.role === 'org_spoc') {
        spocCount += 1;
      }
    });

    return { success: true, count: totalCount, spocCount, volunteerCount: totalCount };
  } catch (error) {
    console.error('Error counting event registrations:', error);
    return { success: false, message: 'Could not load the registration count.' };
  }
}
