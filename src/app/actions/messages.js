'use server'

import connectDB from '@/lib/db';
import User from '@/models/User';
import Message from '@/models/Message';
import mongoose, { isValidObjectId } from 'mongoose';
import { getCompaniesByIds, isCorporate } from '@/lib/company';
import { getCurrentUser } from '@/lib/auth';
import { picturesFor } from '@/lib/pictures';

const NOBODY = { _id: { $in: [] } };

// Who `user` may message, as a User filter; null when chat is not available for
// the role. getChatContacts lists these people and sendMessage only delivers to them.
function chatContactFilter(user) {
  if (!user) return null;
  switch (user.role) {
    case 'admin':
      return { role: { $in: ['ngo', 'org_spoc', 'employee'] } };
    case 'ngo':
    case 'employee':
      return { role: 'admin' };
    case 'org_spoc':
      // Fail closed: a SPOC without a company reaches admins only.
      return isCorporate(user)
        ? { $or: [{ role: 'admin' }, { role: 'org_member', companyId: user.companyId }] }
        : { role: 'admin' };
    case 'org_member':
      // Fail closed: an employee without a company reaches no one.
      return isCorporate(user) ? { role: 'org_spoc', companyId: user.companyId } : NOBODY;
    default:
      return null;
  }
}

export async function getChatContacts() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: false, message: 'Not authenticated' };
    await connectDB();

    const filter = chatContactFilter(currentUser);
    if (!filter) return { success: false, message: 'Chat not available for your role' };
    const contacts = await User.find(filter).select('name role companyId ngoId ngoName').lean();

    const unreadCounts = await Message.aggregate([
      { $match: { receiver: currentUser._id, read: false } },
      { $group: { _id: '$sender', count: { $sum: 1 } } },
    ]);
    const unreadMap = {};
    unreadCounts.forEach((u) => { unreadMap[u._id.toString()] = u.count; });

    const contactCompanies = await getCompaniesByIds(contacts.map((c) => c.companyId));
    const pictureOf = await picturesFor(contacts);
    const serialized = contacts.map((c) => ({
      _id: c._id.toString(),
      name: c.name,
      role: c.role,
      picture: pictureOf(c._id),
      companyName: contactCompanies.get(String(c.companyId))?.name || null,
      ngoName: c.ngoName || null,
      ngoId: c.ngoId || null,
      unread: unreadMap[c._id.toString()] || 0,
    }));

    return { success: true, contacts: serialized };
  } catch (error) {
    console.error('Error getting chat contacts:', error);
    return { success: false, message: 'Could not load your contacts. Please try again.' };
  }
}

export async function getMessages(contactId) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: false, message: 'Not authenticated' };
    const contactFilter = chatContactFilter(currentUser);
    if (!contactFilter) return { success: false, message: 'Chat not available for your role' };
    await connectDB();

    // Same contact set as sendMessage; unknown and malformed ids answer the same.
    const refused = { success: false, message: 'You cannot view this conversation' };
    if (typeof contactId !== 'string' || !isValidObjectId(contactId)) return refused;
    if (!(await User.exists({ $and: [{ _id: contactId }, contactFilter] }))) return refused;

    const cId = new mongoose.Types.ObjectId(contactId);
    const meId = currentUser._id;

    await Message.updateMany(
      { sender: cId, receiver: meId, read: false },
      { $set: { read: true } }
    );

    const messages = await Message.find({
      $or: [
        { sender: meId, receiver: cId },
        { sender: cId, receiver: meId },
      ],
    })
      .populate('sender', 'name role')
      .sort({ createdAt: 1 })
      .lean();

    const serialized = messages.map((m) => ({
      _id: m._id.toString(),
      content: m.content,
      fileUrl: m.fileUrl || null,
      fileName: m.fileName || null,
      fileType: m.fileType || null,
      read: m.read,
      createdAt: m.createdAt.toISOString(),
      sender: {
        _id: m.sender._id.toString(),
        name: m.sender.name,
        role: m.sender.role,
      },
      isMine: m.sender._id.toString() === meId.toString(),
    }));

    return { success: true, messages: serialized };
  } catch (error) {
    console.error('Error getting messages:', error);
    return { success: false, message: 'Could not load messages. Please try again.' };
  }
}

export async function sendMessage(formData) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { success: false, message: 'Not authenticated' };
    const contactFilter = chatContactFilter(currentUser);
    if (!contactFilter) return { success: false, message: 'Chat not available for your role' };
    await connectDB();

    const receiverId = formData.get('receiverId');
    const content = formData.get('content')?.trim() || '';
    const fileUrl = formData.get('fileUrl') || null;
    const fileName = formData.get('fileName') || null;
    const fileType = formData.get('fileType') || null;

    if (!receiverId) return { success: false, message: 'Receiver is required' };
    if (!content && !fileUrl) return { success: false, message: 'Message or file is required' };

    // Only someone in the sender's contact list; unknown and malformed ids answer the same.
    const refused = { success: false, message: 'You cannot message this person' };
    if (typeof receiverId !== 'string' || !isValidObjectId(receiverId)) return refused;
    if (!(await User.exists({ $and: [{ _id: receiverId }, contactFilter] }))) return refused;

    const message = await Message.create({
      sender: currentUser._id,
      receiver: new mongoose.Types.ObjectId(receiverId),
      content,
      fileUrl,
      fileName,
      fileType,
    });

    return {
      success: true,
      message: {
        _id: message._id.toString(),
        content: message.content,
        fileUrl: message.fileUrl,
        fileName: message.fileName,
        fileType: message.fileType,
        read: message.read,
        createdAt: message.createdAt.toISOString(),
        sender: { _id: currentUser._id.toString(), name: currentUser.name, role: currentUser.role },
        isMine: true,
      },
    };
  } catch (error) {
    console.error('Error sending message:', error);
    return { success: false, message: 'Could not send your message. Please try again.' };
  }
}

export async function getUnreadCount() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) return { count: 0 };
    await connectDB();
    const count = await Message.countDocuments({ receiver: currentUser._id, read: false });
    return { count };
  } catch {
    return { count: 0 };
  }
}
