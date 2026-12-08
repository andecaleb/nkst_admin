'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  FileCheck2,
  CheckCircle2,
  XCircle,
  MessageSquareWarning,
  History,
  RefreshCw,
  Paperclip,
  Eye,
  Trash2,
  Search,
  User,
  ChevronLeft,
  ChevronRight,
  Building2,
  EyeOff,
  Plus,
  Send,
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
  SortableDateHeader,
  Textarea,
  statusTone,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatDate, formatDateTime, formatEnumLabel, sortByDateField } from '@/lib/format';
import type {
  Audience,
  ChurchRecord,
  GroupRecord,
  MemberProfile,
  MemberRoleAssignment,
  ModerationActionEntry,
  PaginationMeta,
  PostCategory,
  PostRecord,
  PostStatus,
  PostType,
} from '@/types/api';

interface MemberDetailResponse {
  profile: MemberProfile;
  community?: {
    posts?: unknown[];
    groups?: Array<{ id: string; name: string }>;
    resources?: unknown[];
  };
}

const REVIEW_BADGE_LABEL: Record<PostStatus, string> = {
  pending_review: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_correction: 'Needs Correction',
  held_unverified: 'Held Unverified',
  draft: 'Draft',
  removed: 'Removed',
};

function needsModeration(status: PostStatus): boolean {
  return (
    status === 'pending_review' ||
    status === 'needs_correction' ||
    status === 'held_unverified'
  );
}

