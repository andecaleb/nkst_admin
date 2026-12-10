'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Film,
  Flag,
  FolderPlus,
  ImagePlus,
  Images,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { AuthorizedMediaImage } from '@/components/gallery/AuthorizedMediaImage';
import { MediaGalleryLightbox } from '@/components/gallery/MediaGalleryLightbox';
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
import { api, ApiError, tokenStorage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { formatDate } from '@/lib/format';
import {
  PHOTO_CATEGORY_LABELS,
  type AlbumStatus,
  type ChurchSummary,
  type MediaAlbumSummary,
  type MediaModerationLogRecord,
  type MediaReportCategory,
  type MediaReportRecord,
  type MediaReportStatus,
  type PaginationMeta,
  type PhotoCategory,
  type PhotoRecord,
} from '@/types/api';

type GalleryTab =
  | 'all'
  | 'pending_review'
  | 'reviewed'
  | 'blocked'
  | 'reported'
  | 'queue'
  | 'member_photos'
  | 'superadmin_reports';

interface AdminMemberPhotoRecord extends PhotoRecord {
  album?: { id: string; title: string; albumType?: string; status?: string } | null;
  uploaderProfile?: {
    id: string;
    fullName: string;
    photoUrl?: string | null;
    verificationState: string;
    isBlocked: boolean;
    isSuspended: boolean;
  } | null;
  isFlagged?: boolean;
  openReportsCount?: number;
  reports?: Array<{
    id: string;
    reason: string;
    detail?: string | null;
    status: string;
    createdAt: string;
    reporterName: string;
  }>;
}

interface AlbumDetailResponse extends MediaAlbumSummary {
  photos: PhotoRecord[];
  reports?: MediaReportRecord[];
  moderationLogs?: MediaModerationLogRecord[];
}

function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const baseOrigin = api.baseUrl.replace(/\/api\/v1\/?$/, '');
  return `${baseOrigin}${url.startsWith('/') ? url : `/${url}`}`;
}

const REPORT_CATEGORY_LABELS: Record<MediaReportCategory, string> = {
  INAPPROPRIATE_CONTENT: 'Inappropriate Content',
  COPYRIGHT: 'Copyright Issue',
  PRIVACY_CONCERN: 'Privacy / Safeguarding Concern',
  SPAM: 'Spam / Off-topic',
  OTHER: 'Other',
};

