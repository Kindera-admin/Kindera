'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Event from '@/models/Event';
import Attendance from '@/models/Attendance';
import Company from '@/models/Company';
import { isValidObjectId } from 'mongoose';
import { resolveCompanyAccess, canSeeEvent, canManageEvent, getCompaniesByIds } from '@/lib/company';
import { getCurrentUser } from '@/lib/auth';
import { getSession } from '@/lib/session';

/**
 * Get all events history with creation, registration, and attendance details.
 */
export async function getAllEventsHistory() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller?.role !== 'admin' && caller?.role !== 'employee') {
      return { success: false, message: 'Unauthorized' };
    }

    await connectDB();

    // Get all events
    const events = await Event.find()
      .populate('createdBy', 'name role companyId')
      .sort({ date: -1 })
      .lean();

    // Aggregate joined count and spoc count from User model
    const registrationsAgg = await User.aggregate([
      { $unwind: '$eventRegistrations' },
      { $match: { 'eventRegistrations.status': 'approved' } },
      {
        $group: {
          _id: '$eventRegistrations.eventId',
          joinedCount: { 
            $sum: { $cond: [{ $ne: ['$role', 'org_spoc'] }, 1, 0] } 
          },
          spocCount: {
            $sum: { $cond: [{ $eq: ['$role', 'org_spoc'] }, 1, 0] }
          }
        }
      }
    ]);
    const regsMap = registrationsAgg.reduce((acc, curr) => {
      acc[curr._id.toString()] = {
        joinedCount: curr.joinedCount,
        spocCount: curr.spocCount
      };
      return acc;
    }, {});

    // Aggregate Corporate Breakdown
    const corpDetailsAgg = await User.aggregate([
      { $unwind: '$eventRegistrations' },
      { $match: { 
          'eventRegistrations.status': 'approved',
          role: { $in: ['org_spoc', 'org_member'] }
        }
      },
      {
        $group: {
          _id: {
            eventId: '$eventRegistrations.eventId',
            companyId: '$companyId'
          },
          expected: {
            $sum: { $cond: [{ $eq: ['$role', 'org_spoc'] }, '$eventRegistrations.volunteersCount', 0] }
          },
          actual: {
            $sum: { $cond: [{ $eq: ['$role', 'org_member'] }, 1, 0] }
          }
        }
      }
    ]);

    const historyCompanies = await getCompaniesByIds([
      ...events.flatMap((e) => [e.companyId, e.createdBy?.companyId]),
      ...corpDetailsAgg.map((c) => c._id.companyId),
    ]);
    const nameOf = (id) => (id ? historyCompanies.get(String(id))?.name ?? null : null);

    const corpDetailsMap = corpDetailsAgg.reduce((acc, curr) => {
      const eventId = curr._id.eventId.toString();
      const orgName = nameOf(curr._id.companyId) || 'Unknown company';
      if (!acc[eventId]) acc[eventId] = [];
      acc[eventId].push({
        orgName,
        expected: curr.expected,
        actual: curr.actual
      });
      return acc;
    }, {});

    // Aggregate attendance and hours from Attendance model
    const attendanceAgg = await Attendance.aggregate([
      { $match: { attended: true } },
      {
        $group: {
          _id: '$eventId',
          attendanceCount: { $sum: 1 },
          hoursLogged: { $sum: '$hoursContributed' }
        }
      }
    ]);
    const attsMap = attendanceAgg.reduce((acc, curr) => {
      acc[curr._id.toString()] = {
        attendanceCount: curr.attendanceCount,
        hoursLogged: curr.hoursLogged
      };
      return acc;
    }, {});

    const history = events.map(event => {
      const eId = event._id.toString();
      const regData = regsMap[eId] || { joinedCount: 0, spocCount: 0 };
      const attData = attsMap[eId] || { attendanceCount: 0, hoursLogged: 0 };

      return {
        _id: eId,
        title: event.title,
        date: event.date.toISOString(),
        location: event.location,
        capacity: event.capacity,
        status: event.status,
        companyId: event.companyId ? String(event.companyId) : null,
        companyName: nameOf(event.companyId),
        createdBy: event.createdBy ? {
          _id: event.createdBy._id.toString(),
          name: event.createdBy.name,
          role: event.createdBy.role,
          companyName: nameOf(event.createdBy.companyId),
        } : null,
        joinedCount: regData.joinedCount,
        spocCount: regData.spocCount,
        attendanceCount: attData.attendanceCount,
        hoursLogged: attData.hoursLogged,
        corporateDetails: corpDetailsMap[eId] || [],
      };
    });

    return { success: true, history };
  } catch (error) {
    console.error('Error getting all events history:', error);
    return { success: false, message: error.message };
  }
}

