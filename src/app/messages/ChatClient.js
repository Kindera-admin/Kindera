'use client';

import { cldImage } from '@/lib/cloudinary';
import { useState, useEffect, useRef, useTransition, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getMessages, sendMessage, markAnnouncementRead } from '@/app/actions';
import Avatar from '@/components/Avatar';
import { fileHref } from '@/lib/storedFile';
import { uploadFile } from '@/lib/uploadFile';
import { toast } from 'sonner';
import {
  Send, Paperclip, MessageSquare, Search, X, File,
  ImageIcon, FileText, Loader2, ChevronLeft, ChevronRight, Bell
} from 'lucide-react';

const ROLE_LABEL = {
  admin: 'Admin',
  ngo: 'NGO Partner',
  org_spoc: 'Corporate SPOC',
  employee: 'Team / Employee',
  org_member: 'Team Member',
};

const ROLE_COLORS = {
  admin: { bg: 'bg-brand', text: 'text-brand', light: 'bg-brand-tint' },
  ngo: { bg: 'bg-indigo-600', text: 'text-indigo-700', light: 'bg-indigo-50' },
  org_spoc: { bg: 'bg-blue-600', text: 'text-blue-600', light: 'bg-blue-50' },
  employee: { bg: 'bg-orange-500', text: 'text-orange-500', light: 'bg-orange-50' },
  org_member: { bg: 'bg-teal-600', text: 'text-teal-600', light: 'bg-teal-50' },
};

function getInitials(name) {
  return name
    ? name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : '?';
}

function formatTime(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now - d) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
}

function ChatAvatar({ name, role, src, size = 'md' }) {
  const colors = ROLE_COLORS[role] || ROLE_COLORS.admin;
  const sizeClass = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-11 h-11 text-sm' : 'w-10 h-10 text-sm';
  return <Avatar name={name} initials={getInitials(name)} src={src} className={`${sizeClass} ${colors.bg} rounded-full text-white`} />;
}

