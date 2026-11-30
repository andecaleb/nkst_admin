'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  Crown,
  MapPin,
  Phone,
  Mail,
  Users,
  UsersRound,
  BookOpen,
  Store,
  Images,
  FileText,
  Pencil,
  UserCog,
  PowerOff,
  FileSpreadsheet,
  RefreshCw,
  Award,
  BarChart3,
  Eye,
  Flag,
  CheckCircle2,
  XCircle,
  Trash2,
  History,
  Paperclip,
  ChevronDown,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  ReasonModal,
  Select,
  StatCard,
  Textarea,
  statusTone,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import {
  formatDate,
  formatDateTime,
  formatEnumLabel,
  formatNgn,
  isValidUuid,
} from '@/lib/format';
import { formatBranchCapacityLabel, getHolderFullName } from '@/lib/positions-utils';
import { RESOURCE_CATEGORY_LABELS } from '@/types/api';
import type {
  AlbumRecord,
  BranchPositionRecord,
  ChurchDetailRecord,
  GroupRecord,
  MemberProfile,
  ModerationActionEntry,
  NigerianLocation,
  PostRecord,
  PostStatus,
  ReportReason,
} from '@/types/api';

function needsPostModeration(status: PostStatus): boolean {
  return (
    status === 'pending_review' ||
    status === 'needs_correction' ||
    status === 'held_unverified'
  );
}

const POST_STATUS_LABEL: Record<PostStatus, string> = {
  pending_review: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_correction: 'Needs Correction',
  held_unverified: 'Held Unverified',
  draft: 'Draft',
  removed: 'Removed',
};

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;

function paginateList<T>(items: T[], page: number, pageSize: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    total,
  };
}

function TabToolbar({
  tabLabel,
  sortValue,
  sortOptions,
  onSortChange,
  pageSize,
  onPageSizeChange,
  total,
}: {
  tabLabel: string;
  sortValue: string;
  sortOptions: ReadonlyArray<{ value: string; label: string }>;
  onSortChange: (val: string) => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  total: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4dfd3] bg-white px-4 py-2.5">
      <span className="text-xs font-medium text-[#56635a]">
        Showing <strong className="text-[#16241b]">{total}</strong> {tabLabel}
      </span>
      <div className="flex items-center gap-2 shrink-0">
        <div className="w-48 shrink-0">
          <Select
            aria-label={`Sort ${tabLabel}`}
            value={sortValue}
            onChange={(e) => onSortChange(e.target.value)}
            className="w-full py-1.5 text-xs"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-28 shrink-0">
          <Select
            aria-label={`${tabLabel} per page`}
            value={String(pageSize)}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="w-full py-1.5 text-xs"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
}

