'use client';

import { useState, useEffect, useTransition, useCallback } from 'react';
import Avatar from '@/components/Avatar';
import LoginLink from '@/components/LoginLink';
import { activeHref } from '@/lib/activeLink';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import useAuthStore from '@/store/authStore';
import { logout, getUnreadCount } from '@/app/actions';
import { toast } from 'sonner';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { LogOut, Menu, X, LayoutDashboard, CalendarDays, Users, FileText, Building2, MessageSquare, Settings, Briefcase, HeartHandshake } from 'lucide-react';

const Logo = () => (
  <Link href="/" className="flex shrink-0 items-center">
    <Image
      src="/kindera-logo.png"
      alt="Kindera"
      width={110}
      height={36}
      className="object-contain"
    />
  </Link>
);

const BAR = {
  background: 'rgba(255, 255, 255, 0.95)',
  backdropFilter: 'blur(12px)',
  boxShadow: '0 1px 0 0 rgba(0,0,0,0.06)',
};

// These pages have their own header.
const PUBLIC_PAGES = ['/', '/partners'];

const Navbar = () => {
  const { user, clearAuth, isAuthenticated } = useAuthStore();
  const isAdmin = user?.role === 'admin';
  const router = useRouter();
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useDialogA11y(isMenuOpen, () => setIsMenuOpen(false));

  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isMenuOpen]);

  const isChatUser = ['admin', 'ngo', 'org_spoc', 'employee', 'org_member'].includes(user?.role);

  const fetchUnread = useCallback(async () => {
    if (!isChatUser) return;
    const res = await getUnreadCount();
    setUnreadCount(res.count || 0);
  }, [isChatUser]);

  useEffect(() => {
    if (!isChatUser) return;
    fetchUnread();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchUnread();
    }, 10000);
    const onVisible = () => { if (document.visibilityState === 'visible') fetchUnread(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isChatUser, fetchUnread]);

  const handleLogout = async () => {
    try {
      await logout();
      clearAuth();
      toast.success('Logged out successfully');
      startTransition(() => router.push('/'));
    } catch {
      toast.error('Logout failed');
    }
  };

  if (PUBLIC_PAGES.includes(pathname)) return null;

  // Signed out, or not known yet: the logo always leads home, and Login shows once the
  // server has said that nobody is signed in.
  if (!isAuthenticated()) {
    return (
      <>
        <header className="fixed top-0 left-0 right-0 z-50" style={BAR}>
          <nav className="max-w-[1200px] mx-auto px-5 h-[60px] flex items-center justify-between gap-4">
            <Logo />
            {user === null && pathname !== '/login' && (
              <LoginLink className="rounded-full bg-brand px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-strong">Login</LoginLink>
            )}
          </nav>
        </header>
        <div className="h-[60px]" />
      </>
    );
  }

  // Build nav links based on role
  const navLinks = [];
  if (isAdmin || user?.role === 'employee') {
    navLinks.push({ label: 'Dashboard', href: '/admin', icon: LayoutDashboard });
    if (isAdmin) {
      // Company management is admin-only.
      navLinks.push({ label: 'Companies', href: '/admin/companies', icon: Briefcase });
      navLinks.push({ label: 'Events', href: '/admin/events', icon: CalendarDays });
      navLinks.push({ label: 'Corporate', href: '/admin/corporate', icon: Building2 });
      navLinks.push({ label: 'Users', href: '/admin/users', icon: Users });
    }
    // Staff manage the partner list; everyone else reads it.
    navLinks.push({ label: 'NGO Partners', href: '/admin/ngo-partners', icon: Building2 });
    navLinks.push({ label: 'Messages', href: '/messages', icon: MessageSquare, badge: true });
  } else if (user?.role === 'org_spoc') {
    navLinks.push({ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard });
    navLinks.push({ label: 'My Team', href: '/dashboard/team', icon: Users });
    navLinks.push({ label: 'Events', href: '/events', icon: CalendarDays });
    navLinks.push({ label: 'NGO Partners', href: '/ngo-partners', icon: Building2 });
    navLinks.push({ label: 'My NGOs', href: '/dashboard/my-ngos', icon: HeartHandshake });
    navLinks.push({ label: 'Messages', href: '/messages', icon: MessageSquare, badge: true });
  } else if (user?.role === 'org_member' || user?.role === 'volunteer') {
    navLinks.push({ label: 'My Impact', href: '/dashboard/my-impact', icon: LayoutDashboard });
    navLinks.push({ label: 'Events', href: '/events', icon: CalendarDays });
    navLinks.push({ label: 'NGO Partners', href: '/ngo-partners', icon: Building2 });
    if (user?.role === 'org_member') {
      navLinks.push({ label: 'My NGOs', href: '/dashboard/my-ngos', icon: HeartHandshake });
      navLinks.push({ label: 'Messages', href: '/messages', icon: MessageSquare, badge: true });
    }
  } else if (user?.role === 'ngo') {
    navLinks.push({ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard });
    navLinks.push({ label: 'Events', href: '/events', icon: CalendarDays });
    navLinks.push({ label: 'Documents', href: '/dashboard/documents', icon: FileText });
    navLinks.push({ label: 'Messages', href: '/messages', icon: MessageSquare, badge: true });
  }

  const current = activeHref(navLinks.map((l) => l.href), pathname);
  const picture = user.picture && <Avatar name={user.name} src={user.picture} className="size-9 rounded-lg" />;

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50" style={BAR}>
        {/* Progress bar when navigating */}
        {isPending && (
          <div className="absolute top-0 left-0 h-[2px] bg-emerald-500 animate-pulse w-full" />
        )}

        <nav className="max-w-[1200px] mx-auto px-5 h-[60px] flex items-center justify-between gap-4">
          {/* Logo */}
          <Logo />

          {/* Desktop Nav Links */}
          <div className="hidden lg:flex min-w-0 items-center gap-0.5 xl:gap-1">
            {navLinks.map((link) => {
              const isActive = link.href === current;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative shrink-0 whitespace-nowrap px-2.5 xl:px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-brand/8 text-brand'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {link.label}
                    {link.badge && unreadCount > 0 && (
                      <span className="bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[16px] text-center leading-none">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </span>
                  {isActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-brand rounded-full" />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right: User info + Logout */}
          {/* Below xl the name block is hidden and Settings/Logout show as icons, so the links never collide. */}
          <div className="hidden lg:flex shrink-0 items-center gap-1 xl:gap-3">
            {picture}
            <div className="hidden xl:block max-w-[10rem] text-right" title={user?.name}>
              <p className="truncate text-[13px] font-semibold text-gray-900 leading-none">{user?.name}</p>
              <p className="truncate text-xs text-gray-500 capitalize mt-0.5">{user?.role?.replace(/_/g, ' ')}</p>
            </div>
            <div className="w-[1px] h-5 bg-gray-200 mx-1" />
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              className="flex items-center gap-1.5 whitespace-nowrap px-2.5 xl:px-3 py-1.5 rounded-lg text-[13px] font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-all"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline">Settings</span>
            </Link>
            <button
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
              className="flex items-center gap-1.5 whitespace-nowrap px-2.5 xl:px-3 py-1.5 rounded-lg text-[13px] font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 transition-all"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline">Logout</span>
            </button>
          </div>

          {/* Mobile hamburger */}
          <button
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 -mr-2 rounded-lg hover:bg-gray-100 transition-colors relative"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-expanded={isMenuOpen}
            aria-controls="app-mobile-menu"
            aria-label={
              (isMenuOpen ? 'Close menu' : 'Open menu') +
              (isChatUser && unreadCount > 0 ? `, ${unreadCount} unread message${unreadCount === 1 ? '' : 's'}` : '')
            }
          >
            {isMenuOpen ? <X className="w-5 h-5 text-gray-700" aria-hidden="true" /> : <Menu className="w-5 h-5 text-gray-700" aria-hidden="true" />}
            {/* Mobile unread dot */}
            {isChatUser && unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
            )}
          </button>
        </nav>
      </header>

      {/* Spacer so content doesn't hide under fixed header */}
      <div className="h-[60px]" />

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-40 bg-white flex flex-col pt-[60px]" onClick={() => setIsMenuOpen(false)}>
          <div
            id="app-mobile-menu"
            ref={menuRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="flex flex-col p-4 gap-1 outline-none"
            onClick={e => e.stopPropagation()}
          >
            {navLinks.map((link) => {
              const isActive = link.href === current;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMenuOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-[15px] font-medium transition-colors ${
                    isActive
                      ? 'bg-brand/8 text-brand'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {link.label}
                  {link.badge && unreadCount > 0 && (
                    <span className="ml-auto bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}

            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex items-center gap-3 px-4 mb-3">
                {picture}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">{user?.name}</p>
                  <p className="text-xs text-gray-500 capitalize">{user?.role?.replace(/_/g, ' ')}</p>
                </div>
              </div>
              <Link
                href="/settings"
                onClick={() => setIsMenuOpen(false)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-[15px] font-medium text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <Settings className="w-5 h-5" />
                Settings
              </Link>
              <button
                onClick={() => { setIsMenuOpen(false); handleLogout(); }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-[15px] font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;