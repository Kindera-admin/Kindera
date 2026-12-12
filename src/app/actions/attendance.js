'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Event from '@/models/Event';
import Attendance from '@/models/Attendance';
import mongoose, { isValidObjectId } from 'mongoose';
import { resolveCompanyAccess, canSeeEvent, getCompaniesByIds } from '@/lib/company';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';

/**
 * Bulk mark attendance for an event.
 * attendanceList: [{ userId, attended, hoursContributed, feedbackScore }]
 */
export async function markAttendance(eventId, attendanceList) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'admin' && caller.role !== 'org_spoc') {
      return { success: false, message: 'Only Admin or SPOC can mark attendance' };
    }

    // Validate the whole payload before any database call.
    const isIdValue = (v) => (typeof v === 'string' || v instanceof mongoose.Types.ObjectId) && isValidObjectId(v);
    if (!isValidObjectId(String(eventId)) || !Array.isArray(attendanceList)
        || attendanceList.some((a) => !a || !isIdValue(a.userId))) {
      return { success: false, message: 'Invalid attendance data' };
    }
    if (new Set(attendanceList.map((a) => String(a.userId))).size !== attendanceList.length) {
      return { success: false, message: 'Each person can appear only once' };
    }
    const validHours = (h) => typeof h === 'number' && Number.isFinite(h) && h >= 0 && h <= 24;
    if (attendanceList.some((a) => !validHours(a.hoursContributed ?? 0))) {
      return { success: false, message: 'Hours must be a number from 0 to 24' };
    }
    // `attended` drives the hours arithmetic, so it must be a real boolean: the
    // string "false" is truthy and would credit hours the record says were not earned.
    const ATTENDED = new Map([[true, true], [false, false], ['true', true], ['false', false]]);
    if (attendanceList.some((a) => !ATTENDED.has(a.attended))) {
      return { success: false, message: 'Attended must be true or false' };
    }
    const entries = attendanceList.map((a) => ({ ...a, attended: ATTENDED.get(a.attended) }));

    await connectDB();

    const now = new Date();

    // Fetch existing records first to correctly calculate hours diff
    const userIds = attendanceList.map(a => String(a.userId));

    const event = await Event.findById(eventId).select('companyId').lean();
    // An event this caller may not see answers exactly like a missing one.
    if (!event || (caller.role === 'org_spoc' && !canSeeEvent(caller, event))) {
      return { success: false, message: 'Event not found' };
    }
    const people = await User.find({ _id: { $in: userIds } }).select('companyId').lean();
    const companyOf = new Map(people.map((p) => [String(p._id), p.companyId || null]));
    if (userIds.some((id) => !companyOf.has(id))) {
      return { success: false, message: 'Some of these people no longer exist' };
    }

    // SPOCs may only mark their own company's employees.
    if (caller.role === 'org_spoc') {
      const outsiders = userIds.filter((id) => String(companyOf.get(id)) !== String(caller.companyId));
      if (!caller.companyId || outsiders.length > 0) {
        return { success: false, message: 'You can only mark attendance for your own company' };
      }
    }
    const existingRecords = await Attendance.find({ eventId, userId: { $in: userIds } }).lean();
    const existingMap = {};
    existingRecords.forEach(r => existingMap[r.userId.toString()] = r);

    const ops = [];
    const userIncOps = [];

    for (const entry of entries) {
      const existing = existingMap[String(entry.userId)];
      
      // Calculate diff in hours to credit/deduct
      const oldHours = existing?.attended ? (existing.hoursContributed || 0) : 0;
      const newHours = entry.attended ? (entry.hoursContributed || 0) : 0;
      const diff = newHours - oldHours;
      
      if (diff !== 0) {
        userIncOps.push({ userId: String(entry.userId), diff });
      }

      ops.push({
        updateOne: {
          filter: { eventId, userId: entry.userId },
          update: {
            $set: {
              companyId: companyOf.get(String(entry.userId)) ?? null,
              attended: entry.attended,
              hoursContributed: entry.hoursContributed ?? 0,
              feedbackScore: entry.feedbackScore || null,
              markedAt: now,
              markedBy: caller._id,
            }
          },
          upsert: true,
        }
      });
    }

    if (ops.length > 0) {
      await Attendance.bulkWrite(ops);
    }

    // Update cached totalVolunteerHours for each user
    for (const { userId, diff } of userIncOps) {
      await User.findByIdAndUpdate(userId, {
        $inc: { totalVolunteerHours: diff }
      });
    }

    revalidatePath('/', 'layout');

    return { success: true };
  } catch (error) {
    console.error('Error marking attendance:', error);
    return { success: false, message: 'Could not save attendance. Please try again.' };
  }
}

/**
 * Get attendance list for a specific event. SPOCs see their own company's
 * records; admins see everyone's, or one company's when they name it.
 */
