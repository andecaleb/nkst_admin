'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShieldCheck,
  FileCheck2,
  Flag,
  Images,
  BookOpen,
  Building2,
  Users,
  FileSpreadsheet,
  UsersRound,
  Store,
  Megaphone,
  Mail,
  ScrollText,
  LogOut,
  MonitorSmartphone,
  Menu,
  X,
  AlertTriangle,
  ShieldAlert,
  ChevronRight,
  ChevronDown,
  Award,
  UserCheck,
  KeyRound,
  Briefcase,
  Tags,
  UserCog,
  Activity,
  BellRing,
  FolderKanban,
  Network,
} from 'lucide-react';
import { useAuth, type AuthContextValue } from '@/lib/auth-context';
import { api } from '@/lib/api-client';
import { Badge, Button, Modal } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/format';
import type { SessionRecord } from '@/types/api';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: (auth: Pick<AuthContextValue, 'isHqAdmin' | 'isChurchAdmin' | 'isGroupAdmin' | 'can'> & { isCatechismLeader?: boolean }) => boolean;
}

export interface NavGroup {
  title: string;
  collapsible?: boolean;
  separatorAfter?: boolean;
  hideHeading?: boolean;
  items: NavItem[];
}

const SIDEBAR_STORAGE_KEY = 'nkst_sidebar_expanded_group';

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    collapsible: false,
    hideHeading: true,
    separatorAfter: true,
    items: [
      {
        label: 'Dashboard',
        href: '/',
        icon: LayoutDashboard,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin || a.can('branch.super_admin'),
      },
      {
        label: 'Wallboard',
        href: '/wallboard',
        icon: Activity,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.can('branch.super_admin'),
      },
    ],
  },
  {
    title: 'Verification',
    collapsible: false,
    hideHeading: true,
    separatorAfter: true,
    items: [
      {
        label: 'Verification Queue',
        href: '/verification',
        icon: ShieldCheck,
        visible: (a) => a.isHqAdmin || a.can('members.verify') || Boolean(a.isCatechismLeader),
      },
    ],
  },
  {
    title: 'Community Content',
    collapsible: true,
    items: [
      {
        label: 'All Posts',
        href: '/moderation/posts',
        icon: FileCheck2,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin,
      },
      {
        label: 'Content Reports',
        href: '/moderation/reports',
        icon: Flag,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin,
      },
      {
        label: 'Media Gallery',
        href: '/moderation/gallery',
        icon: Images,
        visible: (a) =>
          a.isHqAdmin ||
          a.isChurchAdmin ||
          a.can('media_gallery.moderate') ||
          a.can('branch.super_admin'),
      },
      {
        label: 'Resources Review',
        href: '/moderation/resources',
        icon: BookOpen,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin,
      },
    ],
  },
  {
    title: 'Community',
    collapsible: true,
    items: [
      {
        label: 'Churches',
        href: '/churches',
        icon: Building2,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.can('branch.super_admin'),
      },
      {
        label: 'Members & RBAC',
        href: '/members',
        icon: Users,
        visible: (a) => a.isHqAdmin || a.can('members.view'),
      },
      {
        label: 'Import Members',
        href: '/members/import',
        icon: FileSpreadsheet,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.can('branch.super_admin'),
      },
      {
        label: 'Groups',
        href: '/groups',
        icon: UsersRound,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin,
      },
    ],
  },
  {
    title: 'Governance',
    collapsible: true,
    items: [
      {
        label: 'HQ Positions',
        href: '/hq/positions',
        icon: Award,
        // Strictly HQ Platform Admin ONLY (never shown to Church Admin or branch.super_admin)
        visible: (a) => a.isHqAdmin,
      },
      {
        label: 'Branch Positions',
        href: '/branch/positions',
        icon: UserCheck,
        visible: (a) => a.can('positions.assign'),
      },
      {
        label: 'Position Permissions',
        href: '/branch/permissions',
        icon: KeyRound,
        visible: (a) => a.can('branch.super_admin'),
      },
      {
        label: 'Regions & Assignments',
        href: '/regions',
        icon: Network,
        visible: (a) => a.isHqAdmin,
      },
      {
        label: 'Alerts & Notices',
        href: '/alerts',
        icon: BellRing,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin,
      },
      {
        label: 'Projects',
        href: '/projects',
        icon: FolderKanban,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin,
      },
    ],
  },
  {
    title: 'Operations',
    collapsible: true,
    items: [
      {
        label: 'Jobs & Vacancies',
        href: '/jobs',
        icon: Briefcase,
        visible: (a) =>
          a.isHqAdmin ||
          a.isChurchAdmin ||
          a.can('jobs.review') ||
          a.can('jobs.manage') ||
          a.can('branch.super_admin'),
      },
      {
        label: 'Industries & Skills',
        href: '/classifications',
        icon: Tags,
        visible: (a) => a.isHqAdmin,
      },
      {
        label: 'Marketplace',
        href: '/marketplace',
        icon: Store,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin,
      },
      {
        label: 'Communications',
        href: '/communications',
        icon: Megaphone,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin,
      },
      {
        label: 'Messages',
        href: '/messages',
        icon: Mail,
        visible: (a) => a.isHqAdmin || a.isChurchAdmin || a.isGroupAdmin,
      },
      {
        label: 'Audit Logs',
        href: '/audit',
        icon: ScrollText,
        visible: (a) => a.isHqAdmin,
      },
    ],
  },
];