function TabPaginationFooter({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e4dfd3] bg-[#faf7f0] px-4 py-2.5 text-xs">
      <span className="text-[#56635a]">
        Page <strong className="text-[#16241b]">{page}</strong> of{' '}
        <strong className="text-[#16241b]">{totalPages}</strong> ({total} total)
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

type DetailTab = 'leadership' | 'demographics' | 'posts' | 'gallery' | 'resources' | 'groups';

function computeAge(dob?: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

export function ChurchOverviewView({
  churchId,
  isMyChurchLanding = false,
}: {
  churchId: string;
  isMyChurchLanding?: boolean;
}) {
  const { isHqAdmin, isPlatformAdmin, isChurchAdmin, can, administeredChurchIds } = useAuth();
  const toast = useToast();

  const [church, setChurch] = useState<ChurchDetailRecord | null>(null);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [positions, setPositions] = useState<BranchPositionRecord[]>([]);
  const [churchPosts, setChurchPosts] = useState<PostRecord[]>([]);
  const [locations, setLocations] = useState<NigerianLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DetailTab>('leadership');

  // Per-tab pagination (10, 20, 30, 50) and sorting
  const [tabPage, setTabPage] = useState<Record<DetailTab, number>>({
    leadership: 1,
    demographics: 1,
    posts: 1,
    gallery: 1,
    resources: 1,
    groups: 1,
  });
  const [tabPageSize, setTabPageSize] = useState<Record<DetailTab, number>>({
    leadership: 10,
    demographics: 10,
    posts: 10,
    gallery: 10,
    resources: 10,
    groups: 10,
  });
  const [tabSort, setTabSort] = useState<Record<DetailTab, string>>({
    leadership: 'title_asc',
    demographics: 'name_asc',
    posts: 'date_desc',
    gallery: 'date_desc',
    resources: 'title_asc',
    groups: 'name_asc',
  });

  const setCurrentTabPage = (tab: DetailTab, next: number) =>
    setTabPage((prev) => ({ ...prev, [tab]: next }));
  const setCurrentTabPageSize = (tab: DetailTab, size: number) => {
    setTabPageSize((prev) => ({ ...prev, [tab]: size }));
    setTabPage((prev) => ({ ...prev, [tab]: 1 }));
  };
  const setCurrentTabSort = (tab: DetailTab, sort: string) => {
    setTabSort((prev) => ({ ...prev, [tab]: sort }));
    setTabPage((prev) => ({ ...prev, [tab]: 1 }));
  };

  // Post preview, flag, moderate & delete modals
  const [previewPost, setPreviewPost] = useState<PostRecord | null>(null);
  const [previewHistory, setPreviewHistory] = useState<ModerationActionEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<PostRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostRecord | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [flagTarget, setFlagTarget] = useState<PostRecord | null>(null);
  const [flagReason, setFlagReason] = useState<ReportReason>('inappropriate');
  const [flagDetail, setFlagDetail] = useState('');
  const [flagging, setFlagging] = useState(false);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formState, setFormState] = useState('');
  const [formLga, setFormLga] = useState('');
  const [formTown, setFormTown] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [formPhones, setFormPhones] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Assign Admin & Deactivate modals (HQ only)
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminMemberId, setAdminMemberId] = useState('');
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const [adminSearch, setAdminSearch] = useState('');
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const canReadMembers = isHqAdmin || isChurchAdmin || can('members.view');
  const canReadPositions =
    isHqAdmin || isChurchAdmin || can('positions.assign') || can('branch.super_admin');
  const canModeratePosts = isHqAdmin || isChurchAdmin || can('branch.super_admin');

  const loadDetail = useCallback(async () => {
    if (!churchId) return;
    setLoading(true);
    try {
      const [detailRes, groupsRes, albumsRes, locRes, membersRes, positionsRes, postsRes] =
        await Promise.all([
          api.get<ChurchDetailRecord>(`/churches/${churchId}`),
          api
            .get<GroupRecord[]>('/groups', { churchId })
            .catch(() => ({ data: [] as GroupRecord[] })),
          api
            .get<AlbumRecord[]>(`/gallery/churches/${churchId}/albums`)
            .catch(() => ({ data: [] as AlbumRecord[] })),
          api
            .get<NigerianLocation[] | Record<string, string[]>>('/churches/locations', undefined, true)
            .catch(() => ({ data: [] as NigerianLocation[] })),
          canReadMembers
            ? api
                .get<MemberProfile[]>('/members', {
                  churchId: isHqAdmin ? churchId : undefined,
                  page: 1,
                  limit: 100,
                })
                .catch(() => ({ data: [] as MemberProfile[] }))
            : Promise.resolve({ data: [] as MemberProfile[] }),
          canReadPositions
            ? api
                .get<BranchPositionRecord[]>(
                  isHqAdmin ? `/branches/${churchId}/positions` : '/branch/positions',
                )
                .catch(() => ({ data: [] as BranchPositionRecord[] }))
            : Promise.resolve({ data: [] as BranchPositionRecord[] }),
          canModeratePosts
            ? api
                .get<PostRecord[]>('/posts/admin/all', { churchId, page: 1, limit: 50 })
                .catch(() => ({ data: [] as PostRecord[] }))
            : Promise.resolve({ data: [] as PostRecord[] }),
        ]);

      setChurch(detailRes.data);
      const adminPosts = Array.isArray(postsRes.data) ? postsRes.data : [];
      setChurchPosts(
        adminPosts.length > 0 ? adminPosts : detailRes.data?.recentPosts || [],
      );
      setGroups(Array.isArray(groupsRes.data) ? groupsRes.data : []);
      setAlbums(Array.isArray(albumsRes.data) ? albumsRes.data : []);
      setMembers(
        (Array.isArray(membersRes.data) ? membersRes.data : []).filter(
          (m) => m.churchId === churchId,
        ),
      );
      setPositions(Array.isArray(positionsRes.data) ? positionsRes.data : []);

      if (Array.isArray(locRes.data)) {
        setLocations(locRes.data);
      } else if (locRes.data && typeof locRes.data === 'object') {
        setLocations(
          Object.entries(locRes.data).map(([state, lgas]) => ({
            state,
            lgas: Array.isArray(lgas) ? lgas : [],
          })),
        );
      }
    } catch (err) {
      toast.error(
        'Failed to load church details',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [churchId, canReadMembers, canReadPositions, canModeratePosts, isHqAdmin, toast]);

  const openPostPreview = async (post: PostRecord) => {
    setPreviewPost(post);
    setLoadingHistory(true);
    try {
      const res = await api.get<ModerationActionEntry[]>(
        `/posts/${post.id}/moderation-history`,
      );
      setPreviewHistory(Array.isArray(res.data) ? res.data : []);
    } catch {
      setPreviewHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleApprovePost = async (post: PostRecord) => {
    try {
      await api.patch(`/posts/${post.id}/moderate`, { action: 'approve' });
      toast.success('Post approved');
      setChurchPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, status: 'approved' } : p)),
      );
      setPreviewPost(null);
      loadDetail();
    } catch (err) {
      toast.error('Approval failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const handleRejectPost = async (reason: string) => {
    if (!rejectTarget) return;
    const targetId = rejectTarget.id;
    try {
      await api.patch(`/posts/${targetId}/moderate`, {
        action: 'reject',
        reason,
      });
      toast.success(
        'Post rejected',
        'A rejection message with your reason has been sent to the author’s inbox.',
      );
      setChurchPosts((prev) =>
        prev.map((p) => (p.id === targetId ? { ...p, status: 'rejected' } : p)),
      );
      setPreviewPost(null);
      loadDetail();
    } catch (err) {
      toast.error('Rejection failed', err instanceof ApiError ? err.message : undefined);
      throw err;
    }
  };

  const handleDeletePost = async () => {
    if (!deleteTarget) return;
    setDeletingPost(true);
    try {
      await api.delete(`/posts/${deleteTarget.id}`);
      toast.success('Post deleted');
      setChurchPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      setPreviewPost(null);
    } catch (err) {
      toast.error('Delete failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setDeletingPost(false);
    }
  };

  const handleFlagPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagTarget) return;
    setFlagging(true);
    try {
      await api.post('/posts/reports', {
        subjectType: 'post',
        subjectId: flagTarget.id,
        reason: flagReason,
        detail: flagDetail.trim() || undefined,
      });
      toast.success('Post flagged', 'A content report has been filed for review.');
      setFlagTarget(null);
      setFlagDetail('');
    } catch (err) {
      toast.error('Failed to flag post', err instanceof ApiError ? err.message : undefined);
    } finally {
      setFlagging(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const formLgas = useMemo(() => {
    const found = locations.find((l) => l.state === formState);
    return found?.lgas ?? [];
  }, [locations, formState]);

  const demographics = useMemo(() => {
    const total = members.length;
    let male = 0;
    let female = 0;
    let verified = 0;
    let pending = 0;
    let registered = 0;
    let suspended = 0;
    let youthUnder18 = 0;
    let youngAdults = 0; // 18-35
    let adults = 0; // 36-59
    let seniors = 0; // 60+
    let unknownAge = 0;

    for (const m of members) {
      if (m.gender === 'male') male++;
      else if (m.gender === 'female') female++;

      if (m.verificationState === 'verified') verified++;
      else if (m.verificationState === 'pending_verification') pending++;
      else if (m.verificationState === 'suspended') suspended++;
      else registered++;

      const age = computeAge(m.dateOfBirth);
      if (age === null) unknownAge++;
      else if (age < 18) youthUnder18++;
      else if (age <= 35) youngAdults++;
      else if (age <= 59) adults++;
      else seniors++;
    }

    return {
      total,
      male,
      female,
      verified,
      pending,
      registered,
      suspended,
      youthUnder18,
      youngAdults,
      adults,
      seniors,
      unknownAge,
    };
  }, [members]);

  const canEdit = Boolean(
    church && (isPlatformAdmin || administeredChurchIds.includes(church.id)),
  );

  const selectedAdminMember = useMemo(
    () => members.find((m) => m.id === adminMemberId) || null,
    [members, adminMemberId],
  );

  const filteredAdminCandidates = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    const sorted = [...members].sort((a, b) => {
      if (a.verificationState === 'verified' && b.verificationState !== 'verified') return -1;
      if (a.verificationState !== 'verified' && b.verificationState === 'verified') return 1;
      return (a.fullName || '').localeCompare(b.fullName || '');
    });
    if (!q) return sorted;
    return sorted.filter((m) =>
      `${m.fullName || ''} ${m.phone || ''} ${m.churchPosition || ''} ${m.gender || ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [members, adminSearch]);

  const pagedPositions = useMemo(() => {
    const sorted = [...positions].sort((a, b) => {
      switch (tabSort.leadership) {
        case 'title_desc':
          return b.title.localeCompare(a.title);
        case 'filled_desc':
          return b.filled - a.filled;
        case 'filled_asc':
          return a.filled - b.filled;
        default:
          return a.title.localeCompare(b.title);
      }
    });
    return paginateList(sorted, tabPage.leadership, tabPageSize.leadership);
  }, [positions, tabSort.leadership, tabPage.leadership, tabPageSize.leadership]);

  const pagedMembers = useMemo(() => {
    const sorted = [...members].sort((a, b) => {
      switch (tabSort.demographics) {
        case 'name_desc':
          return (b.fullName || '').localeCompare(a.fullName || '');
        case 'status_asc':
          return (a.verificationState || '').localeCompare(b.verificationState || '');
        case 'gender_asc':
          return (a.gender || '').localeCompare(b.gender || '');
        default:
          return (a.fullName || '').localeCompare(b.fullName || '');
      }
    });
    return paginateList(sorted, tabPage.demographics, tabPageSize.demographics);
  }, [members, tabSort.demographics, tabPage.demographics, tabPageSize.demographics]);

  const pagedPosts = useMemo(() => {
    const sorted = [...churchPosts].sort((a, b) => {
      switch (tabSort.posts) {
        case 'date_asc':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'status_asc':
          return a.status.localeCompare(b.status);
        case 'author_asc':
          return (a.author?.fullName || '').localeCompare(b.author?.fullName || '');
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return paginateList(sorted, tabPage.posts, tabPageSize.posts);
  }, [churchPosts, tabSort.posts, tabPage.posts, tabPageSize.posts]);

  const pagedGallery = useMemo(() => {
    const list = church?.galleryPreview ?? [];
    const sorted = [...list].sort((a, b) => {
      switch (tabSort.gallery) {
        case 'date_asc':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'caption_asc':
          return (a.caption || '').localeCompare(b.caption || '');
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return paginateList(sorted, tabPage.gallery, tabPageSize.gallery);
  }, [church?.galleryPreview, tabSort.gallery, tabPage.gallery, tabPageSize.gallery]);

  const pagedResources = useMemo(() => {
    const list = church?.recentResources ?? [];
    const sorted = [...list].sort((a, b) => {
      switch (tabSort.resources) {
        case 'title_desc':
          return b.title.localeCompare(a.title);
        case 'category_asc':
          return a.category.localeCompare(b.category);
        case 'price_desc':
          return Number(b.price ?? 0) - Number(a.price ?? 0);
        default:
          return a.title.localeCompare(b.title);
      }
    });
    return paginateList(sorted, tabPage.resources, tabPageSize.resources);
  }, [church?.recentResources, tabSort.resources, tabPage.resources, tabPageSize.resources]);

  const pagedGroups = useMemo(() => {
    const sorted = [...groups].sort((a, b) => {
      switch (tabSort.groups) {
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'visibility_asc':
          return a.visibility.localeCompare(b.visibility);
        case 'join_asc':
          return a.joinMode.localeCompare(b.joinMode);
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return paginateList(sorted, tabPage.groups, tabPageSize.groups);
  }, [groups, tabSort.groups, tabPage.groups, tabPageSize.groups]);

  const openEditModal = () => {
    if (!church) return;
    setFormName(church.name);
    setFormState(church.state);
    setFormLga(church.lga);
    setFormTown(church.town);
    setFormAddress(church.address);
    setFormLandmark(church.landmark || '');
    setFormPhones((church.phones || []).join(', '));
    setFormEmail(church.email || '');
    setFormLat(
      church.latitude !== null && church.latitude !== undefined ? String(church.latitude) : '',
    );
    setFormLng(
      church.longitude !== null && church.longitude !== undefined ? String(church.longitude) : '',
    );
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!church) return;
    setSubmitting(true);
    const phones = formPhones
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const latNum = formLat.trim() ? Number(formLat) : undefined;
    const lngNum = formLng.trim() ? Number(formLng) : undefined;

    try {
      const payload: Record<string, unknown> = {
        town: formTown.trim(),
        address: formAddress.trim(),
        landmark: formLandmark.trim() || undefined,
        phones: phones.length > 0 ? phones : undefined,
        email: formEmail.trim() || undefined,
        latitude: latNum,
        longitude: lngNum,
      };
      if (isPlatformAdmin) {
        payload.name = formName.trim();
        payload.state = formState;
        payload.lga = formLga;
      }
      await api.patch(`/churches/${church.id}`, payload);
      toast.success('Church record updated');
      setEditOpen(false);
      loadDetail();
    } catch (err) {
      toast.error('Update failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!church || !isValidUuid(adminMemberId)) {
      toast.warning('Enter a valid Member UUID');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`/churches/${church.id}/admin`, {
        memberId: adminMemberId.trim(),
      });
      toast.success('Sole Church Admin updated');
      setAdminOpen(false);
      loadDetail();
    } catch (err) {
      toast.error('Assignment failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    if (!church) return;
    setSubmitting(true);
    try {
      await api.patch(`/churches/${church.id}/deactivate`);
      toast.success('Church deactivated', 'New member registrations are now blocked.');
      setDeactivateOpen(false);
      loadDetail();
    } catch (err) {
      toast.error('Deactivation failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        {!isMyChurchLanding && (
          <Link
            href="/churches"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#56635a] hover:text-[#063b20]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Churches Directory
          </Link>
        )}
        <LoadingRows count={5} />
      </div>
    );
  }

  if (!church) {
    return (
      <EmptyState
        icon={<Building2 className="h-6 w-6" />}
        title="Church record not found"
        description="The requested congregation could not be loaded."
        action={
          !isMyChurchLanding ? (
            <Link href="/churches">
              <Button variant="primary" size="sm">
                Back to Churches
              </Button>
            </Link>
          ) : undefined
        }
      />
    );
  }

  if (!isPlatformAdmin && !administeredChurchIds.includes(church.id)) {
    return (
      <EmptyState
        icon={<Building2 className="h-6 w-6" />}
        title="Access Restricted to Your Congregation"
        description="Church Admins can only view and manage their own assigned NKST congregation. Only the Platform Admin at HQ can view all churches."
        action={
          <Link href="/churches">
            <Button variant="primary" size="sm">
              Return to My Congregation
            </Button>
          </Link>
        }
      />
    );
  }

  const adminDisplay =
    church.adminMember && 'fullName' in church.adminMember
      ? church.adminMember.fullName
      : church.adminMember && 'firstName' in church.adminMember
        ? `${church.adminMember.firstName} ${church.adminMember.surname}`
        : null;

  const totalLeadershipHolders = positions.reduce((sum, p) => sum + p.holders.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        {!isMyChurchLanding ? (
          <Link
            href="/churches"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#56635a] hover:text-[#063b20]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Churches Directory
          </Link>
        ) : (
          <span className="text-xs font-semibold uppercase tracking-wider text-[#56635a]">
            My Congregation Overview
          </span>
        )}
        <Button variant="ghost" size="sm" onClick={loadDetail}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <PageHeader
        title={church.name}
        description={`${church.town} · ${church.lga} LGA, ${church.state} State`}
        badge={
          <div className="flex items-center gap-1.5">
            {church.isHeadquarters && (
              <Badge tone="gold">
                <Crown className="h-3 w-3" />
                National HQ
              </Badge>
            )}
            <Badge tone={statusTone(church.status)}>{formatEnumLabel(church.status)}</Badge>
          </div>
        }
        actions={
          <>
            <Link href={`/members/import?churchId=${church.id}`}>
              <Button variant="secondary" size="sm">
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#0a542d]" />
                Import Members
              </Button>
            </Link>
            {canEdit && (
              <Button variant="secondary" size="sm" onClick={openEditModal}>
                <Pencil className="h-3.5 w-3.5" />
                Edit Details
              </Button>
            )}
            {isPlatformAdmin && (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setAdminMemberId(church.adminMemberId || '');
                    setAdminOpen(true);
                  }}
                >
                  <UserCog className="h-3.5 w-3.5" />
                  Assign Admin
                </Button>
                {church.status === 'active' && !church.isHeadquarters && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeactivateOpen(true)}
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                    Deactivate
                  </Button>
                )}
              </>
            )}
          </>
        }
      />

      {/* Congregation KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Members"
          value={demographics.total > 0 ? demographics.total : church.verifiedMemberCount ?? 0}
          sublabel={`${church.verifiedMemberCount ?? demographics.verified} verified · ${demographics.pending} pending`}
          icon={<Users className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Pastors & Leaders"
          value={totalLeadershipHolders}
          sublabel={`${positions.length} active church positions`}
          icon={<Award className="h-5 w-5" />}
          accent="gold"
        />
        <StatCard
          label="Church Groups"
          value={groups.length}
          sublabel="Fellowships & ministry groups"
          icon={<UsersRound className="h-5 w-5" />}
          accent="gold"
        />
        <StatCard
          label="Marketplace & Resources"
          value={church.recentResources?.length ?? 0}
          sublabel={`${church.marketplaceCount ?? 0} active listings`}
          icon={<Store className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Congregation Record & Sole Admin */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-bold text-[#063b20]">Congregation Information</h2>
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <div>
              <p className="text-[#56635a]">Street Address</p>
              <p className="mt-0.5 font-medium text-[#16241b]">{church.address}</p>
            </div>
            <div>
              <p className="text-[#56635a]">Landmark</p>
              <p className="mt-0.5 font-medium text-[#16241b]">{church.landmark || '—'}</p>
            </div>
            <div>
              <p className="text-[#56635a]">Contact Phone(s)</p>
              <p className="mt-0.5 font-medium text-[#16241b] flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#0a542d]" />
                {church.phones?.length ? church.phones.join(', ') : '—'}
              </p>
            </div>
            <div>
              <p className="text-[#56635a]">Email</p>
              <p className="mt-0.5 font-medium text-[#16241b] flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#0a542d]" />
                {church.email || '—'}
              </p>
            </div>
            <div>
              <p className="text-[#56635a]">Geo-Location</p>
              {church.latitude != null && church.longitude != null ? (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${church.latitude}&mlon=${church.longitude}#map=14/${church.latitude}/${church.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-[#0a542d] hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#d48a1f]" />
                  {church.latitude.toFixed(5)}, {church.longitude.toFixed(5)}
                </a>
              ) : (
                <p className="mt-0.5 text-[#869189]">Coordinates not set</p>
              )}
            </div>
            <div>
              <p className="text-[#56635a]">Record Updated</p>
              <p className="mt-0.5 font-medium text-[#16241b]">
                {formatDateTime(church.updatedAt)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#063b20]">Sole Church Admin</h2>
            <Badge tone="gold">CHR-04</Badge>
          </div>

          {adminDisplay ? (
            <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 space-y-1.5">
              <p className="text-sm font-semibold text-[#16241b]">{adminDisplay}</p>
              <p className="font-mono text-[11px] text-[#56635a]">
                ID: {church.adminMemberId}
              </p>
              <p className="text-xs text-[#56635a]">
                Manages member verification, post/photo/resource moderation, church groups, and
                marketplace governance.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#d4ccb9] bg-[#faf7f0] p-4 text-xs text-[#56635a]">
              No Church Admin is currently assigned to this congregation.
            </div>
          )}

          <p className="font-mono text-[10px] text-[#6c7870] break-all">
            Church UUID: {church.id}
          </p>
        </Card>
      </div>

      {/* Tabbed Sections: Pastors & Leadership, Demographics, Posts, Gallery, Resources, Groups */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1 rounded-lg border border-[#e4dfd3] bg-white p-1 w-fit">
          {(
            [
              ['leadership', `Pastors & Leaders (${totalLeadershipHolders})`],
              ['demographics', `Demographics (${demographics.total})`],
              ['posts', `Recent Posts (${churchPosts.length})`],
              ['gallery', `Gallery (${church.galleryPreview?.length ?? 0} · ${albums.length} albums)`],
              ['resources', `Resources (${church.recentResources?.length ?? 0})`],
              ['groups', `Groups (${groups.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                activeTab === key
                  ? 'bg-[#0a542d] text-white'
                  : 'text-[#56635a] hover:text-[#16241b]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Pastors & Church Leadership Tab */}
        {activeTab === 'leadership' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#56635a]">
                Active pastors, elders, women&apos;s leaders, catechism leaders, and other assigned
                officers in {church.name}.
              </p>
              {can('positions.assign') && (
                <Link href="/branch/positions">
                  <Button variant="primary" size="sm">
                    <Award className="h-3.5 w-3.5" />
                    Manage Positions &amp; Pastors
                  </Button>
                </Link>
              )}
            </div>

            {positions.length === 0 ? (
              <EmptyState
                icon={<Award className="h-6 w-6" />}
                title="No leadership position details loaded"
                description={
                  isHqAdmin
                    ? 'Branch position assignments are managed locally by each congregation.'
                    : 'Assign pastors, elders, and ministry leaders under Branch Positions.'
                }
              />
            ) : (
              <div className="space-y-4">
                <TabToolbar
                  tabLabel="positions"
                  sortValue={tabSort.leadership}
                  sortOptions={[
                    { value: 'title_asc', label: 'Sort: Title (A–Z)' },
                    { value: 'title_desc', label: 'Sort: Title (Z–A)' },
                    { value: 'filled_desc', label: 'Sort: Most Assigned' },
                    { value: 'filled_asc', label: 'Sort: Least Assigned' },
                  ]}
                  onSortChange={(val) => setCurrentTabSort('leadership', val)}
                  pageSize={tabPageSize.leadership}
                  onPageSizeChange={(sz) => setCurrentTabPageSize('leadership', sz)}
                  total={pagedPositions.total}
                />
                <div className="grid gap-4 md:grid-cols-2">
                  {pagedPositions.items.map((pos) => (
                    <Card key={pos.id} className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#063b20]">{pos.title}</h3>
                          <p className="text-xs text-[#56635a]">{pos.description}</p>
                        </div>
                        <Badge tone={pos.isFull ? 'amber' : 'emerald'}>
                          {formatBranchCapacityLabel(pos.filled, pos.maxSeats)}
                        </Badge>
                      </div>

                      {pos.holders.length === 0 ? (
                        <p className="text-xs italic text-[#869189] border-t border-[#ece7dc] pt-2.5">
                          Vacant — no member currently assigned.
                        </p>
                      ) : (
                        <ul className="space-y-2 border-t border-[#ece7dc] pt-2.5">
                          {pos.holders.map((holder) => (
                            <li
                              key={holder.assignmentId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#e4dfd3] bg-[#faf7f0] px-3 py-2 text-xs"
                            >
                              <span className="font-semibold text-[#16241b]">
                                {getHolderFullName(holder)}
                              </span>
                              <span className="text-[11px] text-[#56635a]">
                                Since {formatDate(holder.startedAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Card>
                  ))}
                </div>
                <TabPaginationFooter
                  page={pagedPositions.page}
                  totalPages={pagedPositions.totalPages}
                  total={pagedPositions.total}
                  onPageChange={(p) => setCurrentTabPage('leadership', p)}
                />
              </div>
            )}
          </div>
        )}

        {/* Member Demographics Tab */}
        {activeTab === 'demographics' && (
          demographics.total === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-6 w-6" />}
              title="No member demographic data available"
              description="Members affiliated with this congregation will populate gender, verification, and age group breakdowns."
            />
          ) : (
            <div className="space-y-5">
              <div className="grid gap-5 md:grid-cols-3">
                {/* Gender Distribution */}
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#063b20]">Gender Distribution</h3>
                  {(
                    [
                      ['Male', demographics.male, 'bg-[#0a542d]'],
                      ['Female', demographics.female, 'bg-[#d48a1f]'],
                    ] as const
                  ).map(([label, count, barClass]) => {
                    const pct =
                      demographics.total > 0 ? Math.round((count / demographics.total) * 100) : 0;
                    return (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#16241b]">{label}</span>
                          <span className="font-mono text-[#56635a]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#e8e2d5] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barClass}`}
                            style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </Card>

                {/* Verification Status Breakdown */}
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#063b20]">Verification Status</h3>
                  {(
                    [
                      ['Verified', demographics.verified, 'emerald'],
                      ['Pending Verification', demographics.pending, 'amber'],
                      ['Registered / Unverified', demographics.registered, 'neutral'],
                      ['Suspended', demographics.suspended, 'danger'],
                    ] as const
                  ).map(([label, count, tone]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-lg border border-[#e4dfd3] bg-[#faf7f0] px-3 py-2 text-xs"
                    >
                      <Badge tone={tone}>{label}</Badge>
                      <span className="font-mono font-semibold text-[#16241b]">{count}</span>
                    </div>
                  ))}
                </Card>

                {/* Age Groups */}
                <Card className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#063b20]">Age Groups</h3>
                  {(
                    [
                      ['Youth (Under 18)', demographics.youthUnder18],
                      ['Young Adults (18–35)', demographics.youngAdults],
                      ['Adults (36–59)', demographics.adults],
                      ['Seniors (60+)', demographics.seniors],
                      ...(demographics.unknownAge > 0
                        ? ([['Date of Birth Unspecified', demographics.unknownAge]] as const)
                        : []),
                    ] as ReadonlyArray<readonly [string, number]>
                  ).map(([label, count]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-lg border border-[#e4dfd3] bg-[#faf7f0] px-3 py-2 text-xs"
                    >
                      <span className="text-[#16241b]">{label}</span>
                      <span className="font-mono font-semibold text-[#0a542d]">{count}</span>
                    </div>
                  ))}
                </Card>
              </div>

              <TabToolbar
                tabLabel="members"
                sortValue={tabSort.demographics}
                sortOptions={[
                  { value: 'name_asc', label: 'Sort: Name (A–Z)' },
                  { value: 'name_desc', label: 'Sort: Name (Z–A)' },
                  { value: 'status_asc', label: 'Sort: Verification Status' },
                  { value: 'gender_asc', label: 'Sort: Gender' },
                ]}
                onSortChange={(val) => setCurrentTabSort('demographics', val)}
                pageSize={tabPageSize.demographics}
                onPageSizeChange={(sz) => setCurrentTabPageSize('demographics', sz)}
                total={pagedMembers.total}
              />

              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                        <th className="px-4 py-3">Member</th>
                        <th className="px-4 py-3">Gender</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ece7dc]">
                      {pagedMembers.items.map((m) => (
                        <tr key={m.id} className="hover:bg-[#faf7f0]">
                          <td className="px-4 py-2.5 font-semibold text-[#16241b]">
                            {m.fullName}
                          </td>
                          <td className="px-4 py-2.5 text-[#56635a]">
                            {m.gender ? formatEnumLabel(m.gender) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-[#56635a]">{m.phone || '—'}</td>
                          <td className="px-4 py-2.5">
                            <Badge tone={statusTone(m.verificationState)}>
                              {formatEnumLabel(m.verificationState)}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <TabPaginationFooter
                page={pagedMembers.page}
                totalPages={pagedMembers.totalPages}
                total={pagedMembers.total}
                onPageChange={(p) => setCurrentTabPage('demographics', p)}
              />
            </div>
          )
        )}

        {activeTab === 'posts' && (
          churchPosts.length ? (
            <div className="space-y-4">
              <TabToolbar
                tabLabel="posts"
                sortValue={tabSort.posts}
                sortOptions={[
                  { value: 'date_desc', label: 'Sort: Newest First' },
                  { value: 'date_asc', label: 'Sort: Oldest First' },
                  { value: 'status_asc', label: 'Sort: Review Status' },
                  { value: 'author_asc', label: 'Sort: Author (A–Z)' },
                ]}
                onSortChange={(val) => setCurrentTabSort('posts', val)}
                pageSize={tabPageSize.posts}
                onPageSizeChange={(sz) => setCurrentTabPageSize('posts', sz)}
                total={pagedPosts.total}
              />
              <div className="space-y-3">
                {pagedPosts.items.map((post) => {
                  const pendingMod = needsPostModeration(post.status);
                  return (
                    <Card key={post.id} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#16241b]">
                          {post.author?.fullName || 'Member'}
                        </span>
                        <Badge tone="gold">{formatEnumLabel(post.category)}</Badge>
                        <Badge tone="neutral">{formatEnumLabel(post.type)}</Badge>
                        <Badge tone={statusTone(post.status)}>
                          {POST_STATUS_LABEL[post.status] || formatEnumLabel(post.status)}
                        </Badge>
                        <span className="ml-auto text-[11px] text-[#56635a]">
                          {formatDateTime(post.createdAt)}
                        </span>
                      </div>

                      <p className="text-sm text-[#16241b] whitespace-pre-wrap">
                        {post.body || '(Media post)'}
                      </p>

                      {canModeratePosts && (
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#ece7dc] pt-2.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openPostPreview(post)}
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0a542d]" />
                            View
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setFlagTarget(post);
                              setFlagReason('inappropriate');
                              setFlagDetail('');
                            }}
                          >
                            <Flag className="h-3.5 w-3.5 text-[#a96910]" />
                            Flag
                          </Button>
                          {pendingMod && (
                            <>
                              <Button
                                variant="emerald"
                                size="sm"
                                onClick={() => handleApprovePost(post)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setRejectTarget(post)}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => setDeleteTarget(post)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
              <TabPaginationFooter
                page={pagedPosts.page}
                totalPages={pagedPosts.totalPages}
                total={pagedPosts.total}
                onPageChange={(p) => setCurrentTabPage('posts', p)}
              />
            </div>
          ) : (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No church posts yet"
              description="Posts and official announcements for this congregation will appear here."
            />
          )
        )}

        {activeTab === 'gallery' && (
          church.galleryPreview?.length ? (
            <div className="space-y-4">
              <TabToolbar
                tabLabel="photos"
                sortValue={tabSort.gallery}
                sortOptions={[
                  { value: 'date_desc', label: 'Sort: Newest First' },
                  { value: 'date_asc', label: 'Sort: Oldest First' },
                  { value: 'caption_asc', label: 'Sort: Caption (A–Z)' },
                ]}
                onSortChange={(val) => setCurrentTabSort('gallery', val)}
                pageSize={tabPageSize.gallery}
                onPageSizeChange={(sz) => setCurrentTabPageSize('gallery', sz)}
                total={pagedGallery.total}
              />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {pagedGallery.items.map((photo) => (
                  <Card key={photo.id} className="overflow-hidden">
                    <div className="aspect-video bg-[#faf7f0]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.fileUrl}
                        alt={photo.caption || 'Church gallery photo'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-medium text-[#16241b] line-clamp-1">
                        {photo.caption || 'Untitled photo'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#56635a]">
                        {formatDate(photo.createdAt)}
                      </p>
                    </div>
                  </Card>
                ))}
              </div>
              <TabPaginationFooter
                page={pagedGallery.page}
                totalPages={pagedGallery.totalPages}
                total={pagedGallery.total}
                onPageChange={(p) => setCurrentTabPage('gallery', p)}
              />
            </div>
          ) : (
            <EmptyState
              icon={<Images className="h-5 w-5" />}
              title="No approved gallery photos yet"
              description="Approved photos from this congregation's gallery will preview here."
            />
          )
        )}

        {activeTab === 'resources' && (
          church.recentResources?.length ? (
            <div className="space-y-4">
              <TabToolbar
                tabLabel="resources"
                sortValue={tabSort.resources}
                sortOptions={[
                  { value: 'title_asc', label: 'Sort: Title (A–Z)' },
                  { value: 'title_desc', label: 'Sort: Title (Z–A)' },
                  { value: 'category_asc', label: 'Sort: Category' },
                  { value: 'price_desc', label: 'Sort: Price (High–Low)' },
                ]}
                onSortChange={(val) => setCurrentTabSort('resources', val)}
                pageSize={tabPageSize.resources}
                onPageSizeChange={(sz) => setCurrentTabPageSize('resources', sz)}
                total={pagedResources.total}
              />
              <div className="grid gap-4 md:grid-cols-2">
                {pagedResources.items.map((res) => (
                  <Card key={res.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#16241b]">{res.title}</h3>
                      <Badge tone="gold">
                        {RESOURCE_CATEGORY_LABELS[res.category] || res.category}
                      </Badge>
                      <Badge tone={res.access === 'paid' ? 'amber' : 'emerald'}>
                        {res.access === 'paid' ? formatNgn(res.price) : 'Free'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#56635a] line-clamp-2">{res.description}</p>
                  </Card>
                ))}
              </div>
              <TabPaginationFooter
                page={pagedResources.page}
                totalPages={pagedResources.totalPages}
                total={pagedResources.total}
                onPageChange={(p) => setCurrentTabPage('resources', p)}
              />
            </div>
          ) : (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="No approved church resources yet"
              description="Resources approved for this congregation's collection will appear here."
            />
          )
        )}

        {activeTab === 'groups' && (
          groups.length ? (
            <div className="space-y-4">
              <TabToolbar
                tabLabel="groups"
                sortValue={tabSort.groups}
                sortOptions={[
                  { value: 'name_asc', label: 'Sort: Name (A–Z)' },
                  { value: 'name_desc', label: 'Sort: Name (Z–A)' },
                  { value: 'visibility_asc', label: 'Sort: Visibility' },
                  { value: 'join_asc', label: 'Sort: Join Mode' },
                ]}
                onSortChange={(val) => setCurrentTabSort('groups', val)}
                pageSize={tabPageSize.groups}
                onPageSizeChange={(sz) => setCurrentTabPageSize('groups', sz)}
                total={pagedGroups.total}
              />
              <div className="grid gap-4 md:grid-cols-2">
                {pagedGroups.items.map((g) => (
                  <Card key={g.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#16241b]">{g.name}</h3>
                      <Badge tone={g.visibility === 'private' ? 'amber' : 'emerald'}>
                        {formatEnumLabel(g.visibility)}
                      </Badge>
                      <Badge tone="neutral">{formatEnumLabel(g.joinMode)}</Badge>
                    </div>
                    <p className="text-xs text-[#56635a] line-clamp-2">{g.description}</p>
                  </Card>
                ))}
              </div>
              <TabPaginationFooter
                page={pagedGroups.page}
                totalPages={pagedGroups.totalPages}
                total={pagedGroups.total}
                onPageChange={(p) => setCurrentTabPage('groups', p)}
              />
            </div>
          ) : (
            <EmptyState
              icon={<UsersRound className="h-5 w-5" />}
              title="No church-scoped groups yet"
              description="Create fellowship groups for this congregation from the Groups section."
            />
          )
        )}
      </div>

      {/* Edit Church Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${church.name}`}
        description={
          !isPlatformAdmin
            ? 'Church Admins can update address, contacts, and coordinates. Name, State, and LGA are Platform Admin only (CHR-09).'
            : 'Update congregation directory metadata.'
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <FieldLabel required>Church Name</FieldLabel>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              disabled={!isPlatformAdmin}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required>State</FieldLabel>
              <Select
                value={formState}
                onChange={(e) => {
                  setFormState(e.target.value);
                  setFormLga('');
                }}
                disabled={!isPlatformAdmin}
              >
                {locations.length > 0 ? (
                  locations.map((loc) => (
                    <option key={loc.state} value={loc.state}>
                      {loc.state}
                    </option>
                  ))
                ) : (
                  <option value={formState}>{formState}</option>
                )}
              </Select>
            </div>
            <div>
              <FieldLabel required>LGA</FieldLabel>
              {formLgas.length > 0 ? (
                <Select
                  value={formLga}
                  onChange={(e) => setFormLga(e.target.value)}
                  disabled={!isPlatformAdmin}
                  required
                >
                  <option value="">Select LGA</option>
                  {formLgas.map((lga) => (
                    <option key={lga} value={lga}>
                      {lga}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={formLga}
                  onChange={(e) => setFormLga(e.target.value)}
                  disabled={!isPlatformAdmin}
                  required
                />
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required>Town / Community</FieldLabel>
              <Input
                value={formTown}
                onChange={(e) => setFormTown(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Landmark</FieldLabel>
              <Input
                value={formLandmark}
                onChange={(e) => setFormLandmark(e.target.value)}
              />
            </div>
          </div>
          <div>
            <FieldLabel required>Street Address</FieldLabel>
            <Input
              value={formAddress}
              onChange={(e) => setFormAddress(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required hint="Comma-separated">
                Contact Phone(s)
              </FieldLabel>
              <Input
                value={formPhones}
                onChange={(e) => setFormPhones(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Email</FieldLabel>
              <Input
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>Latitude</FieldLabel>
              <Input
                type="number"
                step="any"
                value={formLat}
                onChange={(e) => setFormLat(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>Longitude</FieldLabel>
              <Input
                type="number"
                step="any"
                value={formLng}
                onChange={(e) => setFormLng(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Sole Admin Modal */}
      <Modal
        open={adminOpen}
        onClose={() => {
          setAdminOpen(false);
          setAdminDropdownOpen(false);
        }}
        title="Assign Sole Church Admin"
        description={`Select a verified member as the sole Church Admin for ${church.name}. Reassigning replaces the previous admin (CHR-04).`}
      >
        <form onSubmit={handleAssignAdmin} className="space-y-4">
          <div className="relative">
            <FieldLabel required>Select Church Member</FieldLabel>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={adminDropdownOpen}
              aria-label="Select Church Member"
              onClick={() => setAdminDropdownOpen((o) => !o)}
              className="mt-1 flex w-full items-center justify-between gap-3 rounded-lg border border-[#dad3c4] bg-white px-3 py-2 text-left text-xs hover:border-[#d48a1f] focus:border-[#d48a1f] focus:outline-none cursor-pointer"
            >
              {selectedAdminMember ? (
                <div className="flex min-w-0 items-center gap-2.5">
                  {selectedAdminMember.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedAdminMember.photoUrl}
                      alt={selectedAdminMember.fullName}
                      className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#d48a1f]/40"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0a542d] text-[11px] font-bold text-white">
                      {(selectedAdminMember.fullName || 'M')
                        .split(' ')
                        .map((p) => p[0])
                        .filter(Boolean)
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#16241b]">
                      {selectedAdminMember.fullName}
                      {selectedAdminMember.churchPosition
                        ? ` · ${selectedAdminMember.churchPosition}`
                        : ''}
                    </p>
                    <p className="truncate text-[11px] text-[#56635a]">
                      {selectedAdminMember.phone || 'No phone'} ·{' '}
                      {selectedAdminMember.gender
                        ? formatEnumLabel(selectedAdminMember.gender)
                        : '—'}
                    </p>
                  </div>
                </div>
              ) : (
                <span className="text-[#869189]">Choose a member by name, phone, or title...</span>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#56635a] transition-transform ${
                  adminDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {adminDropdownOpen && (
              <div className="mt-1.5 rounded-xl border border-[#dad3c4] bg-white shadow-lg overflow-hidden">
                <div className="border-b border-[#ece7dc] p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6c7870]" />
                    <Input
                      value={adminSearch}
                      onChange={(e) => setAdminSearch(e.target.value)}
                      placeholder="Search by name, phone, or title..."
                      className="pl-8 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div
                  role="listbox"
                  aria-label="Church members list"
                  className="max-h-60 overflow-y-auto divide-y divide-[#f2ede2]"
                >
                  {filteredAdminCandidates.length === 0 ? (
                    <p className="p-3 text-center text-xs text-[#869189]">
                      No matching members found in this congregation.
                    </p>
                  ) : (
                    filteredAdminCandidates.map((m) => {
                      const isSelected = m.id === adminMemberId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setAdminMemberId(m.id);
                            setAdminDropdownOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#fef6e6]' : 'hover:bg-[#faf7f0]'
                          }`}
                        >
                          {m.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={m.photoUrl}
                              alt={m.fullName}
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#d48a1f]/40"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0a542d] text-xs font-bold text-white">
                              {(m.fullName || 'M')
                                .split(' ')
                                .map((p) => p[0])
                                .filter(Boolean)
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[#16241b]">
                                {m.fullName}
                              </span>
                              {m.churchPosition && (
                                <Badge tone="gold">{m.churchPosition}</Badge>
                              )}
                              {m.verificationState === 'verified' && (
                                <Badge tone="emerald">Verified</Badge>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[#56635a]">
                              {m.phone || 'No phone'} ·{' '}
                              {m.gender ? formatEnumLabel(m.gender) : '—'}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAdminOpen(false);
                setAdminDropdownOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting} disabled={!adminMemberId}>
              Assign Church Admin
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deactivate Confirmation */}
      <Modal
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        title="Deactivate Church Record"
        description={`Marking ${church.name} as inactive blocks new member registrations while keeping existing content viewable (CHR-07).`}
      >
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={() => setDeactivateOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={submitting} onClick={handleDeactivate}>
            Deactivate Church
          </Button>
        </div>
      </Modal>

      {/* Post Preview & Moderation Modal */}
      <Modal
        open={Boolean(previewPost)}
        onClose={() => setPreviewPost(null)}
        title="Post Preview & Moderation"
        description={
          previewPost ? `Submitted ${formatDateTime(previewPost.createdAt)}` : undefined
        }
        maxWidth="max-w-2xl"
      >
        {previewPost && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4dfd3] pb-3">
              <span className="text-xs font-bold text-[#063b20]">
                {previewPost.author?.fullName || previewPost.authorId}
              </span>
              <Badge tone={statusTone(previewPost.status)}>
                {POST_STATUS_LABEL[previewPost.status] || formatEnumLabel(previewPost.status)}
              </Badge>
            </div>

            {previewPost.body && (
              <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 text-sm text-[#16241b] whitespace-pre-wrap">
                {previewPost.body}
              </div>
            )}

            {previewPost.media && previewPost.media.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#56635a] inline-flex items-center gap-1">
                  <Paperclip className="h-3.5 w-3.5" />
                  Attachments ({previewPost.media.length})
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {previewPost.media.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-2"
                    >
                      {m.kind === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.fileUrl}
                          alt="Post attachment"
                          className="h-36 w-full rounded-lg object-cover"
                        />
                      ) : (
                        <a
                          href={m.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#0a542d] underline"
                        >
                          Open {m.kind} attachment
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-[#e4dfd3] pt-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#56635a] inline-flex items-center gap-1">
                <History className="h-3.5 w-3.5" />
                Moderation History
              </p>
              {loadingHistory ? (
                <p className="text-xs text-[#56635a]">Loading history...</p>
              ) : previewHistory.length === 0 ? (
                <p className="text-xs text-[#869189]">No moderation actions recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {previewHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded-lg bg-[#faf7f0] px-3 py-1.5 text-xs"
                    >
                      <span>
                        <strong>{formatEnumLabel(h.action)}</strong>
                        {h.reason ? ` — ${h.reason}` : ''}
                      </span>
                      <span className="text-[#56635a]">{formatDateTime(h.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4dfd3] pt-3">
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(previewPost)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Post
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFlagTarget(previewPost);
                    setFlagReason('inappropriate');
                    setFlagDetail('');
                  }}
                >
                  <Flag className="h-3.5 w-3.5 text-[#a96910]" />
                  Flag Post
                </Button>
              </div>
              <div className="flex gap-2">
                {needsPostModeration(previewPost.status) && (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setRejectTarget(previewPost)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                    <Button
                      variant="emerald"
                      size="sm"
                      onClick={() => handleApprovePost(previewPost)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Flag Post Modal */}
      <Modal
        open={Boolean(flagTarget)}
        onClose={() => !flagging && setFlagTarget(null)}
        title="Flag Post"
        description="Submit a content report for this church post."
      >
        <form onSubmit={handleFlagPost} className="space-y-4">
          <div>
            <FieldLabel required>Report Reason</FieldLabel>
            <Select
              aria-label="Flag Reason"
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value as ReportReason)}
            >
              <option value="inappropriate">Inappropriate Content</option>
              <option value="spam">Spam</option>
              <option value="misinformation">Misinformation</option>
              <option value="minor_removal_request">Minor Removal Request</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Details (Optional)</FieldLabel>
            <Textarea
              aria-label="Flag Details"
              rows={3}
              value={flagDetail}
              onChange={(e) => setFlagDetail(e.target.value)}
              placeholder="Explain why this post is being flagged..."
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFlagTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={flagging}>
              <Flag className="h-3.5 w-3.5" />
              Submit Flag
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reject Post Modal */}
      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Post"
        description="Provide a reason why this post is rejected. This message will be sent to the author's inbox."
        confirmLabel="Reject & Send to Inbox"
        confirmVariant="danger"
        reasonLabel="Rejection Message"
        reasonPlaceholder="Explain why this post was rejected..."
        onConfirm={handleRejectPost}
      />

      {/* Delete Post Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deletingPost && setDeleteTarget(null)}
        title="Delete Post"
        description="Permanently remove this post from the church feed and records?"
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={deletingPost}
            onClick={handleDeletePost}
          >
            Confirm Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