export async function getEventAttendance(eventId, companyId) {
  try {
    await connectDB();
    const caller = await getCurrentUser();
    if (caller && caller.role !== 'admin' && caller.role !== 'org_spoc') {
      return { success: false, message: 'Not authorized' };
    }
    if (!isValidObjectId(String(eventId)) || (companyId && !isValidObjectId(String(companyId)))) {
      return { success: false, message: 'Event not found' };
    }
    const access = resolveCompanyAccess(caller, companyId);
    if (access.error) return { success: false, message: access.error };

    const event = await Event.findById(eventId).select('companyId').lean();
    if (!event || !canSeeEvent(caller, event)) return { success: false, message: 'Event not found' };

    const filter = { eventId };
    if (access.companyId) filter.companyId = access.companyId;

    const records = await Attendance.find(filter)
      .populate('userId', 'name username')
      .lean();

    return {
      success: true,
      records: records.filter(r => r.userId).map(r => ({
        _id: r._id.toString(),
        userId: r.userId._id.toString(),
        name: r.userId.name,
        username: r.userId.username,
        attended: r.attended,
        hoursContributed: r.hoursContributed,
        feedbackScore: r.feedbackScore,
        markedAt: r.markedAt ? r.markedAt.toISOString() : null,
      }))
    };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

/**
 * Org member logs their own hours and feedback for a past event.
 */
export async function logMyHoursAndFeedback(eventId, hours, feedbackScore) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller.role !== 'org_member') return { success: false, message: 'Only org members can self-report' };

    if (!isValidObjectId(String(eventId))) return { success: false, message: 'Event not found' };
    await connectDB();

    const event = await Event.findById(eventId).lean();
    if (!event || !canSeeEvent(caller, event)) return { success: false, message: 'Event not found' };

    const eventDate = new Date(event.date);
    if (eventDate > new Date()) {
      return { success: false, message: 'You can only log hours for past events' };
    }

    if (hours < 0 || hours > 24) {
      return { success: false, message: 'Please enter a valid number of hours (0-24)' };
    }

    const existing = await Attendance.findOne({ eventId, userId: caller._id });

    // UPSERT the hours and feedback, but do NOT override `attended` if it exists.
    // If it doesn't exist, it defaults to attended: false by omitting it (handled by mongoose or just left out).
    await Attendance.findOneAndUpdate(
      { eventId, userId: caller._id },
      {
        $set: {
          hoursContributed: hours,
          feedbackScore: feedbackScore || null,
          companyId: caller.companyId ?? null,
        }
      },
      { new: true, upsert: true }
    );

    // Update cached total volunteer hours ONLY IF they are marked as attended.
    // If they log hours BEFORE SPOC marks attendance, totalVolunteerHours will be updated LATER by the SPOC.
    // If they are ALREADY marked as attended, we update their totalVolunteerHours by the difference.
    if (existing?.attended) {
      const prevHours = existing.hoursContributed || 0;
      const diff = hours - prevHours;
      if (diff !== 0) {
        await User.findByIdAndUpdate(caller._id, { $inc: { totalVolunteerHours: diff } });
      }
    }

    revalidatePath('/', 'layout');
    return { success: true };
  } catch (error) {
    console.error('Error logging hours:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Get all events with the member's attendance/hours logged, plus personal stats.
 */
export async function getMyImpact() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (!caller || !['org_member', 'volunteer'].includes(caller.role)) return { success: false, message: 'Volunteers and Org Members only' };

    await connectDB();

    // Get only events the user has registered for (participated in)
    const registeredEventIds = (caller.eventRegistrations || []).map(r => r.eventId);
    const allEvents = await Event.find({ _id: { $in: registeredEventIds } })
      .select('title date location description status durationHours companyId')
      .sort({ date: -1 })
      .lean();
    const impactCompanies = await getCompaniesByIds([caller.companyId, ...allEvents.map((e) => e.companyId)]);

    // Get this member's attendance records
    const myRecords = await Attendance.find({ userId: caller._id }).lean();
    const recordMap = {};
    for (const r of myRecords) {
      recordMap[r.eventId.toString()] = r;
    }
    const now = new Date();
    
    const events = allEvents.map(ev => {
      const rec = recordMap[ev._id.toString()];
      const start = new Date(ev.date);
      const end = new Date(start.getTime() + (ev.durationHours || 2) * 60 * 60 * 1000);
      let lifecycle = 'upcoming';
      if (now > end) lifecycle = 'ended';
      else if (now >= start && now <= end) lifecycle = 'live';

      const registration = (caller.eventRegistrations || []).find(r => r.eventId.toString() === ev._id.toString());
      
      return {
        _id: ev._id.toString(),
        title: ev.title,
        date: ev.date.toISOString(),
        location: ev.location,
        description: ev.description,
        durationHours: ev.durationHours || 2,
        status: ev.status,
        lifecycle,
        isPast: lifecycle === 'ended',
        myRegistrationStatus: registration ? registration.status : null,
        myHours: rec?.hoursContributed || 0,
        myFeedback: rec?.feedbackScore || null,
        attended: rec?.attended || false,
        companyName: impactCompanies.get(String(ev.companyId))?.name || null,
      };
    });

    const totalHours = myRecords.reduce((s, r) => s + (r.hoursContributed || 0), 0);
    const eventsAttended = myRecords.filter(r => r.attended).length;
    const feedbacks = myRecords.filter(r => r.feedbackScore);
    const avgFeedback = feedbacks.length
      ? Math.round((feedbacks.reduce((s, r) => s + r.feedbackScore, 0) / feedbacks.length) * 10) / 10
      : null;

    return {
      success: true,
      events,
      stats: {
        totalHours,
        eventsAttended,
        avgFeedback,
        name: caller.name,
        companyName: impactCompanies.get(String(caller.companyId))?.name || null,
        companyLogo: impactCompanies.get(String(caller.companyId))?.logoUrl || null,
      }
    };
  } catch (error) {
    console.error('Error getting my impact:', error);
    return { success: false, message: error.message };
  }
}