function FilePreview({ fileUrl, fileName, fileType }) {
  const isImage = fileType === 'image' || /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(fileUrl || '');
  const isPdf = fileType === 'pdf' || /\.pdf$/i.test(fileUrl || '');

  if (isImage) {
    return (
      <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="block mt-2 max-w-[220px]">
        <img src={cldImage(fileUrl, 600)} loading="lazy" decoding="async" alt={fileName || 'Image'} className="rounded-xl max-h-44 object-cover border border-white/20" />
      </a>
    );
  }
  return (
    <a
      href={fileHref(fileUrl, fileName)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 flex items-center gap-2 bg-white/20 hover:bg-white/30 border border-white/20 rounded-xl px-3 py-2 transition-colors group"
    >
      {isPdf ? <FileText className="w-4 h-4 flex-shrink-0" /> : <File className="w-4 h-4 flex-shrink-0" />}
      <span className="text-xs font-medium truncate max-w-[160px]">{fileName || 'Attached file'}</span>
    </a>
  );
}

export default function ChatClient({ contacts, currentUser, initialContactId, announcements: initialAnnouncements = [] }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'announcements'
  const [search, setSearch] = useState('');
  const [activeContact, setActiveContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [contactList, setContactList] = useState(contacts);
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isPending, startTransition] = useTransition();
  const bottomRef = useRef(null);
  const fileRef = useRef(null);
  const textareaRef = useRef(null);
  const pollRef = useRef(null);

  const filteredContacts = contactList.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.companyName || c.ngoName || '').toLowerCase().includes(search.toLowerCase())
  );

  const grouped = {
    admin: filteredContacts.filter((c) => c.role === 'admin'),
    ngo: filteredContacts.filter((c) => c.role === 'ngo'),
    org_spoc: filteredContacts.filter((c) => c.role === 'org_spoc'),
    employee: filteredContacts.filter((c) => c.role === 'employee'),
    org_member: filteredContacts.filter((c) => c.role === 'org_member'),
  };

  const totalUnread = contactList.reduce((s, c) => s + (c.unread || 0), 0);
  const totalUnreadAnnouncements = announcements.filter(a => !a.read).length;

  const loadMessages = useCallback(async (contactId, silent = false) => {
    if (!contactId) return;
    if (!silent) setLoadingMessages(true);
    const res = await getMessages(contactId);
    if (res.success) {
      setMessages(res.messages);
      // Mark contact as read in sidebar
      setContactList((prev) =>
        prev.map((c) => (c._id === contactId ? { ...c, unread: 0 } : c))
      );
    }
    if (!silent) setLoadingMessages(false);
  }, []);

  // Poll for new messages every 5s when a contact is selected
  useEffect(() => {
    if (!activeContact) return;
    loadMessages(activeContact._id);
    pollRef.current = setInterval(() => {
      if (document.visibilityState === 'visible') loadMessages(activeContact._id, true);
    }, 5000);
    return () => clearInterval(pollRef.current);
  }, [activeContact, loadMessages]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-select contact from URL param
  useEffect(() => {
    if (initialContactId && contacts.length > 0) {
      const c = contacts.find((x) => x._id === initialContactId);
      if (c) setActiveContact(c);
    }
  }, [initialContactId, contacts]);

  const handleSend = async () => {
    if (!text.trim() || !activeContact) return;
    const fd = new FormData();
    fd.append('receiverId', activeContact._id);
    fd.append('content', text.trim());
    setText('');
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    startTransition(async () => {
      const res = await sendMessage(fd);
      if (res.success) {
        setMessages((prev) => [...prev, res.message]);
      } else {
        toast.error(res.message || 'Failed to send');
      }
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeContact) return;

    setUploading(true);
    try {
      const url = await uploadFile(file, 'kindera/chat');

      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf';
      const fileType = isImage ? 'image' : isPdf ? 'pdf' : 'file';

      const msgFd = new FormData();
      msgFd.append('receiverId', activeContact._id);
      msgFd.append('content', '');
      msgFd.append('fileUrl', url);
      msgFd.append('fileName', file.name);
      msgFd.append('fileType', fileType);

      const result = await sendMessage(msgFd);
      if (result.success) {
        setMessages((prev) => [...prev, result.message]);
        toast.success('File sent!');
      } else {
        toast.error(result.message);
      }
    } catch (err) {
      toast.error(err.message || 'File upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleMarkAnnouncementRead = async (id) => {
    // Optimistic update
    setAnnouncements(prev => prev.map(a => a._id === id ? { ...a, read: true } : a));
    await markAnnouncementRead(id);
  };

  return (
    <div className="fixed inset-0 top-[60px] flex bg-gray-50">
      <h1 className="sr-only">Messages</h1>
      {/* ── Sidebar ── */}
      <aside className={`${activeContact ? 'max-md:hidden' : ''} w-full md:w-80 flex-shrink-0 bg-white border-r border-gray-100 flex flex-col h-full`}>
        {/* Header Tabs */}
        <div className="px-5 pt-5 pb-3 border-b border-gray-50">
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setActiveTab('chats')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'chats' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              Chats
              {totalUnread > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-xs ${activeTab === 'chats' ? 'bg-white text-brand' : 'bg-red-500 text-white'}`}>
                  {totalUnread}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('announcements')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'announcements' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              Announcements
              {totalUnreadAnnouncements > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-xs ${activeTab === 'announcements' ? 'bg-white text-brand' : 'bg-red-500 text-white'}`}>
                  {totalUnreadAnnouncements}
                </span>
              )}
            </button>
          </div>
          {activeTab === 'chats' && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts..."
                className="w-full pl-8 pr-3 py-2 text-sm bg-gray-50 border border-gray-100 rounded-xl outline-none focus:border-brand/30 focus:bg-white transition-all"
              />
            </div>
          )}
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto py-2">
          {activeTab === 'chats' ? (
            <>
              {Object.entries(grouped).map(([role, list]) => {
            if (!list.length) return null;
            return (
              <div key={role} className="mb-1">
                <p className="px-5 py-1.5 text-xs font-bold uppercase tracking-widest text-gray-500">
                  {ROLE_LABEL[role]}
                </p>
                {list.map((contact) => {
                  const isActive = activeContact?._id === contact._id;
                  const colors = ROLE_COLORS[contact.role] || ROLE_COLORS.admin;
                  return (
                    <button
                      key={contact._id}
                      onClick={() => setActiveContact(contact)}
                      className={`w-full flex items-center gap-3 px-4 py-3 transition-all text-left ${
                        isActive ? 'bg-brand-tint' : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="relative">
                        <ChatAvatar name={contact.name} role={contact.role} src={contact.picture} />
                        {contact.unread > 0 && (
                          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold w-4 h-4 rounded-full flex items-center justify-center">
                            {contact.unread > 9 ? '9+' : contact.unread}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${isActive ? 'text-brand' : 'text-gray-900'}`}>
                          {contact.name}
                        </p>
                        <p className={`text-xs truncate ${colors.text} font-medium`}>
                          {contact.companyName || contact.ngoName || ROLE_LABEL[contact.role]}
                        </p>
                      </div>
                      {contact.unread > 0 && (
                        <span className="flex-shrink-0 bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                          {contact.unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
          {filteredContacts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-gray-500">
              <Search className="w-8 h-8 mb-2 opacity-40" />
              <p className="text-sm">No contacts found</p>
            </div>
          )}
            </>
          ) : (
            <div className="px-3">
              {announcements.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-500">
                  <Bell className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm">No announcements</p>
                </div>
              ) : (
                announcements.map((announcement) => (
                  <div
                    key={announcement._id}
                    onClick={() => {
                      if (!announcement.read) handleMarkAnnouncementRead(announcement._id);
                    }}
                    className={`mb-3 p-4 rounded-xl border transition-all cursor-pointer ${
                      !announcement.read ? 'bg-brand-tint border-brand/20 shadow-sm' : 'bg-white border-gray-100 hover:border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h4 className={`text-sm font-bold ${!announcement.read ? 'text-brand' : 'text-gray-900'}`}>
                        {announcement.title}
                      </h4>
                      {!announcement.read && <span className="w-2 h-2 rounded-full bg-red-500 mt-1 flex-shrink-0" />}
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed">{announcement.content}</p>
                    <p className="text-xs text-gray-500 mt-3">{formatTime(announcement.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>

      {/* ── Main Chat Window ── */}
      <main className={`${activeContact ? '' : 'max-md:hidden'} flex-1 min-w-0 flex flex-col h-full overflow-hidden`}>
        {activeContact ? (
          <>
            {/* Chat Header */}
            <div className="flex-shrink-0 bg-white border-b border-gray-100 px-3 md:px-6 py-3.5 flex items-center gap-2 md:gap-4 shadow-sm">
              <button type="button" onClick={() => setActiveContact(null)} aria-label="Back to contacts" className="md:hidden inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100">
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <ChatAvatar name={activeContact.name} role={activeContact.role} src={activeContact.picture} size="lg" />
              <div>
                <h3 className="font-bold text-gray-900 text-[15px]">{activeContact.name}</h3>
                <p className={`text-xs font-medium ${ROLE_COLORS[activeContact.role]?.text}`}>
                  {activeContact.companyName || activeContact.ngoName || ROLE_LABEL[activeContact.role]}
                </p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3">
              {loadingMessages ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="w-6 h-6 text-brand animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-3">
                  <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
                    <MessageSquare className="w-8 h-8 text-gray-300" />
                  </div>
                  <p className="text-sm font-medium">No messages yet</p>
                  <p className="text-xs text-gray-500">Start the conversation below</p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const showDate =
                    idx === 0 ||
                    new Date(messages[idx - 1].createdAt).toDateString() !==
                      new Date(msg.createdAt).toDateString();
                  return (
                    <div key={msg._id}>
                      {showDate && (
                        <div className="flex items-center gap-3 my-4">
                          <div className="flex-1 h-px bg-gray-100" />
                          <span className="text-xs text-gray-500 font-medium">
                            {new Date(msg.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata',
                              weekday: 'long', day: 'numeric', month: 'long',
                            })}
                          </span>
                          <div className="flex-1 h-px bg-gray-100" />
                        </div>
                      )}
                      <div className={`flex items-end gap-2.5 ${msg.isMine ? 'justify-end' : 'justify-start'}`}>
                        {!msg.isMine && (
                          <ChatAvatar name={msg.sender.name} role={msg.sender.role} src={activeContact.picture} size="sm" />
                        )}
                        <div className={`max-w-[65%] ${msg.isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                          {msg.isMine ? (
                            <div
                              className="px-4 py-2.5 rounded-2xl rounded-br-sm text-white text-sm shadow-sm"
                              style={{ background: 'linear-gradient(135deg, #0d3b26 0%, #1a5c3a 100%)' }}
                            >
                              {msg.content && <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>}
                              {msg.fileUrl && <FilePreview fileUrl={msg.fileUrl} fileName={msg.fileName} fileType={msg.fileType} />}
                              <p className="text-xs text-white/60 mt-1 text-right">{formatTime(msg.createdAt)}</p>
                            </div>
                          ) : (
                            <div className="px-4 py-2.5 rounded-2xl rounded-bl-sm bg-white border border-gray-100 text-gray-800 text-sm shadow-sm">
                              {msg.content && <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>}
                              {msg.fileUrl && (
                                <div className="mt-2">
                                  <FilePreview fileUrl={msg.fileUrl} fileName={msg.fileName} fileType={msg.fileType} />
                                </div>
                              )}
                              <p className="text-xs text-gray-500 mt-1">{formatTime(msg.createdAt)}</p>
                            </div>
                          )}
                        </div>
                        {msg.isMine && (
                          <ChatAvatar name={currentUser.name} role={currentUser.role} size="sm" />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input Bar */}
            <div className="flex-shrink-0 bg-white border-t border-gray-100 px-5 py-4">
              <div className="flex items-end gap-3 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 focus-within:border-brand/40 focus-within:bg-white transition-all shadow-sm">
                <input
                  type="file"
                  ref={fileRef}
                  onChange={handleFile}
                  className="hidden"
                  accept="image/*,.pdf,.doc,.docx"
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="hit-target flex-shrink-0 p-1.5 text-gray-500 hover:text-brand hover:bg-brand/10 rounded-xl transition-all"
                  title="Attach file"
                  aria-label="Attach file"
                >
                  {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Paperclip className="w-5 h-5" />}
                </button>
                <textarea
                  ref={textareaRef}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    // Auto-resize
                    const el = e.target;
                    el.style.height = 'auto';
                    el.style.height = Math.min(el.scrollHeight, 128) + 'px';
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message…"
                  rows={1}
                  className="flex-1 bg-transparent resize-none text-sm text-gray-800 outline-none placeholder-gray-500 leading-relaxed"
                  style={{ height: 'auto', maxHeight: '128px', overflowY: 'auto' }}
                />
                <button
                  onClick={handleSend}
                  aria-label="Send message"
                  disabled={!text.trim() || isPending}
                  className={`flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                    text.trim() && !isPending
                      ? 'bg-brand hover:bg-brand-strong text-white shadow-md shadow-brand/30'
                      : 'bg-gray-100 text-gray-300 cursor-not-allowed'
                  }`}
                >
                  {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1.5 ml-1">
                Press <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs font-mono">Enter</kbd> to send · <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs font-mono">Shift+Enter</kbd> for new line
              </p>
            </div>
          </>
        ) : activeTab === 'announcements' ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-500">
            <div
              className="w-24 h-24 rounded-3xl flex items-center justify-center shadow-lg"
              style={{ background: 'linear-gradient(135deg, #0d3b26 0%, #2e7d52 100%)' }}
            >
              <Bell className="w-12 h-12 text-white" />
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold text-gray-700 mb-1">System Announcements</h3>
              <p className="text-sm text-gray-500 max-w-xs">
                Select an announcement on the left to read automated wrap-up reports and important updates.
              </p>
            </div>
          </div>
        ) : (
          /* Empty state */
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-500">
            <div
              className="w-24 h-24 rounded-3xl flex items-center justify-center shadow-lg"
              style={{ background: 'linear-gradient(135deg, #0d3b26 0%, #2e7d52 100%)' }}
            >
              <MessageSquare className="w-12 h-12 text-white" />
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold text-gray-700 mb-1">Kindera Messages</h3>
              <p className="text-sm text-gray-500 max-w-xs">
                Select a contact from the left sidebar to start a secure conversation, share documents, or exchange reports.
              </p>
            </div>
            {contactList.length > 0 && (
              <button
                onClick={() => setActiveContact(contactList[0])}
                className="mt-2 flex items-center gap-2 px-5 py-2.5 bg-brand text-white text-sm font-semibold rounded-xl hover:bg-brand-strong transition-colors"
              >
                Start Chatting <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