export async function getAdminEventDetails(eventId) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller?.role !== 'admin' && caller?.role !== 'employee' && caller?.role !== 'org_spoc') {
      return { success: false, message: 'Unauthorized' };
    }
    // A SPOC is scoped to a company. Without one there is nothing to scope to, so fail closed.
    if (caller.role === 'org_spoc' && !caller.companyId) return { success: false, message: 'Unauthorized' };
    if (!isValidObjectId(String(eventId))) return { success: false, message: 'Event not found' };

    await connectDB();

    const event = await Event.findById(eventId)
      .populate('createdBy', 'name role companyId email')
      .lean();

    if (!event) return { success: false, message: 'Event not found' };
    if (!canSeeEvent(caller, event)) return { success: false, message: 'Unauthorized' };

    const registeredQuery = {
      'eventRegistrations': {
        $elemMatch: { eventId, status: 'approved' }
      }
    };

    if (caller.role === 'org_spoc') {
      registeredQuery.companyId = caller.companyId;
    }

    // Find users who are approved for this event
    const registeredUsers = await User.find(registeredQuery).select('name role companyId email').lean();
    const detailCompanies = await getCompaniesByIds([event.companyId, event.createdBy?.companyId, ...registeredUsers.map((u) => u.companyId)]);

    // Get attendance records
    const attendanceRecords = await Attendance.find({ eventId }).lean();
    const attMap = attendanceRecords.reduce((acc, curr) => {
      acc[curr.userId.toString()] = curr;
      return acc;
    }, {});

    // Combine users with attendance
    const participants = registeredUsers.map(u => {
      const att = attMap[u._id.toString()];
      return {
        _id: u._id.toString(),
        name: u.name,
        role: u.role,
        companyName: detailCompanies.get(String(u.companyId))?.name || null,
        email: u.email,
        attended: att ? att.attended : false,
        hoursContributed: att ? att.hoursContributed : 0,
        feedbackScore: att ? att.feedbackScore : null,
      };
    });

    return {
      success: true,
      event: {
        _id: event._id.toString(),
        title: event.title,
        description: event.description,
        date: event.date.toISOString(),
        location: event.location,
        durationHours: event.durationHours || 0,
        capacity: event.capacity,
        status: event.status,
        companyName: detailCompanies.get(String(event.companyId))?.name || null,
        createdBy: event.createdBy ? {
          name: event.createdBy.name,
          role: event.createdBy.role,
          companyName: detailCompanies.get(String(event.createdBy.companyId))?.name || null,
          email: event.createdBy.email
        } : null,
      },
      participants
    };
  } catch (error) {
    console.error('Error getting event details:', error);
    return { success: false, message: error.message };
  }
}

export async function getOrgEventsHistory(companyId) {
  try {
    await connectDB();
    const caller = await getCurrentUser();
    const access = resolveCompanyAccess(caller, companyId);
    if (access.error) return { success: false, message: access.error };
    if (!access.companyId) return { success: false, message: 'Company is required' };
    if (!isValidObjectId(access.companyId)) return { success: false, message: 'Company not found' };
    const ownCompany = access.companyId;

    // 1. Get all users from this org that have approved event registrations
    const orgUsers = await User.find({
      companyId: ownCompany,
      'eventRegistrations.status': 'approved',
      role: { $in: ['org_spoc', 'org_member'] }
    }).lean();

    const eventIdsSet = new Set();
    const registrationsByEvent = {}; // eventId -> []

    orgUsers.forEach(u => {
      u.eventRegistrations.forEach(reg => {
        if (reg.status === 'approved') {
          const eId = reg.eventId.toString();
          eventIdsSet.add(eId);
          if (!registrationsByEvent[eId]) registrationsByEvent[eId] = [];
          registrationsByEvent[eId].push({
            userId: u._id.toString(),
            name: u.name,
            role: u.role,
            volunteersCount: reg.volunteersCount || 0
          });
        }
      });
    });

    const eventIds = Array.from(eventIdsSet);

    // 2. Fetch those events
    const events = await Event.find({ _id: { $in: eventIds } }).sort({ date: -1 }).lean();

    // 3. Fetch attendance for this org for these events
    const attendanceRecords = await Attendance.find({
      eventId: { $in: eventIds },
      companyId: ownCompany,
      attended: true
    }).lean();

    const attendanceByEvent = {};
    attendanceRecords.forEach(a => {
      const eId = a.eventId.toString();
      if (!attendanceByEvent[eId]) attendanceByEvent[eId] = new Set();
      attendanceByEvent[eId].add(a.userId.toString());
    });

    // 4. Map everything
    const now = new Date();
    const history = events.map(event => {
      const eId = event._id.toString();
      const regs = registrationsByEvent[eId] || [];
      const atts = attendanceByEvent[eId] || new Set();

      let expected = 0;
      let joined = 0;
      const volunteers = [];

      regs.forEach(r => {
        if (r.role === 'org_spoc') {
          expected += r.volunteersCount;
        } else if (r.role === 'org_member') {
          expected += 1;
          joined += 1;
          const attended = atts.has(r.userId);
          volunteers.push({
            id: r.userId,
            name: r.name,
            attended
          });
        }
      });

      const start = new Date(event.date);
      const end = new Date(start.getTime() + (event.durationHours || 2) * 60 * 60 * 1000);
      let lifecycle = 'upcoming';
      if (now > end) lifecycle = 'ended';
      else if (now >= start && now <= end) lifecycle = 'live';

      return {
        _id: eId,
        title: event.title,
        date: event.date.toISOString(),
        location: event.location,
        type: event.companyId && String(event.companyId) === ownCompany ? 'internal' : 'global',
        // Any SPOC of the company may delete its internal events (spec §4.1).
        canDelete: canManageEvent(caller, event),
        status: lifecycle,
        expected,
        joined,
        volunteers
      };
    });

    return { success: true, history };
  } catch (error) {
    console.error('Error getting org events history:', error);
    return { success: false, message: error.message };
  }
}
