'use server'

import connectDB from '@/lib/db';
import Event from '@/models/Event';
import NGOPartner from '@/models/NGOPartner';
import { isValidObjectId } from 'mongoose';
import { eventVisibilityFilter, canSeeEvent, canManageEvent, getCompanyName, getCompaniesByIds, isCorporate, sameCompany } from '@/lib/company';
import { ngoEventCompanies } from '@/lib/ngo';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { ngoHostName } from '@/lib/eventHost';
import { hostLogosFor } from '@/lib/pictures';

export async function createEvent(formData) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated' };
    }
    
    await connectDB();
    
    const user = await getCurrentUser();

    // Only admin, NGO, and org_spoc can create events
    if (!user || !['admin', 'ngo', 'org_spoc'].includes(user.role)) {
      return { success: false, message: 'You do not have permission to create events' };
    }

    // Same rule as login: only approved accounts act (a rejected login's cookie may still be live).
    if (user.role !== 'admin' && (user.status ?? 'pending') !== 'approved') {
      return { success: false, message: 'Your account is not active' };
    }

    const title = formData.get('title');
    const description = formData.get('description');
    const date = formData.get('date');
    const location = formData.get('location');
    const capacity = formData.get('capacity');
    const imageUrl = formData.get('imageUrl');
    const durationHours = formData.get('durationHours') ? parseFloat(formData.get('durationHours')) : 2;

    if (!title || !description || !date || !location) {
      return { success: false, message: 'All required fields must be filled' };
    }

    // A SPOC's events are company-internal. Without a company they would become public, so refuse.
    if (user.role === 'org_spoc' && !user.companyId) {
      return { success: false, message: 'Your account is not linked to a company' };
    }

    // SPOC events belong to their company. An NGO linked to a company card must
    // pick one of the card's companies; other NGOs and admins create public events.
    let companyId = user.role === 'org_spoc' ? user.companyId : null;
    if (user.role === 'ngo') {
      const partner = user.ngoPartnerId
        ? await NGOPartner.findById(user.ngoPartnerId).select('companyIds').lean()
        : null;
      const allowed = ngoEventCompanies(user, partner);
      if (allowed.length === 0) {
        return { success: false, message: 'Your NGO account is no longer active' };
      }
      if (allowed[0] !== null) {
        const chosen = formData.get('companyId');
        if (typeof chosen !== 'string' || !isValidObjectId(chosen) || !allowed.includes(chosen)) {
          return { success: false, message: 'Choose which company this event is for' };
        }
        const chosenCompany = (await getCompaniesByIds([chosen])).get(chosen);
        if (chosenCompany?.status !== 'active') {
          return { success: false, message: 'Choose which company this event is for' };
        }
        companyId = chosen;
      }
    }

    const event = await Event.create({
      title,
      description,
      date: new Date(date),
      location,
      registrationLink: '',
      capacity: capacity ? parseInt(capacity) : null,
      durationHours,
      imageUrl: imageUrl || '',
      createdBy: user._id,
      createdByRole: user.role,
      companyId,
      status: 'upcoming'
    });
    
    revalidatePath('/');
    revalidatePath('/events');
    
    return { 
      success: true,
      event: {
        _id: event._id.toString(),
        title: event.title,
        description: event.description,
        date: event.date.toISOString(),
        location: event.location,
        registrationLink: event.registrationLink,
        capacity: event.capacity,
        durationHours: event.durationHours,
        imageUrl: event.imageUrl,
        status: event.status
      }
    };
  } catch (error) {
    console.error('Error creating event:', error);
    return { success: false, message: error.message };
  }
}

export async function getHomeEvents() {
  try {
    await connectDB();
    const currentUser = await getCurrentUser();

    const filter = { status: 'upcoming' };
    
    Object.assign(filter, eventVisibilityFilter(currentUser));

    const events = await Event.find(filter)
      .populate('createdBy', 'name ngoName')
      .sort({ date: 1 })
      .limit(6);
    const hostLogo = await hostLogosFor(events);

    const now = new Date();
    
    // Map and calculate lifecycle
    const processedEvents = events.map(event => {
      const start = new Date(event.date);
      const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
      let lifecycle = 'upcoming';
      if (now > end) lifecycle = 'ended';
      else if (now >= start && now <= end) lifecycle = 'live';

      return {
        _id: event._id.toString(),
        title: event.title,
        description: event.description,
        date: event.date.toISOString(),
        location: event.location,
        registrationLink: event.registrationLink,
        durationHours: event.durationHours || 2,
        imageUrl: event.imageUrl,
        status: event.status,
        host: ngoHostName(event),
        hostLogo: hostLogo(event),
        lifecycle,
      };
    }).filter(e => e.lifecycle !== 'ended');

    return {
      success: true,
      events: processedEvents.slice(0, 6)
    };
  } catch (error) {
    console.error('Error fetching home events:', error);
    return { success: false, events: [] };
  }
}