export default function MediaGalleryPage() {
  const { member, isHqAdmin } = useAuth();
  const activeChurchId = member?.churchId || '';
  const { toast } = useToast();

  // Active tab & filters
  const [activeTab, setActiveTab] = useState<GalleryTab>('all');
  const [selectedChurchId, setSelectedChurchId] = useState<string>('');
  const [churchOptions, setChurchOptions] = useState<
    Array<ChurchSummary & { isHeadquarters?: boolean }>
  >([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [creatorFilter, setCreatorFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'title' | 'mediaCount' | 'status'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Albums list state
  const [albums, setAlbums] = useState<MediaAlbumSummary[]>([]);
  const [albumsMeta, setAlbumsMeta] = useState<Partial<PaginationMeta> | null>(null);
  const [loadingAlbums, setLoadingAlbums] = useState(true);

  // Review queue state
  const [queuePhotos, setQueuePhotos] = useState<PhotoRecord[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);

  // Member Photos oversight state (Church Admin & Superadmin)
  const [memberPhotos, setMemberPhotos] = useState<AdminMemberPhotoRecord[]>([]);
  const [memberPhotoView, setMemberPhotoView] = useState<'all' | 'reported' | 'flagged'>('all');
  const [loadingMemberPhotos, setLoadingMemberPhotos] = useState(false);

  // Superadmin reports state
  const [reports, setReports] = useState<MediaReportRecord[]>([]);
  const [reportsMeta, setReportsMeta] = useState<Partial<PaginationMeta> | null>(null);
  const [reportStatusFilter, setReportStatusFilter] = useState<MediaReportStatus | ''>('OPEN');
  const [reportPage, setReportPage] = useState(1);
  const [loadingReports, setLoadingReports] = useState(false);

  // Selected album detail & bulk selection
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);

  // Slideshow Lightbox
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxItems, setLightboxItems] = useState<PhotoRecord[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Modals
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<MediaAlbumSummary | null>(null);
  const [albumForm, setAlbumForm] = useState({
    title: '',
    description: '',
    eventDate: '',
    churchId: '',
  });
  const [savingAlbum, setSavingAlbum] = useState(false);

  // Add Photos modal
  const [uploadModalAlbumId, setUploadModalAlbumId] = useState<string | null>(null);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadMeta, setUploadMeta] = useState<{
    hasMinors: boolean;
    consentConfirmed: boolean;
  }>({
    hasMinors: false,
    consentConfirmed: true,
  });
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    percent: number;
  } | null>(null);

  // Add Video Link modal
  const [videoModalAlbumId, setVideoModalAlbumId] = useState<string | null>(null);
  const [videoForm, setVideoForm] = useState<{
    externalUrl: string;
  }>({
    externalUrl: '',
  });
  const [savingVideo, setSavingVideo] = useState(false);

  // Report Album to Superadmin modal
  const [reportAlbumTarget, setReportAlbumTarget] = useState<MediaAlbumSummary | null>(null);
  const [reportForm, setReportForm] = useState<{
    category: MediaReportCategory;
    description: string;
    details: string;
  }>({
    category: 'INAPPROPRIATE_CONTENT',
    description: '',
    details: '',
  });
  const [submittingReport, setSubmittingReport] = useState(false);

  // Reject / Status / Flag / Block reason modal
  const [rejectTarget, setRejectTarget] = useState<
    | { mode: 'single'; photoId: string }
    | { mode: 'bulk'; photoIds: string[] }
    | { mode: 'album_status'; albumId: string; status: AlbumStatus }
    | { mode: 'flag_photo'; photoId: string }
    | { mode: 'block_user'; memberId: string; fullName: string }
    | null
  >(null);

  // Resolve report modal
  const [resolveTarget, setResolveTarget] = useState<{
    report: MediaReportRecord;
    decision: 'resolve' | 'dismiss';
  } | null>(null);
  const [resolveResolution, setResolveResolution] = useState('');
  const [resolveAlbumStatus, setResolveAlbumStatus] = useState<AlbumStatus | ''>('');
  const [resolvingReport, setResolvingReport] = useState(false);

  const effectiveChurchId = useMemo(
    () => (isHqAdmin ? selectedChurchId : activeChurchId || selectedChurchId),
    [isHqAdmin, selectedChurchId, activeChurchId],
  );

  // Load church options for HQ Superadmin selector
  useEffect(() => {
    if (!isHqAdmin) {
      setChurchOptions(member?.church ? [member.church] : []);
      return;
    }
    let cancelled = false;
    api
      .get<Array<ChurchSummary & { isHeadquarters?: boolean }>>('/churches', { limit: 100 })
      .then((res) => {
        if (!cancelled) setChurchOptions(res.data || []);
      })
      .catch(() => {
        if (!cancelled) setChurchOptions(member?.church ? [member.church] : []);
      });
    return () => {
      cancelled = true;
    };
  }, [isHqAdmin, member?.church]);

  const loadAlbums = useCallback(async () => {
    setLoadingAlbums(true);
    try {
      const res = await api.get<MediaAlbumSummary[]>('/gallery/admin/albums', {
        view:
          activeTab === 'queue' ||
          activeTab === 'superadmin_reports' ||
          activeTab === 'member_photos'
            ? 'all'
            : activeTab,
        churchId: effectiveChurchId || undefined,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        creatorType: creatorFilter || undefined,
        sortBy,
        sortOrder,
        page,
        limit,
      });
      setAlbums(res.data || []);
      setAlbumsMeta(res.meta || null);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not load albums',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setLoadingAlbums(false);
    }
  }, [
    activeTab,
    effectiveChurchId,
    search,
    statusFilter,
    creatorFilter,
    sortBy,
    sortOrder,
    page,
    limit,
    toast,
  ]);

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const res = await api.get<PhotoRecord[]>('/gallery/review-queue', {
        churchId: effectiveChurchId || undefined,
      });
      setQueuePhotos(res.data || []);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not load review queue',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setLoadingQueue(false);
    }
  }, [effectiveChurchId, toast]);

  const loadReports = useCallback(async () => {
    if (!isHqAdmin) return;
    setLoadingReports(true);
    try {
      const res = await api.get<MediaReportRecord[]>('/gallery/superadmin/reports', {
        status: reportStatusFilter || undefined,
        churchId: effectiveChurchId || undefined,
        page: reportPage,
        limit: 10,
      });
      setReports(res.data || []);
      setReportsMeta(res.meta || null);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not load Superadmin reports',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setLoadingReports(false);
    }
  }, [isHqAdmin, reportStatusFilter, effectiveChurchId, reportPage, toast]);

  const loadMemberPhotos = useCallback(async () => {
    setLoadingMemberPhotos(true);
    try {
      const res = await api.get<AdminMemberPhotoRecord[]>('/gallery/admin/member-photos', {
        churchId: effectiveChurchId || undefined,
        view: memberPhotoView,
        search: search.trim() || undefined,
      });
      setMemberPhotos(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not load member photos',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setLoadingMemberPhotos(false);
    }
  }, [effectiveChurchId, memberPhotoView, search, toast]);

  const loadAlbumDetail = useCallback(
    async (albumId: string) => {
      setLoadingDetail(true);
      try {
        const res = await api.get<AlbumDetailResponse>(`/gallery/admin/albums/${albumId}`);
        setSelectedAlbum(res.data);
        setSelectedMediaIds([]);
      } catch (err) {
        toast({
          variant: 'error',
          title: 'Failed to load album details',
          description: err instanceof ApiError ? err.message : undefined,
        });
      } finally {
        setLoadingDetail(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (activeTab === 'queue') {
      loadQueue();
    } else if (activeTab === 'member_photos') {
      loadMemberPhotos();
    } else if (activeTab === 'superadmin_reports') {
      loadReports();
    } else {
      loadAlbums();
    }
  }, [activeTab, loadAlbums, loadQueue, loadMemberPhotos, loadReports]);

  const refreshCurrentView = async () => {
    api.invalidateCache();
    if (activeTab === 'queue') await loadQueue();
    else if (activeTab === 'member_photos') await loadMemberPhotos();
    else if (activeTab === 'superadmin_reports') await loadReports();
    else await loadAlbums();
    if (selectedAlbum) await loadAlbumDetail(selectedAlbum.id);
  };

  // Album Create / Edit
  const openCreateAlbum = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingAlbum(null);
    setAlbumForm({
      title: '',
      description: '',
      eventDate: today,
      churchId: effectiveChurchId || churchOptions[0]?.id || '',
    });
    setAlbumModalOpen(true);
  };

  const openEditAlbum = (album: MediaAlbumSummary) => {
    setEditingAlbum(album);
    setAlbumForm({
      title: album.title,
      description: album.description || '',
      eventDate: album.eventDate ? album.eventDate.slice(0, 10) : '',
      churchId: album.churchId || effectiveChurchId || '',
    });
    setAlbumModalOpen(true);
  };

  const handleSaveAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!albumForm.title.trim()) return;
    setSavingAlbum(true);
    try {
      if (editingAlbum) {
        await api.patch(`/gallery/admin/albums/${editingAlbum.id}`, {
          title: albumForm.title.trim(),
          description: albumForm.description.trim() || undefined,
          eventDate: albumForm.eventDate || undefined,
        });
        toast({ variant: 'success', title: 'Album updated' });
      } else {
        const targetChurch = albumForm.churchId || effectiveChurchId || activeChurchId;
        if (!targetChurch) {
          toast({ variant: 'error', title: 'Please select a church for the album' });
          setSavingAlbum(false);
          return;
        }
        await api.post(`/gallery/churches/${targetChurch}/albums`, {
          title: albumForm.title.trim(),
          description: albumForm.description.trim() || undefined,
          eventDate: albumForm.eventDate || undefined,
        });
        toast({ variant: 'success', title: 'Official album created' });
      }
      setAlbumModalOpen(false);
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not save album',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setSavingAlbum(false);
    }
  };

  const handleDeleteAlbum = async (album: MediaAlbumSummary) => {
    try {
      await api.delete(`/gallery/admin/albums/${album.id}`);
      toast({ variant: 'success', title: `Deleted "${album.title}"` });
      if (selectedAlbum?.id === album.id) setSelectedAlbum(null);
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not delete album',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  // Multi-file photo upload with per-file progress bar & counter
  const uploadSingleFileWithProgress = (
    albumId: string,
    file: File,
    token: string | null,
    onFileProgress: (fraction: number) => void,
  ): Promise<{ uploaded: any[]; failed: Array<{ fileName: string; error: string }> }> =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('files', file);
      formData.append('hasMinors', String(uploadMeta.hasMinors));
      formData.append('consentConfirmed', String(uploadMeta.consentConfirmed));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${api.baseUrl}/gallery/albums/${albumId}/photos/upload`);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          onFileProgress(evt.loaded / evt.total);
        }
      };
      xhr.onload = () => {
        try {
          const payload = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            const data = payload?.data ?? payload;
            resolve({
              uploaded: data?.uploaded ?? [],
              failed: data?.failed ?? [],
            });
          } else {
            reject(new ApiError(xhr.status, payload?.message || 'Upload failed', payload));
          }
        } catch {
          reject(new ApiError(xhr.status, 'Invalid server response'));
        }
      };
      xhr.onerror = () => reject(new ApiError(0, 'Network error while uploading image'));
      xhr.send(formData);
    });

  const handleUploadPhotos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadModalAlbumId || uploadFiles.length === 0) return;
    setUploadingPhotos(true);
    const total = uploadFiles.length;
    setUploadProgress({ current: 0, total, percent: 0 });
    try {
      const token = tokenStorage.getAccessToken();
      let uploadedCount = 0;
      const failedItems: Array<{ fileName: string; error: string }> = [];

      for (let i = 0; i < total; i++) {
        const file = uploadFiles[i];
        setUploadProgress({
          current: i + 1,
          total,
          percent: Math.round((i / total) * 100),
        });
        try {
          const res = await uploadSingleFileWithProgress(
            uploadModalAlbumId,
            file,
            token,
            (fraction) => {
              const overall = Math.round(((i + fraction) / total) * 100);
              setUploadProgress({ current: i + 1, total, percent: overall });
            },
          );
          uploadedCount += res.uploaded.length;
          if (res.failed.length > 0) failedItems.push(...res.failed);
        } catch (err) {
          failedItems.push({
            fileName: file.name,
            error: err instanceof ApiError ? err.message : 'Upload failed',
          });
        }
        setUploadProgress({
          current: i + 1,
          total,
          percent: Math.round(((i + 1) / total) * 100),
        });
      }

      const failedCount = failedItems.length;
      toast({
        variant: failedCount > 0 ? 'warning' : 'success',
        title: `Uploaded ${uploadedCount} image(s)`,
        description:
          failedCount > 0
            ? `${failedCount} file(s) failed: ${failedItems.map((f) => f.fileName).join(', ')}`
            : 'Stored in AVIF format with original dimensions preserved.',
      });

      const targetId = uploadModalAlbumId;
      setUploadModalAlbumId(null);
      setUploadFiles([]);
      await refreshCurrentView();
      if (selectedAlbum?.id === targetId || !selectedAlbum) {
        await loadAlbumDetail(targetId);
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Photo upload failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setUploadingPhotos(false);
      setUploadProgress(null);
    }
  };

  // Add video link
  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoModalAlbumId || !videoForm.externalUrl.trim()) return;
    setSavingVideo(true);
    try {
      await api.post(`/gallery/albums/${videoModalAlbumId}/videos`, {
        externalUrl: videoForm.externalUrl.trim(),
      });
      toast({ variant: 'success', title: 'Video link added to album' });
      const targetId = videoModalAlbumId;
      setVideoModalAlbumId(null);
      setVideoForm({ externalUrl: '' });
      await refreshCurrentView();
      if (selectedAlbum?.id === targetId) await loadAlbumDetail(targetId);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Invalid video link',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setSavingVideo(false);
    }
  };

  // Media item moderation
  const handleApprovePhoto = async (photoId: string) => {
    try {
      await api.patch(`/gallery/photos/${photoId}/review`, { decision: 'approve' });
      toast({ variant: 'success', title: 'Media item approved' });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Approval failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleToggleVerify = async (item: PhotoRecord) => {
    const next = item.verificationStatus === 'VERIFIED' ? 'UNVERIFIED' : 'VERIFIED';
    try {
      await api.patch(`/gallery/photos/${item.id}/verify`, { verificationStatus: next });
      toast({ variant: 'success', title: `Marked as ${next}` });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Verification update failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleDeleteMedia = async (photoId: string) => {
    try {
      await api.delete(`/gallery/photos/${photoId}`);
      toast({ variant: 'success', title: 'Media item deleted' });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleBulkApprove = async () => {
    if (selectedMediaIds.length === 0) return;
    try {
      const res = await api.post<{ succeeded: number }>('/gallery/admin/media/bulk', {
        photoIds: selectedMediaIds,
        decision: 'approve',
      });
      toast({
        variant: 'success',
        title: `Approved ${res.data?.succeeded ?? selectedMediaIds.length} item(s)`,
      });
      setSelectedMediaIds([]);
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Bulk approve failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleBulkDelete = async () => {
    if (selectedMediaIds.length === 0) return;
    const targets = [...selectedMediaIds];
    const results = await Promise.allSettled(
      targets.map((id) => api.delete(`/gallery/photos/${id}`)),
    );
    const deletedCount = results.filter((r) => r.status === 'fulfilled').length;
    const failedCount = results.length - deletedCount;

    toast({
      variant: failedCount > 0 ? 'warning' : 'success',
      title: `Deleted ${deletedCount} media item(s)`,
      description: failedCount > 0 ? `${failedCount} item(s) could not be deleted.` : undefined,
    });
    setSelectedMediaIds([]);
    await refreshCurrentView();
  };

  const handleApproveAllPending = async (albumId: string) => {
    try {
      const res = await api.post<{ succeeded: number; skipped: number }>(
        `/gallery/admin/albums/${albumId}/approve-pending`,
        { verifyEligible: true },
      );
      toast({
        variant: 'success',
        title: `Approved ${res.data?.succeeded ?? 0} pending item(s)`,
        description:
          (res.data?.skipped ?? 0) > 0
            ? `${res.data.skipped} rejected/unverified item(s) were preserved.`
            : undefined,
      });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Approve all pending failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleConfirmReasonAction = async (reason: string) => {
    if (!rejectTarget) return;
    try {
      if (rejectTarget.mode === 'single') {
        await api.patch(`/gallery/photos/${rejectTarget.photoId}/review`, {
          decision: 'reject',
          reason,
        });
        toast({ variant: 'warning', title: 'Media item rejected' });
      } else if (rejectTarget.mode === 'bulk') {
        await api.post('/gallery/admin/media/bulk', {
          photoIds: rejectTarget.photoIds,
          decision: 'reject',
          reason,
        });
        setSelectedMediaIds([]);
        toast({ variant: 'warning', title: 'Selected media items rejected' });
      } else if (rejectTarget.mode === 'album_status') {
        await api.patch(`/gallery/admin/albums/${rejectTarget.albumId}/status`, {
          status: rejectTarget.status,
          reason,
        });
        toast({ variant: 'warning', title: `Album status set to ${rejectTarget.status}` });
      } else if (rejectTarget.mode === 'flag_photo') {
        await api.patch(`/gallery/admin/photos/${rejectTarget.photoId}/flag`, {
          reason,
        });
        toast({ variant: 'warning', title: 'Member photo flagged & hidden' });
      } else if (rejectTarget.mode === 'block_user') {
        await api.post(`/gallery/admin/members/${rejectTarget.memberId}/block`, {
          reason,
        });
        toast({
          variant: 'warning',
          title: `${rejectTarget.fullName} blocked from platform`,
        });
      }
      setRejectTarget(null);
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Action failed',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleDeleteMemberPhoto = async (photoId: string) => {
    if (!confirm('Delete this member photo permanently?')) return;
    try {
      await api.delete(`/gallery/photos/${photoId}`);
      toast({ variant: 'success', title: 'Member photo deleted' });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not delete photo',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const handleSetAlbumActive = async (albumId: string) => {
    try {
      await api.patch(`/gallery/admin/albums/${albumId}/status`, { status: 'ACTIVE' });
      toast({ variant: 'success', title: 'Album set to ACTIVE' });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not update album status',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  // Report album to Superadmin
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportAlbumTarget || !reportForm.description.trim()) return;
    setSubmittingReport(true);
    try {
      await api.post(`/gallery/albums/${reportAlbumTarget.id}/report`, {
        category: reportForm.category,
        description: reportForm.description.trim(),
        details: reportForm.details.trim() || undefined,
      });
      toast({ variant: 'success', title: 'Album reported to HQ Superadmin' });
      setReportAlbumTarget(null);
      setReportForm({ category: 'INAPPROPRIATE_CONTENT', description: '', details: '' });
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not submit report',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  // Superadmin resolve / dismiss report
  const handleResolveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setResolvingReport(true);
    try {
      await api.patch(`/gallery/superadmin/reports/${resolveTarget.report.id}`, {
        decision: resolveTarget.decision,
        resolution: resolveResolution.trim() || undefined,
        albumStatus: resolveAlbumStatus || undefined,
      });
      toast({
        variant: 'success',
        title:
          resolveTarget.decision === 'resolve' ? 'Report resolved' : 'Report dismissed',
      });
      setResolveTarget(null);
      setResolveResolution('');
      setResolveAlbumStatus('');
      await refreshCurrentView();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not update report',
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setResolvingReport(false);
    }
  };

  const openSlideshowForAlbum = async (albumId: string, startIndex = 0) => {
    try {
      let detail = selectedAlbum?.id === albumId ? selectedAlbum : null;
      if (!detail) {
        const res = await api.get<AlbumDetailResponse>(`/gallery/admin/albums/${albumId}`);
        detail = res.data;
        setSelectedAlbum(detail);
      }
      if (!detail.photos || detail.photos.length === 0) {
        toast({ variant: 'warning', title: 'This album has no media items to preview yet.' });
        return;
      }
      setLightboxItems(detail.photos);
      setLightboxIndex(startIndex);
      setLightboxOpen(true);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not open slideshow',
        description: err instanceof ApiError ? err.message : undefined,
      });
    }
  };

  const toggleSelectMedia = (id: string) => {
    setSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const totalPages = albumsMeta?.totalPages ?? 1;
  const totalAlbums = albumsMeta?.total ?? albums.length;

  return (
    <div>
      <PageHeader
        title="Media Gallery"
        description="Manage official church albums, member media submissions, moderation, and Superadmin safeguarding oversight."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isHqAdmin && (
              <Select
                aria-label="Filter by church"
                value={selectedChurchId}
                onChange={(e) => {
                  setSelectedChurchId(e.target.value);
                  setPage(1);
                  setReportPage(1);
                }}
                className="w-52"
              >
                <option value="">All Churches (HQ Oversight)</option>
                {churchOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.isHeadquarters ? '(HQ)' : ''}
                  </option>
                ))}
              </Select>
            )}
            <Button variant="primary" onClick={openCreateAlbum}>
              <FolderPlus className="h-4 w-4" /> Create Official Album
            </Button>
            <Button variant="secondary" onClick={refreshCurrentView}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
          </div>
        }
      />

      {/* View Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-[#e4dfd3] pb-3">
        {(
          [
            { key: 'all', label: 'All Albums' },
            { key: 'pending_review', label: 'Pending Review' },
            { key: 'reviewed', label: 'Reviewed' },
            { key: 'blocked', label: 'Blocked' },
            { key: 'reported', label: 'Reported' },
            { key: 'queue', label: 'Review Queue' },
            { key: 'member_photos', label: 'Member Photos' },
            ...(isHqAdmin
              ? [{ key: 'superadmin_reports', label: 'Superadmin Reports' }]
              : []),
          ] as Array<{ key: GalleryTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              activeTab === tab.key
                ? 'bg-[#0a542d] text-white shadow-sm'
                : 'bg-[#f4efe4] text-[#46534a] hover:bg-[#e9e2d2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: ALBUMS DATATABLE */}
      {activeTab !== 'queue' &&
        activeTab !== 'superadmin_reports' &&
        activeTab !== 'member_photos' && (
        <div className="space-y-5">
          <Card className="p-4">
            <div className="grid gap-3 md:grid-cols-6">
              <div className="md:col-span-2">
                <Input
                  placeholder="Search album title, event, or owner..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                <option value="BLOCKED">BLOCKED</option>
                <option value="REJECTED">REJECTED</option>
              </Select>
              <Select
                aria-label="Filter by creator type"
                value={creatorFilter}
                onChange={(e) => {
                  setCreatorFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Creators</option>
                <option value="ADMIN">Church Admin (Official)</option>
                <option value="MEMBER">Member (Personal)</option>
              </Select>
              <Select
                aria-label="Sort albums"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':') as [
                    'createdAt' | 'title' | 'mediaCount' | 'status',
                    'asc' | 'desc',
                  ];
                  setSortBy(sb);
                  setSortOrder(so);
                  setPage(1);
                }}
              >
                <option value="createdAt:desc">Newest First</option>
                <option value="createdAt:asc">Oldest First</option>
                <option value="title:asc">Title (A–Z)</option>
                <option value="title:desc">Title (Z–A)</option>
                <option value="mediaCount:desc">Most Media</option>
                <option value="status:asc">Status</option>
              </Select>
              <Select
                aria-label="Items per page"
                value={String(limit)}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value="10">10 per page</option>
                <option value="25">25 per page</option>
                <option value="50">50 per page</option>
                <option value="100">100 per page</option>
              </Select>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {loadingAlbums ? (
              <div className="p-5">
                <LoadingRows count={5} />
              </div>
            ) : albums.length === 0 ? (
              <EmptyState
                icon={<Images className="h-6 w-6" />}
                title="No albums match your filters"
                description="Create an official church album or adjust your search and filter criteria."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#e4dfd3] bg-[#faf7f0] text-[11px] uppercase tracking-wider text-[#56635a]">
                      <tr>
                        <th className="px-4 py-3">Album</th>
                        <th className="px-4 py-3">Church</th>
                        <th className="px-4 py-3">Owner</th>
                        <th className="px-4 py-3">Media</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">
                          <SortableDateHeader
                            label="Created"
                            active={sortBy === 'createdAt'}
                            direction={sortOrder}
                            onToggle={() => {
                              if (sortBy === 'createdAt') {
                                setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                              } else {
                                setSortBy('createdAt');
                                setSortOrder('desc');
                              }
                              setPage(1);
                            }}
                          />
                        </th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efe9dc]">
                      {albums.map((album) => (
                        <tr
                          key={album.id}
                          className={`hover:bg-[#faf7f0]/70 ${
                            selectedAlbum?.id === album.id ? 'bg-[#eaf6ee]/50' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#16241b]">{album.title}</span>
                              <Badge tone={album.albumType === 'OFFICIAL' ? 'gold' : 'neutral'}>
                                {album.albumType}
                              </Badge>
                            </div>
                            {album.eventName && (
                              <p className="mt-0.5 text-[11px] text-[#56635a]">{album.eventName}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[#2f3d34]">
                            {album.church?.name || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[#16241b]">{album.ownerName}</p>
                            <p className="text-[10px] text-[#56635a]">{album.creatorType}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-[#16241b]">
                              {album.totalMediaCount}
                            </span>{' '}
                            <span className="text-[#56635a]">
                              ({album.approvedCount} verified
                              {album.pendingCount > 0 ? `, ${album.pendingCount} pending` : ''})
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={statusTone(album.status)}>{album.status}</Badge>
                              {(album.openReportCount ?? 0) > 0 && (
                                <Badge tone="danger">
                                  <Flag className="h-3 w-3" /> {album.openReportCount} open
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#56635a]">
                            {formatDate(album.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => loadAlbumDetail(album.id)}
                              >
                                Moderate
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openSlideshowForAlbum(album.id, 0)}
                                title="Slideshow preview"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setUploadModalAlbumId(album.id);
                                  setUploadFiles([]);
                                }}
                                title="Add Photos"
                              >
                                <ImagePlus className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setVideoModalAlbumId(album.id)}
                                title="Add Video Link"
                              >
                                <Film className="h-3.5 w-3.5" />
                              </Button>
                              {album.albumType === 'OFFICIAL' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openEditAlbum(album)}
                                  title="Edit Album"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setReportAlbumTarget(album)}
                                title="Report to Superadmin"
                              >
                                <Flag className="h-3.5 w-3.5 text-[#9c261d]" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteAlbum(album)}
                                title="Delete Album"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-[#9c261d]" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e4dfd3] bg-[#faf7f0] px-4 py-3 text-xs text-[#56635a]">
                  <span>
                    Page {page} of {totalPages} · {totalAlbums} album(s)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>

          {/* SELECTED ALBUM DETAIL & BULK MODERATION PANEL */}
          {selectedAlbum && (
            <Card className="p-5">
              {loadingDetail ? (
                <LoadingRows count={3} />
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e4dfd3] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-[#16241b]">
                          {selectedAlbum.title}
                        </h2>
                        <Badge tone={statusTone(selectedAlbum.status)}>
                          {selectedAlbum.status}
                        </Badge>
                        <Badge tone={selectedAlbum.albumType === 'OFFICIAL' ? 'gold' : 'neutral'}>
                          {selectedAlbum.albumType}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#56635a]">
                        {selectedAlbum.church?.name} · Owner: {selectedAlbum.ownerName} ·{' '}
                        {selectedAlbum.photos.length} media item(s)
                      </p>
                      {selectedAlbum.description && (
                        <p className="mt-1 text-xs text-[#2f3d34]">{selectedAlbum.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => handleApproveAllPending(selectedAlbum.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve All Pending
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setUploadModalAlbumId(selectedAlbum.id);
                          setUploadFiles([]);
                        }}
                      >
                        <ImagePlus className="h-3.5 w-3.5" /> Add Photos
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setVideoModalAlbumId(selectedAlbum.id)}
                      >
                        <Film className="h-3.5 w-3.5" /> Add Video Link
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openSlideshowForAlbum(selectedAlbum.id, 0)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Slideshow Preview
                      </Button>
                      {selectedAlbum.status !== 'ACTIVE' && (
                        <Button
                          size="sm"
                          variant="emerald"
                          onClick={() => handleSetAlbumActive(selectedAlbum.id)}
                        >
                          Set Active
                        </Button>
                      )}
                      {selectedAlbum.status !== 'BLOCKED' && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setRejectTarget({
                              mode: 'album_status',
                              albumId: selectedAlbum.id,
                              status: 'BLOCKED',
                            })
                          }
                        >
                          Block Album
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setReportAlbumTarget(selectedAlbum)}
                      >
                        <Flag className="h-3.5 w-3.5" /> Report to Superadmin
                      </Button>
                    </div>
                  </div>

                  {/* Bulk Selection Bar */}
                  {selectedAlbum.photos.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#faf7f0] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 font-medium text-[#16241b]">
                          <input
                            type="checkbox"
                            checked={
                              selectedMediaIds.length > 0 &&
                              selectedMediaIds.length === selectedAlbum.photos.length
                            }
                            onChange={(e) =>
                              setSelectedMediaIds(
                                e.target.checked
                                  ? selectedAlbum.photos.map((p) => p.id)
                                  : [],
                              )
                            }
                          />
                          Select All ({selectedMediaIds.length}/{selectedAlbum.photos.length})
                        </label>
                      </div>
                      {selectedMediaIds.length > 0 && (
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="emerald" onClick={handleBulkApprove}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Bulk Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              setRejectTarget({ mode: 'bulk', photoIds: selectedMediaIds })
                            }
                          >
                            <XCircle className="h-3.5 w-3.5" /> Bulk Reject
                          </Button>
                          <Button size="sm" variant="danger" onClick={handleBulkDelete}>
                            <Trash2 className="h-3.5 w-3.5" /> Bulk Delete
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Media Items Grid (4:3 black canvas) */}
                  {selectedAlbum.photos.length === 0 ? (
                    <EmptyState
                      icon={<Images className="h-6 w-6" />}
                      title="No media items in this album"
                      description="Use Add Photos or Add Video Link to populate this album."
                    />
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {selectedAlbum.photos.map((item, idx) => (
                        <div
                          key={item.id}
                          className="relative aspect-[5/3] w-full overflow-hidden rounded-xl border border-[#e4dfd3] bg-black"
                        >
                          {item.mediaType === 'VIDEO' && !item.thumbnailUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setLightboxItems(selectedAlbum.photos);
                                setLightboxIndex(idx);
                                setLightboxOpen(true);
                              }}
                              aria-label={item.caption || 'Play video'}
                              className="flex h-full w-full items-center justify-center bg-[#121914] text-white/80 transition hover:bg-[#1a241d]"
                            >
                              <Film className="h-7 w-7" />
                            </button>
                          ) : (
                            <AuthorizedMediaImage
                              src={resolveMediaUrl(
                                item.mediaType === 'VIDEO'
                                  ? item.thumbnailUrl || item.fileUrl
                                  : item.thumbnailUrl || item.fileUrl,
                              )}
                              alt={item.caption || 'Album media'}
                              className="h-full w-full cursor-pointer object-cover object-center"
                              onClick={() => {
                                setLightboxItems(selectedAlbum.photos);
                                setLightboxIndex(idx);
                                setLightboxOpen(true);
                              }}
                            />
                          )}
                          <div className="absolute left-1.5 top-1.5 flex items-center gap-1">
                            <input
                              type="checkbox"
                              aria-label={`Select media ${item.caption || item.id}`}
                              checked={selectedMediaIds.includes(item.id)}
                              onChange={() => toggleSelectMedia(item.id)}
                              className="h-3.5 w-3.5 rounded border-white/60"
                            />
                            {item.mediaType === 'VIDEO' && (
                              <Badge tone="gold">
                                <Film className="h-3 w-3" /> Video
                              </Badge>
                            )}
                            {item.hasMinors && <Badge tone="amber">Minors</Badge>}
                          </div>

                          {/* Bottom-right stacked toggle icon buttons with hover tooltips */}
                          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-lg bg-white/80 p-1 shadow-sm backdrop-blur-xs">
                            {item.status === 'approved' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRejectTarget({ mode: 'single', photoId: item.id });
                                }}
                                title="Reject"
                                aria-label="Reject"
                                className="group/btn relative rounded bg-white/80 p-1 text-[#b83227] transition hover:bg-white"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span className="pointer-events-none absolute bottom-full right-0 mb-1 hidden whitespace-nowrap rounded bg-[#0d120f] px-1.5 py-0.5 text-[10px] font-medium text-white shadow group-hover/btn:block">
                                  Reject
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleApprovePhoto(item.id);
                                }}
                                title="Approve"
                                aria-label="Approve"
                                className="group/btn relative rounded bg-white/80 p-1 text-[#0a542d] transition hover:bg-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span className="pointer-events-none absolute bottom-full right-0 mb-1 hidden whitespace-nowrap rounded bg-[#0d120f] px-1.5 py-0.5 text-[10px] font-medium text-white shadow group-hover/btn:block">
                                  Approve
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleVerify(item);
                              }}
                              title={
                                item.verificationStatus === 'VERIFIED'
                                  ? 'Verified (Click to Unverify)'
                                  : 'Unverified (Click to Verify)'
                              }
                              aria-label={
                                item.verificationStatus === 'VERIFIED'
                                  ? 'Verified (Click to Unverify)'
                                  : 'Unverified (Click to Verify)'
                              }
                              className={`group/btn relative rounded bg-white/80 p-1 transition hover:bg-white ${
                                item.verificationStatus === 'VERIFIED'
                                  ? 'text-[#0a542d]'
                                  : 'text-[#a96910]'
                              }`}
                            >
                              {item.verificationStatus === 'VERIFIED' ? (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              ) : (
                                <ShieldOff className="h-3.5 w-3.5" />
                              )}
                              <span className="pointer-events-none absolute bottom-full right-0 mb-1 hidden whitespace-nowrap rounded bg-[#0d120f] px-1.5 py-0.5 text-[10px] font-medium text-white shadow group-hover/btn:block">
                                {item.verificationStatus === 'VERIFIED'
                                  ? 'Verified (Unverify)'
                                  : 'Unverified (Verify)'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteMedia(item.id);
                              }}
                              title="Delete"
                              aria-label="Delete"
                              className="group/btn relative rounded bg-white/80 p-1 text-[#b83227] transition hover:bg-white"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span className="pointer-events-none absolute bottom-full right-0 mb-1 hidden whitespace-nowrap rounded bg-[#0d120f] px-1.5 py-0.5 text-[10px] font-medium text-white shadow group-hover/btn:block">
                                Delete
                              </span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB: REVIEW QUEUE */}
      {activeTab === 'queue' && (
        <Card className="p-5">
          {loadingQueue ? (
            <LoadingRows count={4} />
          ) : queuePhotos.length === 0 ? (
            <EmptyState
              icon={<Images className="h-6 w-6" />}
              title="Review queue is empty"
              description="All submitted member photos and videos have been moderated."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {queuePhotos.map((p, idx) => (
                <Card key={p.id} className="overflow-hidden border-[#e4dfd3]">
                  <div className="relative aspect-[5/3] w-full overflow-hidden bg-black">
                    <AuthorizedMediaImage
                      src={resolveMediaUrl(p.thumbnailUrl || p.fileUrl)}
                      alt={p.caption || 'Pending media'}
                      className="h-full w-full cursor-pointer object-cover object-center"
                      onClick={() => {
                        setLightboxItems(queuePhotos);
                        setLightboxIndex(idx);
                        setLightboxOpen(true);
                      }}
                    />
                  </div>
                  <div className="p-4 text-xs">
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                      <Badge tone={statusTone(p.verificationStatus || 'UNVERIFIED')}>
                        {p.verificationStatus || 'UNVERIFIED'}
                      </Badge>
                      {p.hasMinors && (
                        <Badge tone="amber">
                          <AlertTriangle className="h-3 w-3" /> Minors Present
                        </Badge>
                      )}
                    </div>
                    <p className="font-semibold text-[#16241b]">
                      {p.caption || 'Untitled submission'}
                    </p>
                    <p className="mt-1 text-[#56635a]">
                      By {p.uploader?.fullName || 'Member'} ·{' '}
                      {p.album?.title || 'Personal Gallery'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => handleApprovePhoto(p.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setRejectTarget({ mode: 'single', photoId: p.id })}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleVerify(p)}
                      >
                        {p.verificationStatus === 'VERIFIED' ? 'Unverify' : 'Verify'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB: MEMBER PHOTOS OVERSIGHT */}
      {activeTab === 'member_photos' && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Images className="h-4 w-4 text-[#0a542d]" />
              <span className="text-xs font-semibold text-[#16241b]">
                Member Profile Photos ({memberPhotos.length})
              </span>
              <span className="text-xs text-[#647369]">
                — Flag, delete violating images, or block abusive accounts
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search member or church..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-48"
              />
              <Select
                aria-label="Filter member photos"
                value={memberPhotoView}
                onChange={(e) =>
                  setMemberPhotoView(e.target.value as 'all' | 'reported' | 'flagged')
                }
                className="w-44"
              >
                <option value="all">All Member Photos</option>
                <option value="reported">Reported Only</option>
                <option value="flagged">Flagged / Hidden</option>
              </Select>
            </div>
          </Card>

          <Card className="p-5">
            {loadingMemberPhotos ? (
              <LoadingRows count={4} />
            ) : memberPhotos.length === 0 ? (
              <EmptyState
                icon={<Images className="h-6 w-6" />}
                title="No member photos found"
                description="No member-uploaded photos match this filter."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {memberPhotos.map((p, idx) => (
                  <Card
                    key={p.id}
                    className={`overflow-hidden border ${
                      (p.openReportsCount ?? 0) > 0 || p.isFlagged
                        ? 'border-[#f3b5b0] bg-[#fffaf9]'
                        : 'border-[#e4dfd3]'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setLightboxItems(memberPhotos);
                        setLightboxIndex(idx);
                        setLightboxOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setLightboxItems(memberPhotos);
                          setLightboxIndex(idx);
                          setLightboxOpen(true);
                        }
                      }}
                      className="relative aspect-[4/3] cursor-pointer overflow-hidden bg-[#101814]"
                    >
                      <AuthorizedMediaImage
                        src={resolveMediaUrl(p.thumbnailUrl || p.fileUrl)}
                        alt={p.caption || p.uploaderProfile?.fullName || 'Member photo'}
                        className="h-full w-full object-contain"
                      />
                      <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                        {(p.openReportsCount ?? 0) > 0 && (
                          <Badge tone="danger">
                            {p.openReportsCount} Report(s)
                          </Badge>
                        )}
                        {p.isFlagged && <Badge tone="danger">Flagged</Badge>}
                        {p.uploaderProfile?.isBlocked && (
                          <Badge tone="danger">Blocked User</Badge>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[#16241b]">
                            {p.uploaderProfile?.fullName || 'Member'}
                          </div>
                          {p.church?.name && (
                            <div className="text-xs text-[#647369]">{p.church.name}</div>
                          )}
                        </div>
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                      </div>
                      {p.reports && p.reports.length > 0 && (
                        <div className="rounded-lg bg-[#fff2f1] p-2 text-xs text-[#9c261d]">
                          <div className="font-semibold">Latest Report:</div>
                          <div>{p.reports[0].detail || p.reports[0].reason}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">
                            By {p.reports[0].reporterName} • {formatDate(p.reports[0].createdAt)}
                          </div>
                        </div>
                      )}
                      {p.rejectionReason && (
                        <div className="text-xs text-[#9c261d]">{p.rejectionReason}</div>
                      )}
                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setRejectTarget({ mode: 'flag_photo', photoId: p.id })}
                        >
                          <Flag className="h-3.5 w-3.5" /> Flag
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDeleteMemberPhoto(p.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </Button>
                        {p.uploaderProfile && !p.uploaderProfile.isBlocked && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setRejectTarget({
                                mode: 'block_user',
                                memberId: p.uploaderProfile!.id,
                                fullName: p.uploaderProfile!.fullName,
                              })
                            }
                          >
                            <ShieldOff className="h-3.5 w-3.5" /> Block User
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB: SUPERADMIN REPORTS */}
      {activeTab === 'superadmin_reports' && isHqAdmin && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#16241b]">
              <ShieldAlert className="h-4 w-4 text-[#9c261d]" />
              HQ Superadmin Album Escalations & Reports
            </div>
            <Select
              aria-label="Filter reports by status"
              value={reportStatusFilter}
              onChange={(e) => {
                setReportStatusFilter(e.target.value as MediaReportStatus | '');
                setReportPage(1);
              }}
              className="w-48"
            >
              <option value="">All Report Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DISMISSED">DISMISSED</option>
            </Select>
          </Card>

          <Card className="overflow-hidden">
            {loadingReports ? (
              <div className="p-5">
                <LoadingRows count={4} />
              </div>
            ) : reports.length === 0 ? (
              <EmptyState
                icon={<Flag className="h-6 w-6" />}
                title="No album reports found"
                description="Escalated album reports from Church Admins will appear here for HQ review."
              />
            ) : (
              <div className="divide-y divide-[#efe9dc]">
                {reports.map((report) => (
                  <div
                    key={report.id}
                    className="flex flex-wrap items-start justify-between gap-4 p-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#16241b]">
                          {report.album?.title || 'Reported Album'}
                        </span>
                        <Badge tone={statusTone(report.status)}>{report.status}</Badge>
                        {report.album?.status && (
                          <Badge tone={statusTone(report.album.status)}>
                            Album: {report.album.status}
                          </Badge>
                        )}
                        <Badge tone="neutral">
                          {REPORT_CATEGORY_LABELS[report.category] || report.category}
                        </Badge>
                      </div>
                      <p className="text-[#2f3d34]">{report.description}</p>
                      {report.details && (
                        <p className="text-[#56635a]">Details: {report.details}</p>
                      )}
                      <p className="text-[11px] text-[#56635a]">
                        Church: {report.church?.name || '—'} · Reported by{' '}
                        {report.reporter
                          ? `${report.reporter.firstName} ${report.reporter.surname}`
                          : 'Church Admin'}{' '}
                        · {formatDate(report.createdAt)}
                      </p>
                      {report.resolution && (
                        <p className="text-[11px] text-[#0a542d]">
                          Resolution: {report.resolution}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openSlideshowForAlbum(report.albumId, 0)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect Album
                      </Button>
                      {report.status === 'OPEN' && (
                        <>
                          <Button
                            size="sm"
                            variant="emerald"
                            onClick={() => {
                              setResolveTarget({ report, decision: 'resolve' });
                              setResolveResolution('');
                              setResolveAlbumStatus('BLOCKED');
                            }}
                          >
                            Resolve
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setResolveTarget({ report, decision: 'dismiss' });
                              setResolveResolution('');
                              setResolveAlbumStatus('ACTIVE');
                            }}
                          >
                            Dismiss
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {reportsMeta && (reportsMeta.totalPages ?? 1) > 1 && (
              <div className="flex items-center justify-between border-t border-[#e4dfd3] px-4 py-3 text-xs text-[#56635a]">
                <span>
                  Page {reportPage} of {reportsMeta.totalPages ?? 1}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={reportPage <= 1}
                    onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={reportPage >= (reportsMeta.totalPages ?? 1)}
                    onClick={() => setReportPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* SLIDESHOW LIGHTBOX */}
      <MediaGalleryLightbox
        items={lightboxItems}
        currentIndex={lightboxIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        onChangeIndex={setLightboxIndex}
        onApprove={(item) => handleApprovePhoto(item.id)}
        onReject={(item) => setRejectTarget({ mode: 'single', photoId: item.id })}
        onToggleVerify={handleToggleVerify}
        resolvingMediaUrl={resolveMediaUrl}
      />

      {/* CREATE / EDIT OFFICIAL ALBUM MODAL */}
      <Modal
        open={albumModalOpen}
        onClose={() => setAlbumModalOpen(false)}
        title={editingAlbum ? 'Edit Official Album' : 'Create Official Album'}
      >
        <form onSubmit={handleSaveAlbum} className="space-y-3">
          {!editingAlbum && isHqAdmin && (
            <div>
              <FieldLabel required>Church</FieldLabel>
              <Select
                value={albumForm.churchId}
                onChange={(e) => setAlbumForm((f) => ({ ...f, churchId: e.target.value }))}
                required
              >
                <option value="">Select church...</option>
                {churchOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <FieldLabel required>Album Title</FieldLabel>
            <Input
              value={albumForm.title}
              onChange={(e) => setAlbumForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., 2026 Synod Thanksgiving Service"
              required
            />
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea
              rows={2}
              value={albumForm.description}
              onChange={(e) => setAlbumForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel>Event Date</FieldLabel>
            <Input
              type="date"
              value={albumForm.eventDate}
              onChange={(e) => setAlbumForm((f) => ({ ...f, eventDate: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAlbumModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingAlbum}>
              {editingAlbum ? 'Save Changes' : 'Create Album'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADD PHOTOS (MULTI-FILE UPLOAD) MODAL */}
      <Modal
        open={!!uploadModalAlbumId}
        onClose={() => setUploadModalAlbumId(null)}
        title="Add Photos to Album"
      >
        <form onSubmit={handleUploadPhotos} className="space-y-3">
          <div>
            <FieldLabel required>Select Images (JPEG, PNG, WebP, AVIF — max 10 MB each)</FieldLabel>
            <input
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                const allowed = picked.filter((f) => {
                  const typeOk = ['image/jpeg', 'image/jpg', 'image/png'].includes(
                    f.type.toLowerCase(),
                  );
                  const extOk = /\.(jpe?g|png)$/i.test(f.name);
                  return (typeOk || f.type === '') && extOk;
                });
                if (allowed.length < picked.length) {
                  toast({
                    variant: 'warning',
                    title: 'Unsupported formats filtered out',
                    description: 'Only JPEG, JPG, and PNG images are allowed.',
                  });
                }
                setUploadFiles(allowed);
              }}
              className="mt-1 block w-full text-xs text-[#16241b] file:mr-3 file:rounded-lg file:border-0 file:bg-[#eaf6ee] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#0a542d]"
            />
            {uploadFiles.length > 0 && (
              <p className="mt-1 text-[11px] text-[#56635a]">
                {uploadFiles.length} file(s) selected — stored in AVIF format to retain quality and
                reduce size.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 text-xs text-[#16241b]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={uploadMeta.hasMinors}
                onChange={(e) => setUploadMeta((m) => ({ ...m, hasMinors: e.target.checked }))}
              />
              Contains minors (enforces safeguarding download lock)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={uploadMeta.consentConfirmed}
                onChange={(e) =>
                  setUploadMeta((m) => ({ ...m, consentConfirmed: e.target.checked }))
                }
              />
              Consent confirmed for church publication
            </label>
          </div>
          {uploadingPhotos && uploadProgress && (
            <div className="space-y-1.5 rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3">
              <div className="flex items-center justify-between text-xs font-medium text-[#16241b]">
                <span>
                  Uploading {uploadProgress.current} of {uploadProgress.total} image(s)...
                </span>
                <span>{uploadProgress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#e4dfd3]">
                <div
                  className="h-full rounded-full bg-[#0a542d] transition-all duration-200"
                  style={{ width: `${uploadProgress.percent}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setUploadModalAlbumId(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={uploadingPhotos}
              disabled={uploadFiles.length === 0}
            >
              <Upload className="h-3.5 w-3.5" /> Upload Photos
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADD VIDEO LINK MODAL */}
      <Modal
        open={!!videoModalAlbumId}
        onClose={() => setVideoModalAlbumId(null)}
        title="Add Video Link"
      >
        <form onSubmit={handleAddVideo} className="space-y-3">
          <div>
            <FieldLabel required>Video or Embed URL</FieldLabel>
            <Input
              type="url"
              required
              placeholder="https://... (YouTube, Facebook, X/Twitter, Vimeo, Dailymotion, or embed link)"
              value={videoForm.externalUrl}
              onChange={(e) => setVideoForm({ externalUrl: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setVideoModalAlbumId(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingVideo}>
              Add Video Link
            </Button>
          </div>
        </form>
      </Modal>

      {/* REPORT ALBUM TO SUPERADMIN MODAL */}
      <Modal
        open={!!reportAlbumTarget}
        onClose={() => setReportAlbumTarget(null)}
        title={`Report "${reportAlbumTarget?.title || ''}" to Superadmin`}
      >
        <form onSubmit={handleSubmitReport} className="space-y-3">
          <div>
            <FieldLabel required>Category</FieldLabel>
            <Select
              value={reportForm.category}
              onChange={(e) =>
                setReportForm((r) => ({ ...r, category: e.target.value as MediaReportCategory }))
              }
            >
              {Object.entries(REPORT_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel required>Description</FieldLabel>
            <Textarea
              required
              rows={3}
              placeholder="Explain why this album requires HQ Superadmin review..."
              value={reportForm.description}
              onChange={(e) => setReportForm((r) => ({ ...r, description: e.target.value }))}
            />
          </div>
          <div>
            <FieldLabel>Additional Details (optional)</FieldLabel>
            <Textarea
              rows={2}
              value={reportForm.details}
              onChange={(e) => setReportForm((r) => ({ ...r, details: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setReportAlbumTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={submittingReport}>
              Submit Report
            </Button>
          </div>
        </form>
      </Modal>

      {/* RESOLVE SUPERADMIN REPORT MODAL */}
      <Modal
        open={!!resolveTarget}
        onClose={() => setResolveTarget(null)}
        title={
          resolveTarget?.decision === 'resolve'
            ? 'Resolve Album Report'
            : 'Dismiss Album Report'
        }
      >
        <form onSubmit={handleResolveReport} className="space-y-3">
          <div>
            <FieldLabel>Album Status Action (optional)</FieldLabel>
            <Select
              value={resolveAlbumStatus}
              onChange={(e) => setResolveAlbumStatus(e.target.value as AlbumStatus | '')}
            >
              <option value="">Keep current album status</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="BLOCKED">BLOCKED</option>
              <option value="REJECTED">REJECTED</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Resolution Notes</FieldLabel>
            <Textarea
              rows={3}
              placeholder="Document the Superadmin decision..."
              value={resolveResolution}
              onChange={(e) => setResolveResolution(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setResolveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={resolvingReport}>
              Confirm
            </Button>
          </div>
        </form>
      </Modal>

      {/* REASON MODAL (REJECT MEDIA / BLOCK ALBUM) */}
      <ReasonModal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReasonAction}
        title={
          rejectTarget?.mode === 'album_status'
            ? `Set Album to ${rejectTarget.status}`
            : rejectTarget?.mode === 'bulk'
              ? `Reject ${rejectTarget.photoIds.length} Media Item(s)`
              : rejectTarget?.mode === 'flag_photo'
                ? 'Flag & Hide Member Photo'
                : rejectTarget?.mode === 'block_user'
                  ? `Block ${rejectTarget.fullName} from Platform`
                  : 'Reject Media Item'
        }
        confirmLabel="Confirm"
        confirmVariant="danger"
        reasonPlaceholder="Provide a clear reason for the audit log..."
      />
    </div>
  );
}
