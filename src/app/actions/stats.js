'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Event from '@/models/Event';
import NGOPartner from '@/models/NGOPartner';
import Attendance from '@/models/Attendance';
import Company from '@/models/Company';
import { isValidObjectId } from 'mongoose';
import { resolveCompanyAccess, getCompaniesByIds, asObjectId, isCorporate } from '@/lib/company';
import { partnerVisibilityFilter } from '@/lib/ngo';
import { getCurrentUser } from '@/lib/auth';
import { picturesFor } from '@/lib/pictures';
import { getSession } from '@/lib/session';

/**
 * Get full KPI stats for a corporate org (used by SPOC dashboard and Admin drill-down).
 */
export async function getOrgStats(companyId, targetYear) {
  try {
    await connectDB();
    const access = resolveCompanyAccess(await getCurrentUser(), companyId);
    if (access.error) return { success: false, message: access.error };
    if (!access.companyId) return { success: false, message: 'Company is required' };
    if (!isValidObjectId(access.companyId)) return { success: false, message: 'Company not found' };
    const company = asObjectId(access.companyId);

    const year = targetYear ? parseInt(targetYear, 10) : new Date().getFullYear();

    // Total members
    const totalVolunteers = await User.countDocuments({ companyId: company, role: 'org_member' });

    // Aggregate from Attendance (for all time or we could scope it to the year, but usually top-level stats are all-time)
    const agg = await Attendance.aggregate([
      { $match: { companyId: company, attended: true } },
      {
        $group: {
          _id: null,
          totalHours:      { $sum: '$hoursContributed' },
          totalEvents:     { $addToSet: '$eventId' },
          avgFeedback:     { $avg: '$feedbackScore' },
          attendanceCount: { $sum: 1 },
        }
      }
    ]);

    const stats = agg[0] || {};

    // Yearly and Quarterly participation
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);

    const monthly = await Attendance.aggregate([
      { $match: { companyId: company, attended: true, markedAt: { $gte: startOfYear, $lte: endOfYear } } },
      {
        $group: {
          _id: {
            year:  { $year: '$markedAt' },
            month: { $month: '$markedAt' },
          },
          count: { $sum: 1 },
          hours: { $sum: '$hoursContributed' },
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    // Ensure all 12 months are present for the chart
    const fullMonthly = Array.from({ length: 12 }, (_, i) => {
      const monthNum = i + 1;
      const mData = monthly.find(m => m._id.month === monthNum);
      const d = new Date(year, i, 1);
      return {
        month: `${year}-${String(monthNum).padStart(2, '0')}`,
        label: d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' }),
        count: mData ? mData.count : 0,
        hours: mData ? mData.hours : 0,
      };
    });

    // Quarterly aggregation
    const quarterlyMap = { Q1: { count: 0, hours: 0 }, Q2: { count: 0, hours: 0 }, Q3: { count: 0, hours: 0 }, Q4: { count: 0, hours: 0 } };
    
    monthly.forEach(m => {
      const q = Math.floor((m._id.month - 1) / 3) + 1;
      quarterlyMap[`Q${q}`].count += m.count;
      quarterlyMap[`Q${q}`].hours += m.hours;
    });

    const quarterly = Object.keys(quarterlyMap).map(q => ({
      quarter: q,
      count: quarterlyMap[q].count,
      hours: quarterlyMap[q].hours
    }));

    // Unique NGOs engaged (via events)
    const eventIds = stats.totalEvents || [];
    const eventsData = await Event.find({ _id: { $in: eventIds } })
      .select('title date location companyId createdBy').populate('createdBy', 'ngoId').lean();
    const ngoIds = [...new Set(eventsData.map(e => e.createdBy?.ngoId).filter(Boolean))];

    // Aggregate attendance per event for detail list
    const eventAttendanceDetails = await Attendance.aggregate([
      { $match: { companyId: company, attended: true } },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: { path: '$user', preserveNullAndEmptyArrays: true }
      },
      {
        $group: {
          _id: '$eventId',
          hours: { $sum: '$hoursContributed' },
          attendees: { $sum: 1 },
          attendeeDetails: {
            $push: {
              name: '$user.name',
              username: '$user.username',
              hours: '$hoursContributed'
            }
          }
        }
      }
    ]);

    const eventsList = eventAttendanceDetails.map(detail => {
      const ev = eventsData.find(e => e._id.toString() === detail._id.toString());
      if (!ev) return null;
      return {
        _id: ev._id.toString(),
        title: ev.title,
        date: ev.date.toISOString(),
        location: ev.location,
        hours: detail.hours,
        attendees: detail.attendees,
        attendeeDetails: detail.attendeeDetails,
        isCorporate: !!ev.companyId, // internal company event vs public
      };
    }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || a._id.localeCompare(b._id));

    return {
      success: true,
      stats: {
        totalVolunteers,
        volunteerHours:         stats.totalHours || 0,
        eventsAttended:         (stats.totalEvents || []).length,
        ngosEngaged:            ngoIds.length,
        avgFeedback:            stats.avgFeedback ? Math.round(stats.avgFeedback * 10) / 10 : null,
        participationRate:      totalVolunteers > 0
          ? Math.round(((stats.attendanceCount || 0) / totalVolunteers) * 100)
          : 0,
      },
      monthly: fullMonthly,
      quarterly,
      eventsList
    };
  } catch (error) {
    console.error('Error getting org stats:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Get all corporate orgs summary for admin overview.
 */
export async function getAllCorporateStats() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller?.role !== 'admin') return { success: false, message: 'Admin only' };

    await connectDB();

    const companies = await Company.find({ status: 'active' }).sort({ name: 1 }).lean();
    const ids = companies.map((c) => c._id);
    const [spocs, memberCounts, attendance] = await Promise.all([
      User.find({ role: 'org_spoc', companyId: { $in: ids } }).select('name companyId').lean(),
      User.aggregate([{ $match: { role: 'org_member', companyId: { $in: ids } } }, { $group: { _id: '$companyId', n: { $sum: 1 } } }]),
      Attendance.aggregate([
        { $match: { attended: true, companyId: { $in: ids } } },
        { $group: { _id: '$companyId', hours: { $sum: '$hoursContributed' }, events: { $addToSet: '$eventId' } } },
      ]),
    ]);
    const membersBy = new Map(memberCounts.map((m) => [String(m._id), m.n]));
    const attendanceBy = new Map(attendance.map((a) => [String(a._id), a]));

    const orgs = companies.map((c) => {
      const id = String(c._id);
      const a = attendanceBy.get(id) || {};
      return {
        companyId: id,
        name: c.name,
        logoUrl: c.logoUrl || '',
        spocNames: spocs.filter((s) => String(s.companyId) === id).map((s) => s.name),
        memberCount: membersBy.get(id) || 0,
        volunteerHours: a.hours || 0,
        eventsAttended: (a.events || []).length,
        joinedAt: c.createdAt ? c.createdAt.toISOString() : null,
      };
    });

    return { success: true, orgs };
  } catch (error) {
    console.error('Error getting all corporate stats:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Get comprehensive directory stats for all NGOs and SPOCs (used in Admin Directory page)
 */
export async function getDetailedDirectoryStats() {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller?.role !== 'admin' && caller?.role !== 'employee') return { success: false, message: 'Admin/Employee only' };

    await connectDB();

    // 1. Get all SPOCs and calculate their stats
    const spocs = await User.find({ role: 'org_spoc' })
      .select('name username email companyId status createdAt mobile').lean();
    const companies = await getCompaniesByIds(spocs.map((s) => s.companyId));

    const spocsWithStats = await Promise.all(spocs.map(async spoc => {
      // A SPOC with no company has no team and no company attendance. Matching on a
      // null companyId would pick up every individual, so skip the lookups.
      const members = spoc.companyId ? await User.find({
        companyId: spoc.companyId,
        role: 'org_member',
      }).select('name username').lean() : [];
      
      const memberCount = members.length;
      const memberNames = members.map(m => m.name);

      const agg = !spoc.companyId ? [] : await Attendance.aggregate([
        { $match: { companyId: spoc.companyId, attended: true } },
        {
          $lookup: {
            from: 'events',
            localField: 'eventId',
            foreignField: '_id',
            as: 'eventDetails'
          }
        },
        { $unwind: { path: '$eventDetails', preserveNullAndEmptyArrays: true } },
        { 
          $group: { 
            _id: null, 
            hours: { $sum: '$hoursContributed' }, 
            events: { $addToSet: '$eventId' },
            eventNames: { $addToSet: '$eventDetails.title' }
          } 
        }
      ]);
      const a = agg[0] || {};
      return {
        _id:             spoc._id.toString(),
        name:            spoc.name,
        username:        spoc.username,
        email:           spoc.email || '',
        mobile:          spoc.mobile || '-',
        companyId:       spoc.companyId ? String(spoc.companyId) : null,
        companyName:     companies.get(String(spoc.companyId))?.name || '',
        companyLogo:     companies.get(String(spoc.companyId))?.logoUrl || '',
        status:          spoc.status,
        memberCount,
        memberNames,
        volunteerHours:  a.hours || 0,
        eventsAttended:  (a.events || []).length,
        eventNames:      (a.eventNames || []).filter(Boolean),
        joinedAt:        spoc.createdAt ? spoc.createdAt.toISOString() : null,
      };
    }));

    // 2. Get all NGOs and calculate their stats
    const ngos = await User.find({ role: 'ngo' })
      .select('name username email ngoId status createdAt mobile').lean();
    const logoOf = await picturesFor(ngos.map((n) => ({ _id: n._id, role: 'ngo' })));

    const ngosWithStats = await Promise.all(ngos.map(async ngo => {
      const events = await Event.find({ createdBy: ngo._id }).select('title').lean();
      const eventNames = events.map(e => e.title);
      return {
        _id:          ngo._id.toString(),
        name:         ngo.name,
        logoUrl:      logoOf(ngo._id),
        username:     ngo.username,
        email:        ngo.email || '',
        mobile:       ngo.mobile || '-',
        ngoId:        ngo.ngoId || '-',
        status:       ngo.status,
        eventsCreated: events.length,
        eventNames,
        joinedAt:     ngo.createdAt ? ngo.createdAt.toISOString() : null,
      };
    }));

    return { 
      success: true, 
      spocs: spocsWithStats,
      ngos: ngosWithStats 
    };
  } catch (error) {
    console.error('Error getting detailed directory stats:', error);
    return { success: false, message: error.message };
  }
}

/**
 * Get detailed master attendance data for all corporate volunteers
 */
export async function exportDetailedAttendanceData(companyId = null, year = null, quarter = null) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };

    const caller = await getCurrentUser();
    if (caller?.role !== 'admin' && caller?.role !== 'employee') return { success: false, message: 'Admin/Employee only' };

    await connectDB();

    const query = { attended: true };
    if (companyId) {
      // A filter that is not a real id must not widen into "everything".
      if (!isValidObjectId(String(companyId))) return { success: false, message: 'Company not found' };
      query.companyId = String(companyId);
    }

    let attendanceRecords = await Attendance.find(query)
      .populate('eventId', 'title date location')
      .populate('userId', 'name username email')
      .populate('companyId', 'name')
      .lean();

    if (year) {
      attendanceRecords = attendanceRecords.filter(record => {
        if (!record.eventId || !record.eventId.date) return false;
        const d = new Date(record.eventId.date);
        if (isNaN(d.getTime())) return false;
        if (d.getFullYear() !== parseInt(year)) return false;
        
        if (quarter && quarter !== 'All Year') {
          const m = d.getMonth() + 1; // 1-12
          if (quarter === 'Q1' && (m < 1 || m > 3)) return false;
          if (quarter === 'Q2' && (m < 4 || m > 6)) return false;
          if (quarter === 'Q3' && (m < 7 || m > 9)) return false;
          if (quarter === 'Q4' && (m < 10 || m > 12)) return false;
        }
        return true;
      });
    }

    const detailedData = attendanceRecords.map(record => ({
      companyName: record.companyId?.name || 'Individual',
      volunteerName: record.userId?.name || 'Unknown',
      volunteerUsername: record.userId?.username || 'Unknown',
      volunteerEmail: record.userId?.email || '',
      eventTitle: record.eventId?.title || 'Unknown Event',
      eventDate: record.eventId?.date ? new Date(record.eventId.date).toISOString() : '',
      eventLocation: record.eventId?.location || '',
      hoursContributed: record.hoursContributed || 0,
      feedbackScore: record.feedbackScore || '',
      feedbackText: record.feedbackText || '',
      markedAt: record.markedAt ? new Date(record.markedAt).toISOString() : ''
    }));

    return { success: true, data: detailedData };
  } catch (error) {
    console.error('Error exporting detailed attendance data:', error);
    return { success: false, message: error.message };
  }
}