export default function AllPostsPage() {
  const { isHqAdmin, isChurchAdmin, administeredChurchIds, scopedChurchId } = useAuth();
  const toast = useToast();

  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [meta, setMeta] = useState<Partial<PaginationMeta>>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);

  // Top filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PostStatus | ''>('');
  const [category, setCategory] = useState<PostCategory | ''>('');
  const [type, setType] = useState<PostType | ''>('');
  const [audienceFilter, setAudienceFilter] = useState<Audience | ''>('');
  const [groupFilter, setGroupFilter] = useState('');
  const [churchFilter, setChurchFilter] = useState('');
  const [dateSortOrder, setDateSortOrder] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(true);

  // Create / Publish Post Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [publishMode, setPublishMode] = useState<'official' | 'member'>('official');
  const [newCategory, setNewCategory] = useState<PostCategory>('announcement');
  const [newTarget, setNewTarget] = useState<
    'church' | 'general' | 'pastors' | 'leaders' | 'members' | 'group'
  >('church');
  const [newGroupId, setNewGroupId] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newPinned, setNewPinned] = useState(false);
  const [newPinDays, setNewPinDays] = useState('7');
  const [creating, setCreating] = useState(false);

  // Modals
  const [previewPost, setPreviewPost] = useState<PostRecord | null>(null);
  const [previewHistory, setPreviewHistory] = useState<ModerationActionEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<PostRecord | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<PostRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Inline Author Profile Modal (stays on All Posts page)
  const [authorModalOpen, setAuthorModalOpen] = useState(false);
  const [loadingAuthor, setLoadingAuthor] = useState(false);
  const [authorDetail, setAuthorDetail] = useState<MemberDetailResponse | null>(null);
  const [authorRoles, setAuthorRoles] = useState<MemberRoleAssignment[]>([]);

  const loadChurches = useCallback(async () => {
    if (!isHqAdmin) return;
    try {
      const res = await api.get<ChurchRecord[]>('/churches', { page: 1, limit: 100 });
      setChurches(Array.isArray(res.data) ? res.data : []);
    } catch {
      // Non-blocking
    }
  }, [isHqAdmin]);

  const loadGroups = useCallback(async () => {
    try {
      const res = await api.get<GroupRecord[]>('/groups', {
        churchId: isHqAdmin ? churchFilter || undefined : scopedChurchId,
        page: 1,
        limit: 100,
      });
      setGroups(Array.isArray(res.data) ? res.data : []);
    } catch {
      // Non-blocking
    }
  }, [isHqAdmin, churchFilter, scopedChurchId]);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      try {
        const res = await api.get<PostRecord[]>('/posts/admin/all', {
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          category: category || undefined,
          type: type || undefined,
          audience: audienceFilter || undefined,
          groupId: groupFilter || undefined,
          churchId: isHqAdmin ? churchFilter || undefined : scopedChurchId,
          page,
          limit: 20,
        });
        const list = Array.isArray(res.data) ? res.data : [];
        setPosts(
          isHqAdmin || !isChurchAdmin
            ? list
            : list.filter((p) => administeredChurchIds.includes(p.churchId)),
        );
        setMeta(res.meta || { page: 1, limit: 20, total: list.length, totalPages: 1 });
      } catch (err) {
        // Fallback if backend hasn't restarted yet with /posts/admin/all
        if (err instanceof ApiError && err.status === 404) {
          const [queueRes, feedRes] = await Promise.all([
            api.get<PostRecord[]>('/posts/moderation/queue', {
              category: category || undefined,
              type: type || undefined,
              churchId: isHqAdmin ? churchFilter || undefined : scopedChurchId,
              page: 1,
              limit: 50,
            }),
            api.get<PostRecord[]>('/posts/feed', {
              category: category || undefined,
              type: type || undefined,
              churchId: isHqAdmin ? churchFilter || undefined : scopedChurchId,
              page: 1,
              limit: 50,
            }),
          ]);
          const merged = new Map<string, PostRecord>();
          [
            ...(Array.isArray(queueRes.data) ? queueRes.data : []),
            ...(Array.isArray(feedRes.data) ? feedRes.data : []),
          ].forEach((p) => merged.set(p.id, p));

          const filtered = Array.from(merged.values())
            .filter((p) => isHqAdmin || !isChurchAdmin || administeredChurchIds.includes(p.churchId))
            .filter((p) => (!statusFilter ? true : p.status === statusFilter))
            .filter((p) => {
              if (!search.trim()) return true;
              const q = search.trim().toLowerCase();
              return `${p.body || ''} ${p.author?.fullName || ''}`.toLowerCase().includes(q);
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

          setPosts(filtered);
          setMeta({ page: 1, limit: 20, total: filtered.length, totalPages: 1 });
        } else {
          throw err;
        }
      }
    } catch (err) {
      toast.error(
        'Failed to load posts',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    category,
    type,
    audienceFilter,
    groupFilter,
    churchFilter,
    page,
    isHqAdmin,
    isChurchAdmin,
    administeredChurchIds,
    scopedChurchId,
    toast,
  ]);

  useEffect(() => {
    loadChurches();
  }, [loadChurches]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBody.trim()) {
      toast.error('Post content is required');
      return;
    }
    if (newTarget === 'group' && !newGroupId) {
      toast.error('Please select a target group');
      return;
    }

    const audience: Audience =
      newTarget === 'group' ? 'group' : newTarget === 'general' ? 'general' : 'church';
    const targetChurchId = isHqAdmin
      ? churchFilter || scopedChurchId || administeredChurchIds[0]
      : scopedChurchId || administeredChurchIds[0];

    setCreating(true);
    try {
      if (publishMode === 'official') {
        const targetRole =
          newTarget === 'pastors' || newTarget === 'leaders' || newTarget === 'members'
            ? newTarget
            : 'all';
        await api.post('/communication/announcements', {
          type: 'text',
          category: newCategory,
          audience,
          audienceChurchId: audience === 'church' ? targetChurchId : undefined,
          audienceGroupId: audience === 'group' ? newGroupId : undefined,
          targetRole,
          body: newBody.trim(),
          isPinned: newPinned,
          pinDays: newPinned ? Number(newPinDays) || 7 : undefined,
        });
        toast.success('Official post published', 'Your post is now live for the selected audience.');
      } else {
        await api.post('/posts', {
          type: 'text',
          category: newCategory,
          audience,
          audienceGroupId: audience === 'group' ? newGroupId : undefined,
          body: newBody.trim(),
        });
        toast.success('Post submitted', 'Your member post has been submitted.');
      }

      setCreateOpen(false);
      setNewBody('');
      setNewPinned(false);
      await loadPosts();
    } catch (err) {
      toast.error(
        'Failed to publish post',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setCreating(false);
    }
  };

  const openAuthorModal = async (authorId: string) => {
    setAuthorModalOpen(true);
    setLoadingAuthor(true);
    setAuthorDetail(null);
    setAuthorRoles([]);
    try {
      const [profileRes, rolesRes] = await Promise.all([
        api.get<MemberDetailResponse>(`/members/${authorId}`),
        api
          .get<MemberRoleAssignment[]>(`/roles/member/${authorId}`)
          .catch(() => ({ data: [] as MemberRoleAssignment[] })),
      ]);
      setAuthorDetail(profileRes.data);
      setAuthorRoles(Array.isArray(rolesRes.data) ? rolesRes.data : []);
    } catch (err) {
      setAuthorModalOpen(false);
      toast.error(
        'Failed to load member details',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoadingAuthor(false);
    }
  };

  const openPreview = async (post: PostRecord) => {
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

  const handleApprove = async (post: PostRecord) => {
    try {
      await api.patch(`/posts/${post.id}/moderate`, { action: 'approve' });
      toast.success('Post approved', 'Now visible to its target audience.');
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, status: 'approved' } : p)),
      );
      setPreviewPost(null);
      loadPosts();
    } catch (err) {
      toast.error('Approval failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const handleReject = async (reason: string) => {
    if (!rejectTarget) return;
    const targetId = rejectTarget.id;
    try {
      await api.patch(`/posts/${targetId}/moderate`, {
        action: 'reject',
        reason,
      });
      toast.success(
        'Post rejected',
        'A rejection message with your reason has been delivered to the author’s inbox.',
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === targetId ? { ...p, status: 'rejected' } : p)),
      );
      setPreviewPost(null);
      loadPosts();
    } catch (err) {
      toast.error('Rejection failed', err instanceof ApiError ? err.message : undefined);
      throw err;
    }
  };

  const handleRequestCorrection = async (reason: string) => {
    if (!correctionTarget) return;
    try {
      await api.patch(`/posts/${correctionTarget.id}/moderate`, {
        action: 'request_correction',
        reason,
      });
      toast.success('Correction requested', 'Author can edit and resubmit the post.');
      setPreviewPost(null);
      loadPosts();
    } catch (err) {
      toast.error('Action failed', err instanceof ApiError ? err.message : undefined);
      throw err;
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/posts/${deleteTarget.id}`);
      toast.success('Post deleted');
      setDeleteTarget(null);
      setPreviewPost(null);
      loadPosts();
    } catch (err) {
      toast.error('Delete failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Posts"
        description={
          isHqAdmin
            ? 'Super Admin overview of all posts across every NKST congregation. Review pending posts, preview content, or delete posts.'
            : 'View and moderate all posts under your congregation. Approve or reject pending posts, preview full media, or remove posts.'
        }
        badge={<Badge tone="gold">{meta.total ?? posts.length} Posts</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadPosts} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add New
            </Button>
          </div>
        }
      />

      {/* Top Filters */}
      <Card className="p-4">
        <div className={`grid gap-3 sm:grid-cols-2 ${isHqAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6c7870]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search post or author..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by review status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as PostStatus | '');
              setPage(1);
            }}
          >
            <option value="">All Review Statuses</option>
            <option value="pending_review">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="needs_correction">Needs Correction</option>
            <option value="held_unverified">Held Unverified</option>
          </Select>

          <Select
            aria-label="Filter by post type"
            value={type}
            onChange={(e) => {
              setType(e.target.value as PostType | '');
              setPage(1);
            }}
          >
            <option value="">All Post Types</option>
            <option value="text">Text</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="document">Document</option>
          </Select>

          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as PostCategory | '');
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            <option value="general">General</option>
            <option value="news">News</option>
            <option value="notice">Notice</option>
            <option value="advert">Advert</option>
            <option value="important">Important Information</option>
            <option value="announcement">Announcement</option>
          </Select>

          <Select
            aria-label="Filter by audience"
            value={audienceFilter}
            onChange={(e) => {
              setAudienceFilter(e.target.value as Audience | '');
              setPage(1);
            }}
          >
            <option value="">All Audiences</option>
            <option value="church">Entire Church</option>
            <option value="general">All Churches (HQ)</option>
            <option value="group">Church Groups</option>
          </Select>

          <Select
            aria-label="Filter by group"
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>

          {isHqAdmin && (
            <Select
              aria-label="Filter by church"
              value={churchFilter}
              onChange={(e) => {
                setChurchFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Churches</option>
              {churches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Card>

      {/* All Posts DataTable */}
      {loading ? (
        <LoadingRows count={6} />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-6 w-6" />}
          title="No posts match your filters"
          description="Posts submitted by members in your scope will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                  <th className="px-4 py-3.5 w-14">S/No.</th>
                  <th className="px-4 py-3.5">Author</th>
                  {isHqAdmin && <th className="px-4 py-3.5">Church</th>}
                  <th className="px-4 py-3.5">Post Content</th>
                  <th className="px-4 py-3.5">Review</th>
                  <th className="px-4 py-3.5">
                    <SortableDateHeader
                      label="Created"
                      direction={dateSortOrder}
                      onToggle={() =>
                        setDateSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
                      }
                    />
                  </th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece7dc]">
                {sortByDateField(posts, (p) => p.createdAt, dateSortOrder).map((post, idx) => {
                  const serialNo = ((meta.page ?? page) - 1) * (meta.limit ?? 20) + idx + 1;
                  const authorName = post.author?.fullName || post.authorId.slice(0, 8);
                  const isModPending = needsModeration(post.status);

                  return (
                    <tr key={post.id} className="hover:bg-[#faf7f0] transition-colors">
                      <td className="px-4 py-3.5 font-mono text-[#56635a]">{serialNo}</td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAuthorModal(post.authorId)}
                          className="inline-flex items-center gap-1 font-semibold text-[#063b20] hover:text-[#0a542d] hover:underline cursor-pointer"
                          title="View author details"
                        >
                          <User className="h-3.5 w-3.5 text-[#d48a1f]" />
                          {authorName}
                        </button>
                      </td>

                      {isHqAdmin && (
                        <td className="px-4 py-3.5 text-[#3e4c42]">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-[#0a542d] shrink-0" />
                            {post.church?.name || post.author?.church?.name || post.churchId.slice(0, 8)}
                          </span>
                        </td>
                      )}

                      <td className="px-4 py-3.5 max-w-md space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone="gold">{formatEnumLabel(post.category)}</Badge>
                          <Badge tone="neutral">{formatEnumLabel(post.type)}</Badge>
                          <Badge tone="neutral">{formatEnumLabel(post.audience)}</Badge>
                          {post.media && post.media.length > 0 && (
                            <Badge tone="neutral">
                              <Paperclip className="h-3 w-3" />
                              {post.media.length}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[#16241b] line-clamp-2">
                          {post.body || <span className="italic text-[#869189]">(Media post)</span>}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge tone={statusTone(post.status)}>
                          {REVIEW_BADGE_LABEL[post.status] || formatEnumLabel(post.status)}
                        </Badge>
                      </td>

                      <td className="px-4 py-3.5 text-[#56635a] whitespace-nowrap">
                        {formatDateTime(post.createdAt)}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openPreview(post)}
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0a542d]" />
                            Preview
                          </Button>

                          {isModPending && (
                            <>
                              <Button
                                variant="emerald"
                                size="sm"
                                onClick={() => handleApprove(post)}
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
                            aria-label={`Delete post ${serialNo}`}
                            onClick={() => setDeleteTarget(post)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(meta.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-between border-t border-[#e4dfd3] bg-[#faf7f0] px-4 py-3 text-xs text-[#56635a]">
              <span>
                Page <strong className="text-[#16241b]">{meta.page ?? page}</strong> of{' '}
                <strong className="text-[#16241b]">{meta.totalPages ?? 1}</strong> ·{' '}
                {meta.total ?? posts.length} total posts
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!meta.hasPreviousPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!meta.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Post Preview & Actions Modal */}
      <Modal
        open={Boolean(previewPost)}
        onClose={() => setPreviewPost(null)}
        title="Post Preview & Moderation"
        description={
          previewPost
            ? `Submitted ${formatDateTime(previewPost.createdAt)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {previewPost && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4dfd3] pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => openAuthorModal(previewPost.authorId)}
                  className="inline-flex items-center gap-1 font-bold text-[#063b20] hover:underline cursor-pointer"
                >
                  <User className="h-3.5 w-3.5 text-[#d48a1f]" />
                  {previewPost.author?.fullName || previewPost.authorId}
                </button>
                {(previewPost.church?.name || previewPost.author?.church?.name) && (
                  <Badge tone="neutral">
                    {previewPost.church?.name || previewPost.author?.church?.name}
                  </Badge>
                )}
              </div>
              <Badge tone={statusTone(previewPost.status)}>
                {REVIEW_BADGE_LABEL[previewPost.status] || formatEnumLabel(previewPost.status)}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Badge tone="gold">{formatEnumLabel(previewPost.category)}</Badge>
              <Badge tone="neutral">{formatEnumLabel(previewPost.type)}</Badge>
              <Badge tone="neutral">Audience: {formatEnumLabel(previewPost.audience)}</Badge>
            </div>

            {previewPost.body && (
              <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 text-sm text-[#16241b] whitespace-pre-wrap leading-relaxed">
                {previewPost.body}
              </div>
            )}

            {previewPost.media && previewPost.media.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#56635a]">
                  Attachments ({previewPost.media.length})
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {previewPost.media.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-2.5 space-y-2"
                    >
                      {m.kind === 'image' && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.fileUrl}
                          alt={m.fileName}
                          className="h-40 w-full rounded-lg object-cover"
                        />
                      )}
                      <a
                        href={m.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0a542d] hover:underline"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {m.fileName} ({m.kind})
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Moderation History inside Preview */}
            <div className="space-y-2 border-t border-[#e4dfd3] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#56635a] flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Moderation History
              </p>
              {loadingHistory ? (
                <p className="text-xs text-[#56635a]">Loading history...</p>
              ) : previewHistory.length === 0 ? (
                <p className="text-xs text-[#869189]">No moderation actions recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {previewHistory.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-2.5 text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone={statusTone(h.action)}>{formatEnumLabel(h.action)}</Badge>
                        <span className="text-[#56635a]">{formatDateTime(h.createdAt)}</span>
                      </div>
                      {h.reason && <p className="text-[#3e4c42]">Note: {h.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4dfd3] pt-4">
              <Button
                variant="danger"
                size="sm"
                onClick={() => setDeleteTarget(previewPost)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Post
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                {needsModeration(previewPost.status) && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setCorrectionTarget(previewPost)}
                    >
                      <MessageSquareWarning className="h-3.5 w-3.5 text-[#a96910]" />
                      Request Correction
                    </Button>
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
                      onClick={() => handleApprove(previewPost)}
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

      {/* Reject Post Modal (sends message to user's inbox) */}
      <ReasonModal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Post"
        description="Provide a reason why this post is rejected. This message will be sent directly to the author's inbox."
        confirmLabel="Reject & Send to Inbox"
        confirmVariant="danger"
        reasonLabel="Rejection Message"
        reasonPlaceholder="Explain why this post was rejected (delivered to the user's inbox)..."
        onConfirm={handleReject}
      />

      {/* Request Correction Modal */}
      <ReasonModal
        open={Boolean(correctionTarget)}
        onClose={() => setCorrectionTarget(null)}
        title="Request Corrections"
        description="Tell the author what needs to be updated before this post can be approved."
        confirmLabel="Send Correction Request"
        confirmVariant="primary"
        reasonLabel="Correction Note"
        reasonPlaceholder="e.g. Please remove personal phone numbers or clarify event date."
        onConfirm={handleRequestCorrection}
      />

      {/* Delete Post Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Post"
        description="This will remove the post from public feeds and admin lists."
      >
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDelete}>
            Delete Post
          </Button>
        </div>
      </Modal>

      {/* Inline Author Profile Modal (stays on All Posts page) */}
      <Modal
        open={authorModalOpen}
        onClose={() => setAuthorModalOpen(false)}
        title={authorDetail?.profile.fullName || 'Member Information'}
        description="Author profile details loaded without leaving All Posts."
        maxWidth="max-w-xl"
      >
        {loadingAuthor || !authorDetail ? (
          <LoadingRows count={3} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-[#e4dfd3] pb-3">
              <Badge tone={statusTone(authorDetail.profile.verificationState)}>
                {formatEnumLabel(authorDetail.profile.verificationState)}
              </Badge>
              <Badge
                tone={authorDetail.profile.profileVisibility === 'private' ? 'amber' : 'neutral'}
              >
                {authorDetail.profile.profileVisibility === 'private' ? (
                  <EyeOff className="h-3 w-3" />
                ) : (
                  <Eye className="h-3 w-3" />
                )}
                {formatEnumLabel(authorDetail.profile.profileVisibility)} Profile
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <p className="text-[#56635a]">Congregation</p>
                <p className="mt-0.5 font-semibold text-[#16241b]">
                  {authorDetail.profile.church?.name || authorDetail.profile.churchId}
                </p>
              </div>
              <div>
                <p className="text-[#56635a]">Email</p>
                <p className="mt-0.5 font-medium text-[#16241b]">
                  {authorDetail.profile.email || 'Masked (Private)'}
                </p>
              </div>
              <div>
                <p className="text-[#56635a]">Phone</p>
                <p className="mt-0.5 font-medium text-[#16241b]">
                  {authorDetail.profile.phone || 'Masked (Private)'}
                </p>
              </div>
              <div>
                <p className="text-[#56635a]">Gender &amp; Date of Birth</p>
                <p className="mt-0.5 font-medium text-[#16241b]">
                  {formatEnumLabel(authorDetail.profile.gender)} ·{' '}
                  {authorDetail.profile.dateOfBirth
                    ? formatDate(authorDetail.profile.dateOfBirth)
                    : 'Masked'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[#56635a]">Location</p>
                <p className="mt-0.5 font-medium text-[#16241b]">
                  {[
                    authorDetail.profile.residentialLocation,
                    authorDetail.profile.lga,
                    authorDetail.profile.state,
                  ]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </p>
              </div>
            </div>

            {authorRoles.length > 0 && (
              <div className="border-t border-[#e4dfd3] pt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#56635a]">
                  Role Assignments
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {authorRoles.map((r) => (
                    <Badge key={r.id} tone="gold">
                      {r.role?.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end border-t border-[#e4dfd3] pt-3">
              <Button variant="secondary" size="sm" onClick={() => setAuthorModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Publish Post Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Add New Post"
        description="Publish an official church notice, advert, or news update, or submit a regular member post."
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <div>
            <FieldLabel>Post As</FieldLabel>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPublishMode('official')}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  publishMode === 'official'
                    ? 'border-[#0a542d] bg-[#0a542d]/10 text-[#0a542d]'
                    : 'border-[#e4dfd3] bg-white text-[#56635a] hover:border-[#0a542d]/40'
                }`}
              >
                Admin (Publish Immediately)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublishMode('member');
                  if (
                    newTarget === 'pastors' ||
                    newTarget === 'leaders' ||
                    newTarget === 'members'
                  ) {
                    setNewTarget('church');
                  }
                }}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  publishMode === 'member'
                    ? 'border-[#0a542d] bg-[#0a542d]/10 text-[#0a542d]'
                    : 'border-[#e4dfd3] bg-white text-[#56635a] hover:border-[#0a542d]/40'
                }`}
              >
                Regular Member Post
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>Category</FieldLabel>
              <Select
                id="new-post-category"
                aria-label="Category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as PostCategory)}
              >
                <option value="announcement">Announcement</option>
                <option value="news">News Update</option>
                <option value="advert">Advert</option>
                <option value="important">Important Information</option>
                <option value="notice">Notice</option>
                <option value="general">General</option>
              </Select>
            </div>

            <div>
              <FieldLabel>Target Audience</FieldLabel>
              <Select
                id="new-post-target"
                aria-label="Target Audience"
                value={newTarget}
                onChange={(e) =>
                  setNewTarget(
                    e.target.value as
                      | 'church'
                      | 'general'
                      | 'pastors'
                      | 'leaders'
                      | 'members'
                      | 'group',
                  )
                }
              >
                <option value="church">Entire Church</option>
                {publishMode === 'official' && (
                  <>
                    <option value="pastors">Pastors Only</option>
                    <option value="leaders">Church Leaders Only</option>
                    <option value="members">Members Only</option>
                  </>
                )}
                <option value="group">Specific Group</option>
                {isHqAdmin && <option value="general">All Churches (HQ)</option>}
              </Select>
            </div>
          </div>

          {newTarget === 'group' && (
            <div>
              <FieldLabel>Select Church Group</FieldLabel>
              <Select
                id="new-post-group"
                aria-label="Select Church Group"
                value={newGroupId}
                onChange={(e) => setNewGroupId(e.target.value)}
              >
                <option value="">Choose a group...</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <FieldLabel>Message / Content</FieldLabel>
            <Textarea
              id="new-post-body"
              aria-label="Message / Content"
              rows={5}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Write your announcement, advert, news update, or church message..."
            />
          </div>

          {publishMode === 'official' && (
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3">
              <label className="flex items-center gap-2 text-xs font-medium text-[#16241b]">
                <input
                  type="checkbox"
                  checked={newPinned}
                  onChange={(e) => setNewPinned(e.target.checked)}
                  className="h-4 w-4 rounded border-[#d6cfc0] text-[#0a542d] focus:ring-[#0a542d]"
                />
                Pin to top of feed
              </label>
              {newPinned && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#56635a]">Duration (days):</span>
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={newPinDays}
                    onChange={(e) => setNewPinDays(e.target.value)}
                    className="w-20"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={creating}>
              <Send className="h-3.5 w-3.5" />
              {publishMode === 'official' ? 'Publish Post' : 'Submit Post'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