export async function getEvents(optionsOrStatus = {}) {
  try {
    await connectDB();

    let status = '';
    let includeEnded = false;

    if (typeof optionsOrStatus === 'string') {
      status = optionsOrStatus;
    } else {
      status = optionsOrStatus.status || '';
      includeEnded = optionsOrStatus.includeEnded || false;
    }

    const filter = {};
    if (status) filter.status = status;
    
    const currentUser = await getCurrentUser();
    Object.assign(filter, eventVisibilityFilter(currentUser));

    const events = await Event.find(filter)
      .populate('createdBy', 'name role ngoName')
      .sort({ date: 1 })
      .lean();
    const hostLogo = await hostLogosFor(events);
    
    const now = new Date();
    
    let processedEvents = events.map(event => {
      const start = new Date(event.date);
      const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
      let lifecycle = 'upcoming';
      if (now > end) lifecycle = 'ended';
      else if (now >= start && now <= end) lifecycle = 'live';

      return {
        _id: event._id.toString(),
        title: event.title,
        description: event.description,
        date: event.date.toISOString(),
        location: event.location,
        registrationLink: event.registrationLink,
        capacity: event.capacity,
        durationHours: event.durationHours || 2,
        imageUrl: event.imageUrl,
        status: event.status,
        companyId: event.companyId ? String(event.companyId) : null,
        // Any SPOC or employee of the hosting company, not only the creator.
        isOwnCompanyEvent: isCorporate(currentUser) && !!event.companyId && sameCompany(event.companyId, currentUser.companyId),
        lifecycle,
        host: ngoHostName(event),
        hostLogo: hostLogo(event),
        createdBy: event.createdBy ? {
          _id: event.createdBy._id.toString(),
          name: event.createdBy.name,
          role: event.createdBy.role
        } : null,
        createdAt: event.createdAt.toISOString()
      };
    });

    if (!includeEnded) {
      processedEvents = processedEvents.filter(e => e.lifecycle !== 'ended');
    }

    return {
      success: true,
      events: processedEvents
    };
  } catch (error) {
    console.error('Error fetching events:', error);
    return { success: false, message: error.message };
  }
}

export async function getEventById(id) {
  try {
    if (!isValidObjectId(id)) return { success: false, message: 'Event not found' };
    await connectDB();
    
    const event = await Event.findById(id).populate('createdBy', 'name role ngoName').lean();
    
    if (!event) {
      return { success: false, message: 'Event not found' };
    }

    const currentUser = await getCurrentUser();
    
    if (!canSeeEvent(currentUser, event)) {
      return {
        success: false,
        message: currentUser ? 'You do not have permission to view this event' : 'You must be logged in to view this private event',
      };
    }

    const now = new Date();
    const start = new Date(event.date);
    const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
    let lifecycle = 'upcoming';
    if (now > end) lifecycle = 'ended';
    else if (now >= start && now <= end) lifecycle = 'live';

    return {
      success: true,
      event: {
        _id: event._id.toString(),
        title: event.title,
        description: event.description,
        date: event.date.toISOString(),
        location: event.location,
        registrationLink: event.registrationLink,
        capacity: event.capacity,
        durationHours: event.durationHours || 2,
        imageUrl: event.imageUrl,
        status: event.status,
        companyId: event.companyId ? String(event.companyId) : null,
        companyName: await getCompanyName(event.companyId),
        lifecycle,
        host: ngoHostName(event),
        createdBy: event.createdBy ? {
          _id: event.createdBy._id.toString(),
          name: event.createdBy.name,
          role: event.createdBy.role
        } : null,
        createdAt: event.createdAt.toISOString()
      }
    };
  } catch (error) {
    console.error('Error fetching event:', error);
    return { success: false, message: error.message };
  }
}

export async function updateEvent(id, formData) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated' };
    }
    
    if (!isValidObjectId(id)) return { success: false, message: 'Event not found' };
    await connectDB();
    
    const user = await getCurrentUser();
    const event = await Event.findById(id);
    
    if (!event) {
      return { success: false, message: 'Event not found' };
    }
    
    // Admins, the creator, or any SPOC of the event's company
    if (!canManageEvent(user, event)) {
      return { success: false, message: 'You do not have permission to update this event' };
    }
    
    const title = formData.get('title');
    const description = formData.get('description');
    const date = formData.get('date');
    const location = formData.get('location');
    const registrationLink = formData.get('registrationLink');
    const capacity = formData.get('capacity');
    const imageUrl = formData.get('imageUrl');
    const status = formData.get('status');
    
    if (title) event.title = title;
    if (description) event.description = description;
    if (date) event.date = new Date(date);
    if (location) event.location = location;
    if (registrationLink) event.registrationLink = registrationLink;
    if (capacity !== null) event.capacity = capacity ? parseInt(capacity) : null;
    if (imageUrl !== undefined) event.imageUrl = imageUrl;
    if (status) event.status = status;
    
    await event.save();
    
    revalidatePath('/');
    revalidatePath('/events');
    
    return { success: true };
  } catch (error) {
    console.error('Error updating event:', error);
    return { success: false, message: error.message };
  }
}

export async function deleteEvent(id) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated' };
    }
    
    if (!isValidObjectId(id)) return { success: false, message: 'Event not found' };
    await connectDB();
    
    const user = await getCurrentUser();
    const event = await Event.findById(id);
    
    if (!event) {
      return { success: false, message: 'Event not found' };
    }
    
    // Admins, the creator, or any SPOC of the event's company
    if (!canManageEvent(user, event)) {
      return { success: false, message: 'You do not have permission to delete this event' };
    }
    
    await Event.findByIdAndDelete(id);
    
    revalidatePath('/');
    revalidatePath('/events');
    
    return { success: true };
  } catch (error) {
    console.error('Error deleting event:', error);
    return { success: false, message: error.message };
  }
}