// Live impact stats for homepage
export async function getImpactStats() {
  try {
    await connectDB();
    const [totalHoursResult, completedEvents, ngoCount, orgUsers] = await Promise.all([
      User.aggregate([{ $group: { _id: null, total: { $sum: '$totalVolunteerHours' } } }]),
      Event.countDocuments({ status: 'completed' }),
      // Public homepage: company-private partners are not counted.
      NGOPartner.countDocuments(partnerVisibilityFilter(null)),
      Company.countDocuments({ status: 'active' }),
    ]);
    const totalHours = totalHoursResult[0]?.total || 0;
    return {
      success: true,
      stats: {
        volunteerHours: totalHours,
        eventsCompleted: completedEvents,
        ngoPartners: ngoCount,
        organisations: orgUsers,
      }
    };
  } catch (error) {
    return { success: false, stats: { volunteerHours: 0, eventsCompleted: 0, ngoPartners: 0, organisations: 0 } };
  }
}

// Get admin-wide dashboard impact analytics
export async function getAdminImpactStats(targetYear) {
  try {
    const session = await getSession();
    if (!session) return { success: false, message: 'Not authenticated' };
    const user = await getCurrentUser();
    if (user?.role !== 'admin') return { success: false, message: 'Admin access required' };

    await connectDB();

    const year = targetYear ? parseInt(targetYear, 10) : new Date().getFullYear();

    // 1. Total KPI counters
    const [totalHoursResult, totalEvents, totalNGOs, totalOrgs] = await Promise.all([
      Attendance.aggregate([{ $match: { attended: true } }, { $group: { _id: null, total: { $sum: '$hoursContributed' } } }]),
      Event.countDocuments({ status: 'completed' }),
      NGOPartner.countDocuments(),
      Company.countDocuments({ status: 'active' }),
    ]);

    const totalHours = totalHoursResult[0]?.total || 0;

    // 2. Events completed by year and quarters
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);
    
    const recentEvents = await Event.find({ status: 'completed', date: { $gte: startOfYear, $lte: endOfYear } }).select('date').lean();
    
    const monthlyEventsMap = {};
    for (let i = 0; i < 12; i++) {
      const d = new Date(year, i, 1);
      const mLabel = d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });
      monthlyEventsMap[mLabel] = 0;
    }

    recentEvents.forEach(e => {
      const mLabel = new Date(e.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });
      if (mLabel in monthlyEventsMap) {
        monthlyEventsMap[mLabel]++;
      }
    });

    const monthlyEvents = Object.keys(monthlyEventsMap).map(key => ({
      month: key,
      count: monthlyEventsMap[key]
    }));

    const quarterlyMap = { Q1: { count: 0 }, Q2: { count: 0 }, Q3: { count: 0 }, Q4: { count: 0 } };
    monthlyEvents.forEach((m, idx) => {
      const q = Math.floor(idx / 3) + 1;
      quarterlyMap[`Q${q}`].count += m.count;
    });

    const quarterlyEvents = Object.keys(quarterlyMap).map(q => ({
      quarter: q,
      count: quarterlyMap[q].count
    }));

    // 3. Top corporate organisations by volunteer hours (overall or within year)
    // To match the CSR tracking, let's filter top corps by year
    const orgStats = await Attendance.aggregate([
      { $match: { attended: true, markedAt: { $gte: startOfYear, $lte: endOfYear } } },
      { $group: {
        _id: '$companyId',
        hours: { $sum: '$hoursContributed' },
        volunteers: { $sum: 1 }
      }},
      { $sort: { hours: -1 } },
      { $limit: 6 }
    ]);

    const topCompanies = await getCompaniesByIds(orgStats.map((o) => o._id));
    const topOrgs = orgStats.map((o) => ({
      name: topCompanies.get(String(o._id))?.name || 'Individual',
      logoUrl: topCompanies.get(String(o._id))?.logoUrl || '',
      hours: o.hours,
      volunteers: o.volunteers
    }));

    return {
      success: true,
      stats: {
        totalHours,
        totalEvents,
        totalNGOs,
        totalOrgs,
        monthlyEvents,
        quarterlyEvents,
        topOrgs
      }
    };
  } catch (error) {
    console.error('Error generating admin impact stats:', error);
    return { success: false, message: error.message };
  }
}
