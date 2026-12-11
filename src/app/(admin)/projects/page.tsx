'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Eye,
  Upload,
  Send,
  Globe,
  Coins,
  FileText,
  Users,
  MessageSquarePlus,
  Trash2,
  History,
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
  Select,
  Textarea,
  statusTone,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatDate, formatDateTime } from '@/lib/format';
import type {
  ChurchRecord,
  MemberProfile,
  ProjectDocumentVisibility,
  ProjectProgressStatus,
  ProjectRecord,
  RegionRecord,
} from '@/types/api';

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${Number(amount || 0).toLocaleString('en-NG', {
    maximumFractionDigits: 0,
  })}`;
}

export default function ProjectsAdminPage() {
  const { isPlatformAdmin, isChurchAdmin, administeredChurchIds, member } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'list' | 'queue'>(
    isPlatformAdmin ? 'queue' : 'list',
  );
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ProjectRecord[]>([]);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [churchMembers, setChurchMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterChurchId, setFilterChurchId] = useState('');
  const [filterRegionId, setFilterRegionId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterCategory, setFilterCategory] = useState('');

  // Create / Edit Project Modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [projChurchId, setProjChurchId] = useState('');
  const [projTitle, setProjTitle] = useState('');
  const [projSummary, setProjSummary] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projCategory, setProjCategory] = useState('Building');
  const [projLocation, setProjLocation] = useState('');
  const [projTarget, setProjTarget] = useState('5000000');
  const [projCurrency, setProjCurrency] = useState('NGN');
  const [projProgressStatus, setProjProgressStatus] =
    useState<ProjectProgressStatus>('PLANNED');
  const [savingProject, setSavingProject] = useState(false);

  // Review Decision Modals
  const [approveTarget, setApproveTarget] = useState<ProjectRecord | null>(null);
  const [approveNote, setApproveNote] = useState('');
  const [announceEveryone, setAnnounceEveryone] = useState(true);

  const [rejectTarget, setRejectTarget] = useState<ProjectRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [publishLocalTarget, setPublishLocalTarget] = useState<ProjectRecord | null>(null);
  const [announceChurch, setAnnounceChurch] = useState(true);

  // Detail & Sub-resource Manager Modal
  const [detailProject, setDetailProject] = useState<ProjectRecord | null>(null);
  const [detailTab, setDetailTab] = useState<
    'overview' | 'financials' | 'gallery' | 'documents' | 'updates' | 'contacts' | 'audit'
  >('overview');

  // Contribution form
  const [contribAmount, setContribAmount] = useState('');
  const [contribMethod, setContribMethod] = useState('Bank Transfer');
  const [contribDonor, setContribDonor] = useState('');
  const [contribConsent, setContribConsent] = useState(false);
  const [contribNote, setContribNote] = useState('');

  // Budget form
  const [budgetLabel, setBudgetLabel] = useState('');
  const [budgetPlanned, setBudgetPlanned] = useState('');
  const [budgetSpent, setBudgetSpent] = useState('');

  // Media / Document forms
  const [videoUrl, setVideoUrl] = useState('');
  const [videoCaption, setVideoCaption] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docVisibility, setDocVisibility] =
    useState<ProjectDocumentVisibility>('CHURCH');

  // Update & Contact forms
  const [updTitle, setUpdTitle] = useState('');
  const [updBody, setUpdBody] = useState('');
  const [updBroadcast, setUpdBroadcast] = useState(true);

  const [contactUserId, setContactUserId] = useState('');
  const [contactRoleLabel, setContactRoleLabel] = useState(
    'Building Committee Contact',
  );
  const [contactShowPhone, setContactShowPhone] = useState(true);
  const [contactShowEmail, setContactShowEmail] = useState(false);

  const ownChurchIds = useMemo(() => {
    if (administeredChurchIds.length > 0) return administeredChurchIds;
    return member?.churchId ? [member.churchId] : [];
  }, [administeredChurchIds, member?.churchId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, churchesRes, regionsRes, queueRes] = await Promise.all([
        api.get<ProjectRecord[]>(
          '/admin/projects',
          {
            limit: 50,
            churchId: filterChurchId || undefined,
            regionId: filterRegionId || undefined,
            status: filterStatus || undefined,
            category: filterCategory || undefined,
          },
          false,
          { cache: false },
        ),
        api.get<ChurchRecord[]>('/churches', { limit: 100 }, true),
        api.get<RegionRecord[]>('/churches/regions', undefined, true),
        isPlatformAdmin
          ? api.get<ProjectRecord[]>(
              '/admin/review-queue',
              { limit: 50 },
              false,
              { cache: false },
            )
          : Promise.resolve({ data: [] as ProjectRecord[] }),
      ]);
      setProjects(Array.isArray(projRes.data) ? projRes.data : []);
      setChurches(Array.isArray(churchesRes.data) ? churchesRes.data : []);
      setRegions(Array.isArray(regionsRes.data) ? regionsRes.data : []);
      setReviewQueue(Array.isArray(queueRes.data) ? queueRes.data : []);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load projects');
    } finally {
      setLoading(false);
    }
  }, [filterChurchId, filterRegionId, filterStatus, filterCategory, isPlatformAdmin, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openProjectDetail = async (projectId: string) => {
    try {
      const res = await api.get<ProjectRecord>(`/projects/${projectId}`, undefined, false, {
        cache: false,
      });
      setDetailProject(res.data);
      setDetailTab('overview');
      // Load candidate members for contact person picker
      const membersRes = await api.get<MemberProfile[]>(
        '/members',
        { churchId: res.data.churchId, limit: 50 },
        false,
        { cache: false },
      );
      const list = Array.isArray(membersRes.data) ? membersRes.data : [];
      setChurchMembers(list);
      if (list.length > 0 && !contactUserId) {
        setContactUserId(list[0].id);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load project detail');
    }
  };

  const refreshDetail = async () => {
    if (!detailProject) return;
    await Promise.all([openProjectDetail(detailProject.id), loadData()]);
  };

  const openCreateBuilder = () => {
    setEditingProject(null);
    setProjChurchId(ownChurchIds[0] || churches[0]?.id || '');
    setProjTitle('');
    setProjSummary('');
    setProjDesc('');
    setProjCategory('Building');
    setProjLocation('');
    setProjTarget('5000000');
    setProjCurrency('NGN');
    setProjProgressStatus('PLANNED');
    setBuilderOpen(true);
  };

  const openEditBuilder = (p: ProjectRecord) => {
    setEditingProject(p);
    setProjChurchId(p.churchId);
    setProjTitle(p.title);
    setProjSummary(p.summary);
    setProjDesc(p.description);
    setProjCategory(p.category);
    setProjLocation(p.locationText);
    setProjTarget(String(p.targetAmount));
    setProjCurrency(p.currency || 'NGN');
    setProjProgressStatus(p.progressStatus);
    setBuilderOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number(projTarget);
    if (!projTitle.trim() || !projSummary.trim() || !projDesc.trim() || !(targetNum > 0)) {
      toast.error('Title, summary, description, and positive target amount are required.');
      return;
    }

    setSavingProject(true);
    try {
      if (editingProject) {
        await api.patch(`/admin/projects/${editingProject.id}`, {
          title: projTitle.trim(),
          summary: projSummary.trim(),
          description: projDesc.trim(),
          category: projCategory.trim(),
          locationText: projLocation.trim(),
          targetAmount: targetNum,
          currency: projCurrency.trim().toUpperCase(),
          progressStatus: projProgressStatus,
        });
        toast.success('Project updated.');
      } else {
        await api.post('/admin/projects', {
          churchId: projChurchId || undefined,
          title: projTitle.trim(),
          summary: projSummary.trim(),
          description: projDesc.trim(),
          category: projCategory.trim(),
          locationText: projLocation.trim() || 'Church Premises',
          targetAmount: targetNum,
          currency: projCurrency.trim().toUpperCase(),
          progressStatus: projProgressStatus,
        });
        toast.success('Project created as Draft.');
      }
      setBuilderOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save project');
    } finally {
      setSavingProject(false);
    }
  };

  const handlePublishLocal = async () => {
    if (!publishLocalTarget) return;
    try {
      await api.post(`/admin/projects/${publishLocalTarget.id}/publish-local`, {
        announceToChurch: announceChurch,
      });
      toast.success(`"${publishLocalTarget.title}" published locally.`);
      setPublishLocalTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Publish failed');
    }
  };

  const handleSubmitGlobal = async (p: ProjectRecord) => {
    try {
      await api.post(`/admin/projects/${p.id}/submit-global`);
      toast.success(`"${p.title}" submitted for Central Superadmin review.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Submit failed');
    }
  };

  const handleWithdrawSubmission = async (p: ProjectRecord) => {
    try {
      await api.post(`/admin/projects/${p.id}/withdraw-submission`);
      toast.success(`"${p.title}" returned to Local status.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Withdraw failed');
    }
  };

  const handleApprove = async () => {
    if (!approveTarget) return;
    try {
      await api.post(`/admin/projects/${approveTarget.id}/approve`, {
        note: approveNote.trim() || undefined,
        announceToEveryone: announceEveryone,
      });
      toast.success(`"${approveTarget.title}" approved for global NKST visibility.`);
      setApproveTarget(null);
      setApproveNote('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Approve failed');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.error('A rejection reason is required.');
      return;
    }
    try {
      await api.post(`/admin/projects/${rejectTarget.id}/reject`, {
        reason: rejectReason.trim(),
      });
      toast.success(`"${rejectTarget.title}" rejected and Subadmin notified.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Reject failed');
    }
  };

  const handleUnpublish = async (p: ProjectRecord) => {
    try {
      await api.post(`/admin/projects/${p.id}/unpublish`, {
        reason: 'Withdrawn from global visibility by Superadmin',
      });
      toast.success(`"${p.title}" unpublished from global NKST view.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unpublish failed');
    }
  };

  // Detail sub-resource handlers
  const handleRecordContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject) return;
    const amt = Number(contribAmount);
    if (!(amt > 0)) {
      toast.error('Enter a valid contribution amount.');
      return;
    }
    try {
      await api.post(`/admin/projects/${detailProject.id}/contributions`, {
        amount: amt,
        method: contribMethod,
        donorName: contribDonor.trim() || undefined,
        donorConsent: contribConsent,
        note: contribNote.trim() || undefined,
      });
      setContribAmount('');
      setContribDonor('');
      setContribNote('');
      toast.success('Contribution recorded and progress recalculated.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record contribution');
    }
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !budgetLabel.trim()) return;
    try {
      await api.post(`/admin/projects/${detailProject.id}/budget-items`, {
        label: budgetLabel.trim(),
        plannedAmount: Number(budgetPlanned || 0),
        spentAmount: Number(budgetSpent || 0),
      });
      setBudgetLabel('');
      setBudgetPlanned('');
      setBudgetSpent('');
      toast.success('Budget item added.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add budget item');
    }
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailProject) return;
    const form = new FormData();
    form.append('file', file);
    form.append('makeCover', detailProject.media?.length ? 'false' : 'true');
    try {
      await api.postForm(`/admin/projects/${detailProject.id}/media`, form);
      toast.success('Gallery photo uploaded.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Image upload failed');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !videoUrl.trim()) return;
    try {
      await api.post(`/admin/projects/${detailProject.id}/videos`, {
        url: videoUrl.trim(),
        caption: videoCaption.trim() || undefined,
      });
      setVideoUrl('');
      setVideoCaption('');
      toast.success('Video link attached.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Video link failed');
    }
  };

  const handleUploadDocumentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailProject) return;
    const form = new FormData();
    form.append('file', file);
    form.append('title', docTitle.trim() || file.name);
    form.append('visibility', docVisibility);
    try {
      await api.postForm(`/admin/projects/${detailProject.id}/documents`, form);
      setDocTitle('');
      toast.success('Document uploaded.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Document upload failed');
    } finally {
      e.target.value = '';
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !updTitle.trim() || !updBody.trim()) return;
    try {
      await api.post(`/admin/projects/${detailProject.id}/updates`, {
        title: updTitle.trim(),
        body: updBody.trim(),
        broadcastAlert: updBroadcast,
      });
      setUpdTitle('');
      setUpdBody('');
      toast.success('Timeline update posted.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to post update');
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !contactUserId) return;
    try {
      await api.post(`/admin/projects/${detailProject.id}/contacts`, {
        userId: contactUserId,
        roleLabel: contactRoleLabel.trim() || 'Committee Contact',
        showPhone: contactShowPhone,
        showEmail: contactShowEmail,
      });
      toast.success('Contact person added.');
      await refreshDetail();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add contact');
    }
  };

  if (!isPlatformAdmin && !isChurchAdmin) {
    return (
      <Card className="p-5">
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="Admin access required"
          description="Only Platform Admins (Superadmins) or Church Admins (Subadmins) can manage Projects."
        />
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Church Projects & Global Review"
        description={
          isPlatformAdmin
            ? 'Review church project submissions for global NKST visibility, monitor financials, and manage published projects.'
            : 'Create church projects, record manual contributions, upload galleries & documents, and submit for global NKST approval.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={loadData}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button variant="primary" onClick={openCreateBuilder}>
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          </div>
        }
      />

      {/* Sanctuary Backdrop Hero & Projects KPI Strip */}
      <div className="relative mb-5 overflow-hidden rounded-2xl border border-[#dad3c4] bg-[#0a2e1a] text-white shadow-sm">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: "url('/images/nkst-hero.jpg')" }}
        />
        <div className="relative z-10 grid grid-cols-1 gap-4 bg-gradient-to-r from-[#0a2e1a]/92 via-[#0a542d]/82 to-[#1e40af]/78 p-5 md:grid-cols-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <FolderKanban className="h-5 w-5 text-[#f6d365]" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Total Projects
              </div>
              <div className="text-xl font-extrabold">{projects.length}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/20">
              <CheckCircle2 className="h-5 w-5 text-amber-200" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Pending Review
              </div>
              <div className="text-xl font-extrabold">
                {isPlatformAdmin
                  ? reviewQueue.length
                  : projects.filter((p) => p.status === 'PENDING_REVIEW').length}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-400/20">
              <Globe className="h-5 w-5 text-emerald-200" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Approved Global
              </div>
              <div className="text-xl font-extrabold">
                {projects.filter((p) => p.status === 'APPROVED_GLOBAL').length}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <Coins className="h-5 w-5 text-[#f6d365]" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Funds Recorded
              </div>
              <div className="text-lg font-extrabold">
                {formatMoney(
                  projects[0]?.currency || 'NGN',
                  projects.reduce((s, p) => s + Number(p.amountRaised || 0), 0),
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex items-center gap-2 border-b border-[#e5dfd2] pb-2">
        {isPlatformAdmin && (
          <button
            type="button"
            onClick={() => setTab('queue')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'queue'
                ? 'bg-[#0a542d] text-white'
                : 'text-[#4f5d52] hover:bg-[#efe9da]'
            }`}
          >
            <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5" />
            Review Queue ({reviewQueue.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            tab === 'list'
              ? 'bg-[#0a542d] text-white'
              : 'text-[#4f5d52] hover:bg-[#efe9da]'
          }`}
        >
          <FolderKanban className="mr-1.5 inline h-3.5 w-3.5" />
          {isPlatformAdmin ? 'All Projects' : 'My Church Projects'} ({projects.length})
        </button>
      </div>

      {tab === 'queue' && isPlatformAdmin ? (
        <Card className="p-5">
          {loading ? (
            <LoadingRows count={4} />
          ) : reviewQueue.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="No projects pending central review"
              description="Submitted church projects awaiting global approval will appear here with completeness checks."
            />
          ) : (
            <div className="space-y-4">
              {reviewQueue.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#e5dfd2] bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-[#16241b]">{p.title}</h3>
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                        <Badge tone="neutral">{p.category}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#5d6b60]">
                        {p.church?.name} • Target: {formatMoney(p.currency, p.targetAmount)} • Submitted:{' '}
                        {p.submittedAt ? formatDate(p.submittedAt) : formatDate(p.createdAt)}
                      </p>
                      <p className="mt-2 text-sm text-[#35443a]">{p.summary}</p>
                      {p.completeness && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(
                            [
                              ['Summary', p.completeness.hasSummary],
                              ['Description', p.completeness.hasDescription],
                              ['Target', p.completeness.hasTargetAmount],
                              ['Gallery', p.completeness.hasGallery],
                              ['Documents', p.completeness.hasDocuments],
                              ['Contacts', p.completeness.hasContacts],
                            ] as const
                          ).map(([label, ok]) => (
                            <Badge key={label} tone={ok ? 'emerald' : 'neutral'}>
                              {ok ? '✓' : '○'} {label}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openProjectDetail(p.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setRejectTarget(p);
                          setRejectReason('');
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => {
                          setApproveTarget(p);
                          setApproveNote('');
                          setAnnounceEveryone(true);
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Global
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {isPlatformAdmin && (
              <>
                <Select
                  aria-label="Filter by church"
                  value={filterChurchId}
                  onChange={(e) => setFilterChurchId(e.target.value)}
                >
                  <option value="">All Churches</option>
                  {churches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by region"
                  value={filterRegionId}
                  onChange={(e) => setFilterRegionId(e.target.value)}
                >
                  <option value="">All Regions</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </>
            )}
            <Select
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All Visibility Statuses</option>
              <option value="DRAFT">DRAFT</option>
              <option value="LOCAL">LOCAL</option>
              <option value="PENDING_REVIEW">PENDING_REVIEW</option>
              <option value="APPROVED_GLOBAL">APPROVED_GLOBAL</option>
              <option value="REJECTED">REJECTED</option>
              <option value="UNPUBLISHED">UNPUBLISHED</option>
            </Select>
            <Input
              aria-label="Filter by category"
              placeholder="Filter category (Building, Water...)"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            />
          </div>

          {loading ? (
            <LoadingRows count={5} />
          ) : projects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="h-6 w-6" />}
              title="No projects found"
              description="Create a new church project to start tracking financials, gallery photos, documents, updates, and contact persons."
              action={
                <Button variant="primary" onClick={openCreateBuilder}>
                  <Plus className="h-4 w-4" />
                  New Project
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#e4dfd3]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Church</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Progress / Funding</th>
                    <th className="px-4 py-3 text-right">Workflow &amp; Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece7dc] bg-white">
                  {projects.map((p) => (
                    <tr key={p.id} className="align-top hover:bg-[#faf7f0] transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#16241b]">{p.title}</div>
                        <div className="mt-0.5 line-clamp-2 max-w-sm text-xs text-[#5d6b60]">
                          {p.summary}
                        </div>
                        {p.status === 'REJECTED' && p.reviewNote && (
                          <div className="mt-1 rounded bg-[#fdeceb] px-2 py-1 text-[11px] text-[#9c261d]">
                            Rejected: {p.reviewNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#46534a]">
                        <div>{p.church?.name || 'Church'}</div>
                        <div className="text-[#707d73]">{p.category}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                          <Badge tone={statusTone(p.progressStatus)}>
                            {p.progressStatus}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-[#0a542d]">
                          {formatMoney(p.currency, p.amountRaised)} /{' '}
                          {formatMoney(p.currency, p.targetAmount)}
                        </div>
                        <div className="mt-1.5 h-2 w-36 overflow-hidden rounded-full bg-[#e7f1eb]">
                          <div
                            className="h-full bg-[#0a542d]"
                            style={{
                              width: `${Math.min(100, Math.max(0, p.progressPercent))}%`,
                            }}
                          />
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#5d6b60]">
                          {p.progressPercent.toFixed(1)}%
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openProjectDetail(p.id)}
                          >
                            Manage
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditBuilder(p)}
                          >
                            Edit
                          </Button>
                          {(p.status === 'DRAFT' ||
                            p.status === 'REJECTED' ||
                            p.status === 'UNPUBLISHED') && (
                            <Button
                              size="sm"
                              variant="emerald"
                              onClick={() => {
                                setPublishLocalTarget(p);
                                setAnnounceChurch(true);
                              }}
                            >
                              Publish Local
                            </Button>
                          )}
                          {(p.status === 'DRAFT' ||
                            p.status === 'LOCAL' ||
                            p.status === 'REJECTED') && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleSubmitGlobal(p)}
                            >
                              <Send className="h-3.5 w-3.5" />
                              Submit Global
                            </Button>
                          )}
                          {p.status === 'PENDING_REVIEW' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleWithdrawSubmission(p)}
                            >
                              Withdraw
                            </Button>
                          )}
                          {isPlatformAdmin && p.status === 'APPROVED_GLOBAL' && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleUnpublish(p)}
                            >
                              Unpublish
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={editingProject ? `Edit Project: ${editingProject.title}` : 'Create Church Project'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          {editingProject?.status === 'APPROVED_GLOBAL' && !isPlatformAdmin && (
            <div className="rounded-lg border border-[#e5a435] bg-[#fff4de] px-3 py-2 text-xs text-[#9b5f0d]">
              Editing material fields (title, summary, description, target, gallery, or documents) on an Approved Global project returns it to Central Review until re-approved.
            </div>
          )}
          {!editingProject && churches.length > 0 && (
            <div>
              <FieldLabel>Owning Church</FieldLabel>
              <Select
                value={projChurchId}
                onChange={(e) => setProjChurchId(e.target.value)}
                disabled={!isPlatformAdmin && ownChurchIds.length <= 1}
              >
                {(isPlatformAdmin
                  ? churches
                  : churches.filter((c) => ownChurchIds.includes(c.id))
                ).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.state})
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <FieldLabel required>Project Title</FieldLabel>
            <Input
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              placeholder="e.g. Sanctuary Roof Reconstruction"
              required
            />
          </div>
          <div>
            <FieldLabel required>Short Summary (max 200)</FieldLabel>
            <Input
              maxLength={200}
              value={projSummary}
              onChange={(e) => setProjSummary(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel required>Full Description</FieldLabel>
            <Textarea
              rows={4}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Category</FieldLabel>
              <Input
                value={projCategory}
                onChange={(e) => setProjCategory(e.target.value)}
                placeholder="Building, Water, Education..."
                required
              />
            </div>
            <div>
              <FieldLabel required>Location</FieldLabel>
              <Input
                value={projLocation}
                onChange={(e) => setProjLocation(e.target.value)}
                placeholder="e.g. Mkar, Gboko"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel>Currency</FieldLabel>
              <Input
                value={projCurrency}
                onChange={(e) => setProjCurrency(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel required>Target Amount</FieldLabel>
              <Input
                type="number"
                min={1}
                value={projTarget}
                onChange={(e) => setProjTarget(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel>Progress Status</FieldLabel>
              <Select
                value={projProgressStatus}
                onChange={(e) =>
                  setProjProgressStatus(e.target.value as ProjectProgressStatus)
                }
              >
                <option value="PLANNED">PLANNED</option>
                <option value="ONGOING">ONGOING</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="ON_HOLD">ON_HOLD</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBuilderOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingProject}>
              {editingProject ? 'Save Project' : 'Save Draft'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Publish Local Confirmation Modal */}
      <Modal
        open={Boolean(publishLocalTarget)}
        onClose={() => setPublishLocalTarget(null)}
        title={`Publish Locally: ${publishLocalTarget?.title || ''}`}
      >
        <div className="space-y-4 text-sm">
          <p className="text-[#46534a]">
            Publishing locally makes this project immediately visible to all members of the owning church under their <strong>My Church</strong> tab.
          </p>
          <label className="flex items-center gap-2 font-medium text-[#16241b]">
            <input
              type="checkbox"
              checked={announceChurch}
              onChange={(e) => setAnnounceChurch(e.target.checked)}
            />
            Announce to my church (auto-creates a church-scoped project alert)
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPublishLocalTarget(null)}>
              Cancel
            </Button>
            <Button variant="emerald" onClick={handlePublishLocal}>
              Publish Locally
            </Button>
          </div>
        </div>
      </Modal>

      {/* Approve Global Modal */}
      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title={`Approve Global Project: ${approveTarget?.title || ''}`}
      >
        <div className="space-y-4 text-sm">
          <div>
            <FieldLabel>Approval Note (optional)</FieldLabel>
            <Input
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              placeholder="Approved for denomination-wide visibility"
            />
          </div>
          <label className="flex items-center gap-2 font-medium text-[#16241b]">
            <input
              type="checkbox"
              checked={announceEveryone}
              onChange={(e) => setAnnounceEveryone(e.target.checked)}
            />
            <Globe className="h-4 w-4 text-[#0a542d]" />
            Announce to everyone (auto-creates a global project alert)
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setApproveTarget(null)}>
              Cancel
            </Button>
            <Button variant="emerald" onClick={handleApprove}>
              Approve for Global Visibility
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Project: ${rejectTarget?.title || ''}`}
      >
        <div className="space-y-4 text-sm">
          <div>
            <FieldLabel required>Rejection / Requested Changes Reason</FieldLabel>
            <Textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain what needs to be updated before re-submission..."
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleReject}>
              Reject & Notify Admin
            </Button>
          </div>
        </div>
      </Modal>

      {/* Comprehensive Project Sub-Resource Manager Modal */}
      <Modal
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        title={detailProject ? `${detailProject.title} — Management` : 'Project'}
        maxWidth="max-w-4xl"
      >
        {detailProject && (
          <div>
            <div className="mb-4 flex flex-wrap gap-1.5 border-b border-[#e5dfd2] pb-2">
              {(
                [
                  ['overview', 'Overview', FolderKanban],
                  ['financials', 'Financials', Coins],
                  ['gallery', `Gallery (${detailProject.media?.length ?? 0}/30)`, Upload],
                  ['documents', `Documents (${detailProject.documents?.length ?? 0})`, FileText],
                  ['updates', `Updates (${detailProject.updates?.length ?? 0})`, MessageSquarePlus],
                  ['contacts', `Contacts (${detailProject.contacts?.length ?? 0})`, Users],
                  ['audit', 'Audit Trail', History],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDetailTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    detailTab === key
                      ? 'bg-[#0a542d] text-white'
                      : 'bg-[#f6f1e6] text-[#46534a]'
                  }`}
                >
                  <Icon className="mr-1 inline h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {detailTab === 'overview' && (
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={statusTone(detailProject.status)}>
                    {detailProject.status}
                  </Badge>
                  <Badge tone={statusTone(detailProject.progressStatus)}>
                    {detailProject.progressStatus}
                  </Badge>
                  <Badge tone="neutral">{detailProject.category}</Badge>
                </div>
                <p className="font-medium text-[#16241b]">{detailProject.summary}</p>
                <p className="whitespace-pre-wrap text-[#46534a]">
                  {detailProject.description}
                </p>
                <div className="rounded-lg bg-[#f8f5ec] p-3 text-xs text-[#5d6b60]">
                  <div>Church: {detailProject.church?.name}</div>
                  <div>Location: {detailProject.locationText}</div>
                  <div>
                    Funding: {formatMoney(detailProject.currency, detailProject.amountRaised)} /{' '}
                    {formatMoney(detailProject.currency, detailProject.targetAmount)} (
                    {detailProject.progressPercent.toFixed(1)}%)
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'financials' && (
              <div className="space-y-5 text-sm">
                <form
                  onSubmit={handleRecordContribution}
                  className="rounded-xl border border-[#dad3c4] bg-[#faf8f3] p-4"
                >
                  <h4 className="mb-3 font-bold text-[#16241b]">
                    Record Manual Contribution (Phase 1)
                  </h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <Input
                      type="number"
                      min={1}
                      placeholder={`Amount (${detailProject.currency})`}
                      value={contribAmount}
                      onChange={(e) => setContribAmount(e.target.value)}
                      required
                    />
                    <Select
                      value={contribMethod}
                      onChange={(e) => setContribMethod(e.target.value)}
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Pledge">Pledge</option>
                    </Select>
                    <Input
                      placeholder="Donor name (optional)"
                      value={contribDonor}
                      onChange={(e) => setContribDonor(e.target.value)}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-[#46534a]">
                      <input
                        type="checkbox"
                        checked={contribConsent}
                        onChange={(e) => setContribConsent(e.target.checked)}
                      />
                      Donor consented to show name publicly
                    </label>
                    <Button type="submit" size="sm" variant="primary">
                      Record Contribution
                    </Button>
                  </div>
                </form>

                <div className="space-y-2">
                  <h4 className="font-bold text-[#16241b]">Recorded Contributions</h4>
                  {(detailProject.contributions ?? []).length === 0 ? (
                    <p className="text-xs text-[#5d6b60]">No contributions recorded yet.</p>
                  ) : (
                    detailProject.contributions!.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-lg border border-[#e5dfd2] px-3 py-2 text-xs"
                      >
                        <div>
                          <strong>{formatMoney(detailProject.currency, c.amount)}</strong> •{' '}
                          {c.method} • {c.donorName || 'Anonymous'} (
                          {c.donorConsent ? 'Public name OK' : 'Hidden'})
                        </div>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            await api.delete(
                              `/admin/projects/${detailProject.id}/contributions/${c.id}`,
                            );
                            await refreshDetail();
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddBudget}
                  className="rounded-xl border border-[#dad3c4] bg-white p-4"
                >
                  <h4 className="mb-3 font-bold text-[#16241b]">Add Budget Item</h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <Input
                      placeholder="Line item label"
                      value={budgetLabel}
                      onChange={(e) => setBudgetLabel(e.target.value)}
                      required
                    />
                    <Input
                      type="number"
                      placeholder="Planned amount"
                      value={budgetPlanned}
                      onChange={(e) => setBudgetPlanned(e.target.value)}
                      required
                    />
                    <Input
                      type="number"
                      placeholder="Spent amount"
                      value={budgetSpent}
                      onChange={(e) => setBudgetSpent(e.target.value)}
                    />
                    <Button type="submit" size="sm" variant="secondary">
                      Add Item
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {detailTab === 'gallery' && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-[#dad3c4] p-4">
                    <FieldLabel>Upload Image (JPG/PNG, max 5 MB)</FieldLabel>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                      onChange={handleUploadImageFile}
                      className="text-xs"
                    />
                  </div>
                  <form
                    onSubmit={handleAddVideo}
                    className="space-y-2 rounded-xl border border-[#dad3c4] p-4"
                  >
                    <FieldLabel>Attach Video Link (YouTube/Vimeo)</FieldLabel>
                    <Input
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=..."
                    />
                    <Input
                      value={videoCaption}
                      onChange={(e) => setVideoCaption(e.target.value)}
                      placeholder="Caption (optional)"
                    />
                    <Button type="submit" size="sm" variant="secondary">
                      Attach Video
                    </Button>
                  </form>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {(detailProject.media ?? []).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-[#e5dfd2] p-2 text-xs"
                    >
                      <div className="font-semibold">
                        {m.type} {m.isCover ? '(Cover)' : ''}
                      </div>
                      <div className="truncate text-[#5d6b60]">{m.url}</div>
                      <Button
                        size="sm"
                        variant="danger"
                        className="mt-2"
                        onClick={async () => {
                          await api.delete(
                            `/admin/projects/${detailProject.id}/media/${m.id}`,
                          );
                          await refreshDetail();
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detailTab === 'documents' && (
              <div className="space-y-4 text-sm">
                <div className="rounded-xl border border-[#dad3c4] p-4">
                  <h4 className="mb-3 font-bold">
                    Upload Project Document (PDF, DOCX, XLSX, JPG, PNG; max 10 MB)
                  </h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <Input
                      placeholder="Document title"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                    />
                    <Select
                      value={docVisibility}
                      onChange={(e) =>
                        setDocVisibility(e.target.value as ProjectDocumentVisibility)
                      }
                    >
                      <option value="ADMINS_ONLY">ADMINS_ONLY</option>
                      <option value="CHURCH">CHURCH (Owning Church)</option>
                      <option value="PUBLIC">PUBLIC (when Approved Global)</option>
                    </Select>
                    <input
                      type="file"
                      accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png"
                      onChange={handleUploadDocumentFile}
                      className="text-xs"
                    />
                  </div>
                </div>
                {(detailProject.documents ?? []).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-lg border border-[#e5dfd2] px-3 py-2 text-xs"
                  >
                    <div>
                      <strong>{d.title}</strong> • {d.fileType} •{' '}
                      {Math.round(d.sizeBytes / 1024)} KB • {d.visibility}
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        await api.delete(
                          `/admin/projects/${detailProject.id}/documents/${d.id}`,
                        );
                        await refreshDetail();
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'updates' && (
              <div className="space-y-4 text-sm">
                <form
                  onSubmit={handlePostUpdate}
                  className="space-y-3 rounded-xl border border-[#dad3c4] p-4"
                >
                  <h4 className="font-bold">
                    Post Timeline Update (Non-Material — preserves Approved Global)
                  </h4>
                  <Input
                    placeholder="Update headline"
                    value={updTitle}
                    onChange={(e) => setUpdTitle(e.target.value)}
                    required
                  />
                  <Textarea
                    rows={3}
                    placeholder="Progress details..."
                    value={updBody}
                    onChange={(e) => setUpdBody(e.target.value)}
                    required
                  />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={updBroadcast}
                        onChange={(e) => setUpdBroadcast(e.target.checked)}
                      />
                      Broadcast a project alert to the visible audience
                    </label>
                    <Button type="submit" size="sm" variant="primary">
                      Post Update
                    </Button>
                  </div>
                </form>
                {(detailProject.updates ?? []).map((u) => (
                  <div key={u.id} className="rounded-lg border border-[#e5dfd2] p-3 text-xs">
                    <div className="font-bold text-[#16241b]">{u.title}</div>
                    <p className="mt-1 text-[#46534a]">{u.body}</p>
                    <div className="mt-1 text-[#707d73]">
                      {formatDateTime(u.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'contacts' && (
              <div className="space-y-4 text-sm">
                <form
                  onSubmit={handleAddContact}
                  className="space-y-3 rounded-xl border border-[#dad3c4] p-4"
                >
                  <h4 className="font-bold">
                    Assign Contact Person (Existing Member — Consent Gated)
                  </h4>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <Select
                      value={contactUserId}
                      onChange={(e) => setContactUserId(e.target.value)}
                    >
                      {churchMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </Select>
                    <Input
                      placeholder="Role Label"
                      value={contactRoleLabel}
                      onChange={(e) => setContactRoleLabel(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-4 text-xs">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={contactShowPhone}
                          onChange={(e) => setContactShowPhone(e.target.checked)}
                        />
                        Member consented to show phone
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={contactShowEmail}
                          onChange={(e) => setContactShowEmail(e.target.checked)}
                        />
                        Member consented to show email
                      </label>
                    </div>
                    <Button type="submit" size="sm" variant="primary">
                      Add Contact
                    </Button>
                  </div>
                </form>

                {(detailProject.contacts ?? []).map((ct) => (
                  <div
                    key={ct.id}
                    className="flex items-center justify-between rounded-lg border border-[#e5dfd2] px-3 py-2 text-xs"
                  >
                    <div>
                      <strong>{ct.member?.fullName || ct.userId}</strong> ({ct.roleLabel}) •
                      Phone: {ct.showPhone ? ct.phone || 'Consented' : 'Hidden'} • Email:{' '}
                      {ct.showEmail ? ct.email || 'Consented' : 'Hidden'}
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        await api.delete(
                          `/admin/projects/${detailProject.id}/contacts/${ct.id}`,
                        );
                        await refreshDetail();
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'audit' && (
              <div className="space-y-2 text-xs">
                {(detailProject.statusLogs ?? []).length === 0 ? (
                  <p className="text-[#5d6b60]">No status transitions recorded.</p>
                ) : (
                  detailProject.statusLogs!.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-[#e5dfd2] px-3 py-2"
                    >
                      <div className="font-semibold text-[#16241b]">
                        {log.fromStatus ?? 'NEW'} → {log.toStatus}
                      </div>
                      <div className="text-[#5d6b60]">
                        {log.reason || 'Transition recorded'} •{' '}
                        {log.actor?.fullName || 'Admin'} • {formatDateTime(log.at)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