export function getVisibleNavGroups(
  auth: Pick<AuthContextValue, 'isHqAdmin' | 'isChurchAdmin' | 'isGroupAdmin' | 'can'> & { isCatechismLeader?: boolean },
): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.visible(auth)),
  })).filter((group) => group.items.length > 0);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const {
    member,
    roles,
    permissions,
    loading,
    isAuthenticated,
    hasAdminAccess,
    isHqAdmin,
    isChurchAdmin,
    isGroupAdmin,
    isCatechismLeader,
    can,
    suspensionNotice,
    logout,
    logoutAll,
  } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const findGroupForPath = (path: string): string | null => {
    for (const group of NAV_GROUPS) {
      if (!group.collapsible) continue;
      const matched = group.items.some((item) =>
        item.href === '/' || item.href === '/members'
          ? path === item.href
          : path === item.href || path.startsWith(`${item.href}/`),
      );
      if (matched) return group.title;
    }
    return null;
  };

  const [expandedGroup, setExpandedGroup] = useState<string | null>(() => {
    const activeGroup = findGroupForPath(pathname);
    if (activeGroup) return activeGroup;
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (saved) return saved;
      } catch {
        // Ignore storage errors
      }
    }
    return 'Community Content';
  });

  useEffect(() => {
    const activeGroup = findGroupForPath(pathname);
    if (activeGroup) {
      setExpandedGroup(activeGroup);
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, activeGroup);
      } catch {
        // Ignore storage errors
      }
    }
  }, [pathname]);

  const toggleGroup = (title: string) => {
    setExpandedGroup((prev) => {
      const next = prev === title ? null : title;
      try {
        if (next) {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next);
        } else {
          window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [loading, isAuthenticated, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const openSessionsModal = async () => {
    setSessionsOpen(true);
    setLoadingSessions(true);
    try {
      const res = await api.get<SessionRecord[]>('/auth/sessions');
      setSessions(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast.error('Failed to load sessions', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace('/login');
  };

  const handleSignOutAll = async () => {
    await logoutAll();
    toast.success('Signed out of all devices');
    router.replace('/login');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf7f0]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#d48a1f]/30 border-t-[#0a542d]" />
          <p className="text-xs font-medium uppercase tracking-widest text-[#56635a]">
            Loading NKST Admin Console
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  // Admin Shell Gate (01-auth-and-permissions-shell.md)
  if (!hasAdminAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf7f0] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#b83227]/30 bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#fdeceb] text-[#b83227]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#16241b]">No Administrative Access</h1>
          <p className="mt-2 text-sm text-[#56635a] leading-relaxed">
            Signed in as <span className="font-semibold text-[#16241b]">{member?.fullName}</span>.
            Your account does not hold any HQ admin role, branch admin role, or delegated position
            permissions.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="primary" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const visibleGroups = getVisibleNavGroups({ isHqAdmin, isChurchAdmin, isGroupAdmin, isCatechismLeader, can });

  const primaryBadge = isHqAdmin
    ? 'HQ ADMIN'
    : isChurchAdmin
      ? 'CHURCH ADMIN'
      : can('branch.super_admin')
        ? 'BRANCH SUPER ADMIN'
        : permissions.length > 0
          ? 'BRANCH LEADER'
          : 'GROUP ADMIN';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#063b20] text-[#faf7f0] border-r border-[#d48a1f]/30">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-2 ring-[#d48a1f]/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nkst-logo.png"
              alt="NKST Emblem"
              className="h-9 w-9 rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white">NKST Admin</p>
            <p className="text-[11px] text-[#f5c76b]">Mkar Digital Console</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-2.5" aria-label="Admin Navigation">
        {visibleGroups.map((group) => {
          const isCollapsible = Boolean(group.collapsible);
          const isExpanded = isCollapsible ? expandedGroup === group.title : true;
          return (
            <div key={group.title}>
              {isCollapsible ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={isExpanded}
                  className="mb-1 flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#f5c76b]/90 hover:bg-white/5 hover:text-[#f5c76b] cursor-pointer"
                >
                  <span className="font-mono text-[11px] font-bold text-[#f5c76b] shrink-0">
                    {isExpanded ? '[-]' : '[+]'}
                  </span>
                  <span className="truncate">{group.title}</span>
                </button>
              ) : (
                !group.hideHeading && (
                  <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f5c76b]/80">
                    {group.title}
                  </p>
                )
              )}

              {isExpanded && (
                <ul
                  className={
                    isCollapsible
                      ? 'ml-3.5 border-l border-white/20 pl-2.5 space-y-0.5'
                      : 'space-y-0.5'
                  }
                >
                  {group.items.map((item) => {
                    const active =
                      item.href === '/' || item.href === '/members'
                        ? pathname === item.href
                        : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    return (
                      <li key={item.href} className="relative">
                        {isCollapsible && (
                          <span
                            aria-hidden="true"
                            className="absolute -left-2.5 top-1/2 h-px w-2 bg-white/20"
                          />
                        )}
                        <Link
                          href={item.href}
                          className={`group flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                            active
                              ? 'bg-[#faf7f0] text-[#063b20] font-semibold shadow-xs border-l-2 border-[#d48a1f]'
                              : 'text-[#e3ece5] hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active ? 'text-[#0a542d]' : 'text-[#a8c9b5] group-hover:text-[#f5c76b]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {active && <ChevronRight className="h-3 w-3 text-[#d48a1f]" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {group.separatorAfter && (
                <div className="my-3 border-t border-white/15" role="separator" />
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#faf7f0] text-[#16241b]">
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#062414]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#e4dfd3] bg-white/95 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#dad3c4] p-2 text-[#16241b] hover:bg-[#f2ede2] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#56635a]">
              <span className="h-2 w-2 rounded-full bg-[#1e7e45]" />
              <span className="font-medium text-[#16241b]">NKST API Connected</span>
              <span className="text-[#d4ccb9]">·</span>
              <span className="text-[#b57012] font-semibold">Psalm 119:105</span>
              <span className="text-[#d4ccb9]">·</span>
              <span>{isHqAdmin ? 'HQ Global Console' : member?.church?.name || 'Branch Console'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {roles.map((role) => (
              <Badge key={role} tone="gold" className="hidden md:inline-flex">
                {role}
              </Badge>
            ))}
            {!isHqAdmin && permissions.includes('branch.super_admin') && !roles.includes('CHURCH_ADMIN') && (
              <Badge tone="gold" className="hidden md:inline-flex">
                branch.super_admin
              </Badge>
            )}

            {/* Top-Right User Account Dropdown Menu */}
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-label="User account menu"
                className="flex items-center gap-2.5 rounded-full border border-[#dad3c4] bg-[#faf7f0] py-1 pl-1.5 pr-3 text-left transition-colors hover:border-[#d48a1f] hover:bg-[#f4efe4] cursor-pointer"
              >
                {member?.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={member.photoUrl}
                    alt={member.fullName || 'User avatar'}
                    className="h-7 w-7 rounded-full object-cover ring-1 ring-[#d48a1f]/50"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0a542d] text-[11px] font-bold text-white ring-1 ring-[#d48a1f]/50">
                    {(member?.fullName || 'NA')
                      .split(' ')
                      .map((p) => p[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </span>
                )}
                <div className="hidden sm:block max-w-[140px]">
                  <p className="truncate text-xs font-semibold text-[#16241b] leading-tight">
                    {member?.fullName || 'Administrator'}
                  </p>
                  <p className="truncate text-[10px] font-medium text-[#9b5f0d] leading-tight">
                    {primaryBadge}
                  </p>
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#56635a] transition-transform ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 rounded-xl border border-[#e4dfd3] bg-white shadow-xl z-50 overflow-hidden"
                >
                  <div className="bg-[#063b20] px-4 py-3.5 text-white">
                    <div className="flex items-center gap-3">
                      {member?.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt={member.fullName || 'User avatar'}
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-[#d48a1f]"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0a542d] text-xs font-bold text-white ring-2 ring-[#d48a1f]">
                          {(member?.fullName || 'NA')
                            .split(' ')
                            .map((p) => p[0])
                            .filter(Boolean)
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">
                          {member?.fullName}
                        </p>
                        <p className="truncate text-[11px] text-[#f5c76b] font-semibold">
                          {primaryBadge}
                        </p>
                        <p className="truncate text-[11px] text-[#a8c9b5]">
                          {member?.church?.name || member?.email}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-2 space-y-1">
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#16241b] hover:bg-[#faf7f0] cursor-pointer"
                    >
                      <UserCog className="h-4 w-4 text-[#0a542d]" />
                      Profile Settings &amp; Skills
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        openSessionsModal();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#16241b] hover:bg-[#faf7f0] cursor-pointer"
                    >
                      <MonitorSmartphone className="h-4 w-4 text-[#0a542d]" />
                      Active Device Sessions
                    </button>

                    <div className="my-1 border-t border-[#e4dfd3]" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        handleSignOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#9c261d] hover:bg-[#fdeceb] cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {suspensionNotice?.suspended && (
          <div className="border-b border-[#b83227]/30 bg-[#fdeceb] px-4 py-2.5 lg:px-8">
            <div className="flex items-center gap-2.5 text-xs text-[#9c261d]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>Account Suspended (Read-Only):</strong> {suspensionNotice.reason}
              </span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      <Modal
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        title="Active Device Sessions"
        description="Manage your active admin sessions across devices."
      >
        <div className="space-y-4">
          {loadingSessions ? (
            <p className="text-xs text-[#56635a]">Loading active sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-[#56635a]">No active sessions returned.</p>
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-[#e4dfd3] bg-[#faf7f0] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#16241b]">
                      {s.deviceInfo || 'Admin Web Session'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#56635a]">
                      IP: {s.ipAddress || 'Unknown'} · Started {formatDateTime(s.createdAt)}
                    </p>
                  </div>
                  <Badge tone="emerald">Active</Badge>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#e4dfd3] pt-4">
            <Button variant="danger" size="sm" onClick={handleSignOutAll}>
              Sign Out All Devices
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSessionsOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
