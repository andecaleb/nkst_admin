'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Plus,
  RefreshCw,
  Search,
  Eye,
  Pencil,
  CheckCircle2,
  XCircle,
  MessageSquareWarning,
  Globe,
  Archive,
  ChevronLeft,
  ChevronRight,
  Building2,
  Send,
  Ban,
  Save,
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
import { formatDate, formatEnumLabel, formatShortenedPosterName } from '@/lib/format';
import { NIGERIA_STATES, NIGERIA_STATES_LGAS } from '@/lib/nigeria-locations';
import type {
  ChurchRecord,
  EmploymentType,
  IndustryRecord,
  JobApplicationMethodRecord,
  JobApplicationMethodType,
  JobAudience,
  JobListingRecord,
  JobListingStatus,
  JobListingType,
  MemberProfile,
  PaginationMeta,
  SkillRecord,
} from '@/types/api';

const STATUS_LABEL: Record<JobListingStatus, string> = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Review',
  NEEDS_INFORMATION: 'Needs Info',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  ARCHIVED: 'Archived',
  WITHDRAWN: 'Withdrawn',
};

const METHOD_OPTIONS: Array<{ type: JobApplicationMethodType; label: string }> = [
  { type: 'ONLINE_PORTAL', label: 'Online Application Portal / Website' },
  { type: 'APPLICATION_EMAIL', label: 'Application Email' },
  { type: 'PHYSICAL_SUBMISSION', label: 'Physical Submission' },
  { type: 'TELEPHONE', label: 'Telephone Application' },
  { type: 'OTHER_INSTRUCTIONS', label: 'Other Instructions' },
];

type MethodStateMap = Partial<Record<JobApplicationMethodType, JobApplicationMethodRecord>>;

const EMPTY_FORM = {
  title: '',
  organization: '',
  industryId: '',
  description: '',
  qualifications: '',
  employmentType: '' as EmploymentType | '',
  state: '',
  lga: '',
  streetAddress: '',
  deadline: '',
  hasContactPerson: false,
  contactName: '',
  contactPosition: '',
  contactOrganization: '',
  contactPhone: '',
  contactEmail: '',
  audience: 'CHURCH_ONLY' as JobAudience,
  churchId: '',
  publishImmediately: true,
  skillIds: [] as string[],
};

export default function JobsVacanciesPage() {
  const { isHqAdmin, isChurchAdmin, can, administeredChurchIds, scopedChurchId } = useAuth();
  const toast = useToast();

  const canReview = isHqAdmin || isChurchAdmin || can('jobs.review') || can('branch.super_admin');
  const canManage = isHqAdmin || isChurchAdmin || can('jobs.manage') || can('branch.super_admin');

  const [jobs, setJobs] = useState<JobListingRecord[]>([]);
  const [industries, setIndustries] = useState<IndustryRecord[]>([]);
  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [meta, setMeta] = useState<Partial<PaginationMeta>>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filters & Sorting
  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');
  const [listingTypeFilter, setListingTypeFilter] = useState<JobListingType | ''>('');
  const [audienceFilter, setAudienceFilter] = useState<JobAudience | ''>('');
  const [statusFilter, setStatusFilter] = useState<JobListingStatus | ''>('');
  const [deadlineFilter, setDeadlineFilter] = useState<
    '' | 'active' | 'closing_today' | 'closing_soon' | 'open_until_filled' | 'expired'
  >('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'deadline'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modals
  const [detailJob, setDetailJob] = useState<JobListingRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobListingRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [methodsMap, setMethodsMap] = useState<MethodStateMap>({});
  const [saving, setSaving] = useState(false);

  const [reviewModal, setReviewModal] = useState<{
    job: JobListingRecord;
    action: 'REJECT' | 'REQUEST_INFORMATION';
  } | null>(null);

  const [publishTarget, setPublishTarget] = useState<JobListingRecord | null>(null);
  const [publishAudience, setPublishAudience] = useState<JobAudience>('CHURCH_ONLY');
  const [publishChurchId, setPublishChurchId] = useState('');
  const [publishing, setPublishing] = useState(false);

  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [loadingPoster, setLoadingPoster] = useState(false);
  const [posterDetail, setPosterDetail] = useState<MemberProfile | null>(null);

  const openPosterModal = async (memberId: string) => {
    setPosterModalOpen(true);
    setLoadingPoster(true);
    setPosterDetail(null);
    try {
      const res = await api.get<{ profile?: MemberProfile } | MemberProfile>(
        `/members/${memberId}`,
      );
      const raw = res.data;
      const profile =
        raw && typeof raw === 'object' && 'profile' in raw && raw.profile
          ? raw.profile
          : (raw as MemberProfile);
      setPosterDetail(profile);
    } catch (err) {
      setPosterModalOpen(false);
      toast.error(
        'Failed to load member details',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoadingPoster(false);
    }
  };

  const loadLookups = useCallback(async () => {
    try {
      const [indRes, skillRes, churchRes] = await Promise.all([
        api.get<IndustryRecord[]>('/classifications/industries'),
        api.get<SkillRecord[]>('/classifications/skills'),
        isHqAdmin
          ? api.get<ChurchRecord[]>('/churches', { page: 1, limit: 100 })
          : Promise.resolve({ data: [] as ChurchRecord[] }),
      ]);
      setIndustries(Array.isArray(indRes.data) ? indRes.data : []);
      setSkills(Array.isArray(skillRes.data) ? skillRes.data : []);
      setChurches(Array.isArray(churchRes.data) ? churchRes.data : []);
    } catch {
      // Non-blocking
    }
  }, [isHqAdmin]);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<JobListingRecord[]>('/jobs/admin', {
        search: search.trim() || undefined,
        industryId: industryFilter || undefined,
        listingType: listingTypeFilter || undefined,
        audience: audienceFilter || undefined,
        status: statusFilter || undefined,
        deadlineFilter: deadlineFilter || undefined,
        churchId: isHqAdmin ? undefined : scopedChurchId,
        sortBy,
        sortOrder,
        page,
        limit: 20,
      });
      setJobs(Array.isArray(res.data) ? res.data : []);
      setMeta(res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
      setSelectedIds([]);
    } catch (err) {
      toast.error(
        'Failed to load job listings',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [
    search,
    industryFilter,
    listingTypeFilter,
    audienceFilter,
    statusFilter,
    deadlineFilter,
    isHqAdmin,
    scopedChurchId,
    sortBy,
    sortOrder,
    page,
    toast,
  ]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const openCreateModal = () => {
    setEditingJob(null);
    setForm({
      ...EMPTY_FORM,
      industryId: industries[0]?.id || '',
      churchId: isHqAdmin ? churches[0]?.id || '' : scopedChurchId || administeredChurchIds[0] || '',
      audience: 'CHURCH_ONLY',
      publishImmediately: true,
    });
    setMethodsMap({});
    setFormOpen(true);
  };

  const openEditModal = (job: JobListingRecord) => {
    setEditingJob(job);
    setForm({
      title: job.title,
      organization: job.organization,
      industryId: job.industryId,
      description: job.description,
      qualifications: job.qualifications || '',
      employmentType: job.employmentType || '',
      state: job.state || '',
      lga: job.lga || '',
      streetAddress: job.streetAddress || '',
      deadline: job.deadline ? job.deadline.slice(0, 10) : '',
      hasContactPerson: Boolean(job.hasContactPerson && job.contactName),
      contactName: job.contactName || '',
      contactPosition: job.contactPosition || '',
      contactOrganization: job.contactOrganization || '',
      contactPhone: job.contactPhone || '',
      contactEmail: job.contactEmail || '',
      audience: job.audience,
      churchId: job.churchId || scopedChurchId || administeredChurchIds[0] || '',
      publishImmediately: job.status === 'PUBLISHED',
      skillIds: (job.requiredSkills || []).map((s) => s.id),
    });
    const mMap: MethodStateMap = {};
    (job.applicationMethods || []).forEach((m) => {
      mMap[m.methodType] = { ...m };
    });
    setMethodsMap(mMap);
    setFormOpen(true);
  };

  const toggleSkillInForm = (skillId: string) => {
    setForm((prev) => ({
      ...prev,
      skillIds: prev.skillIds.includes(skillId)
        ? prev.skillIds.filter((id) => id !== skillId)
        : [...prev.skillIds, skillId],
    }));
  };

  const toggleApplicationMethod = (type: JobApplicationMethodType) => {
    setMethodsMap((prev) => {
      const next = { ...prev };
      if (next[type]) {
        delete next[type];
      } else {
        next[type] = { methodType: type };
      }
      return next;
    });
  };

  const updateMethodField = (
    type: JobApplicationMethodType,
    patch: Partial<JobApplicationMethodRecord>,
  ) => {
    setMethodsMap((prev) => ({
      ...prev,
      [type]: {
        methodType: type,
        ...(prev[type] || {}),
        ...patch,
      },
    }));
  };

  const submitVacancy = async (saveAsDraft: boolean) => {
    if (!form.title.trim() || !form.organization.trim() || !form.industryId) {
      toast.error('Job Title, Organization, and Industry are required.');
      return;
    }

    if (!saveAsDraft && !form.description.trim()) {
      toast.error('Job Description is required before publishing.');
      return;
    }

    if (form.lga && !form.state) {
      toast.error('Please select a State before selecting a Local Government Area.');
      return;
    }

    if (form.hasContactPerson) {
      if (
        !form.contactName.trim() ||
        !form.contactPosition.trim() ||
        !form.contactOrganization.trim() ||
        !form.contactPhone.trim() ||
        !form.contactEmail.trim()
      ) {
        toast.error('Please complete all designated contact person fields or uncheck the option.');
        return;
      }
    }

    const applicationMethods = Object.values(methodsMap).filter(Boolean) as JobApplicationMethodRecord[];
    if (!saveAsDraft && applicationMethods.length === 0) {
      toast.error('Please select at least one Application Method so candidates know how to apply.');
      return;
    }

    for (const m of applicationMethods) {
      if (m.methodType === 'ONLINE_PORTAL' && !m.applicationUrl?.trim()) {
        toast.error('Please enter the Application URL for Online Application Portal.');
        return;
      }
      if (m.methodType === 'APPLICATION_EMAIL' && !m.applicationEmail?.trim()) {
        toast.error('Please enter the Application Email Address.');
        return;
      }
      if (m.methodType === 'TELEPHONE' && !m.applicationPhone?.trim()) {
        toast.error('Please enter the Application Phone Number.');
        return;
      }
      if (
        m.methodType === 'PHYSICAL_SUBMISSION' &&
        !m.submissionAddress?.trim() &&
        !m.instructions?.trim()
      ) {
        toast.error('Please provide a Submission Address or instructions for Physical Submission.');
        return;
      }
      if (m.methodType === 'OTHER_INSTRUCTIONS' && !m.instructions?.trim()) {
        toast.error('Please provide Additional Application Instructions.');
        return;
      }
    }

    const deadlineIso = form.deadline ? `${form.deadline}T23:59:59.000Z` : null;
    const payload = {
      title: form.title.trim(),
      organization: form.organization.trim(),
      industryId: form.industryId,
      description: form.description.trim(),
      qualifications: form.qualifications.trim() || undefined,
      employmentType: form.employmentType || undefined,
      state: form.state || undefined,
      lga: form.lga || undefined,
      streetAddress: form.streetAddress.trim() || undefined,
      deadline: deadlineIso,
      hasContactPerson: form.hasContactPerson,
      contactName: form.hasContactPerson ? form.contactName.trim() : null,
      contactPosition: form.hasContactPerson ? form.contactPosition.trim() : null,
      contactOrganization: form.hasContactPerson ? form.contactOrganization.trim() : null,
      contactPhone: form.hasContactPerson ? form.contactPhone.trim() : null,
      contactEmail: form.hasContactPerson ? form.contactEmail.trim() : null,
      audience: form.audience,
      churchId: form.churchId || scopedChurchId || administeredChurchIds[0] || undefined,
      skillIds: form.skillIds,
      applicationMethods: applicationMethods.map((m) => ({
        methodType: m.methodType,
        applicationUrl: m.applicationUrl?.trim() || undefined,
        applicationEmail: m.applicationEmail?.trim() || undefined,
        applicationPhone: m.applicationPhone?.trim() || undefined,
        submissionAddress: m.submissionAddress?.trim() || undefined,
        instructions: m.instructions?.trim() || undefined,
      })),
    };

    setSaving(true);
    try {
      if (editingJob) {
        await api.patch(`/jobs/${editingJob.id}`, payload);
        toast.success('Job listing updated');
      } else {
        await api.post('/jobs/admin', {
          ...payload,
          saveAsDraft,
          publishImmediately: !saveAsDraft && form.publishImmediately,
        });
        toast.success(
          saveAsDraft
            ? 'Vacancy saved as draft'
            : form.publishImmediately
              ? 'Vacancy created and published'
              : 'Vacancy created as approved',
        );
      }
      setFormOpen(false);
      await loadJobs();
    } catch (err) {
      toast.error(
        'Failed to save job listing',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVacancy(false);
  };

  const handleApprove = async (job: JobListingRecord, publishImmediately = false) => {
    try {
      await api.patch(`/jobs/${job.id}/review`, {
        action: 'APPROVE',
        publishImmediately,
      });
      toast.success(
        publishImmediately ? 'Job approved & published' : 'Job approved',
      );
      setDetailJob(null);
      await loadJobs();
    } catch (err) {
      toast.error('Approval failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const handleReviewReasonSubmit = async (reason: string) => {
    if (!reviewModal) return;
    try {
      await api.patch(`/jobs/${reviewModal.job.id}/review`, {
        action: reviewModal.action,
        reviewNotes: reason,
      });
      toast.success(
        reviewModal.action === 'REJECT'
          ? 'Job rejected and submitter notified'
          : 'Additional information requested',
      );
      setDetailJob(null);
      await loadJobs();
    } catch (err) {
      toast.error('Review action failed', err instanceof ApiError ? err.message : undefined);
      throw err;
    }
  };

  const openPublishModal = (job: JobListingRecord) => {
    setPublishTarget(job);
    setPublishAudience(job.audience);
    setPublishChurchId(job.churchId || scopedChurchId || administeredChurchIds[0] || '');
  };

  const handleConfirmPublish = async () => {
    if (!publishTarget) return;
    setPublishing(true);
    try {
      await api.patch(`/jobs/${publishTarget.id}/publish`, {
        audience: publishAudience,
        churchId: publishChurchId || publishTarget.churchId || undefined,
      });
      toast.success('Job listing published');
      setPublishTarget(null);
      setDetailJob(null);
      await loadJobs();
    } catch (err) {
      toast.error('Publish failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setPublishing(false);
    }
  };

  const handleArchive = async (job: JobListingRecord) => {
    try {
      await api.patch(`/jobs/${job.id}/archive`);
      toast.success('Job listing archived');
      setDetailJob(null);
      await loadJobs();
    } catch (err) {
      toast.error('Archive failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const handleWithdraw = async (job: JobListingRecord) => {
    try {
      await api.patch(`/jobs/${job.id}/withdraw`);
      toast.success('Job listing withdrawn');
      setDetailJob(null);
      await loadJobs();
    } catch (err) {
      toast.error('Withdraw failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const handleBulk = async (action: 'APPROVE' | 'REJECT' | 'PUBLISH' | 'ARCHIVE') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await api.post('/jobs/admin/bulk', {
        ids: selectedIds,
        action,
      });
      toast.success(`Bulk ${action.toLowerCase()} completed for ${selectedIds.length} listing(s).`);
      await loadJobs();
    } catch (err) {
      toast.error('Bulk action failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === jobs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(jobs.map((j) => j.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const availableLgas = form.state ? NIGERIA_STATES_LGAS[form.state] || [] : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs & Vacancies"
        description="Centralized NKST employment ecosystem for reviewing member-submitted job opportunities and publishing official church or community vacancies."
        badge={<Badge tone="gold">{meta.total ?? jobs.length} Listings</Badge>}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadJobs} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {canManage && (
              <Button variant="primary" size="sm" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                Create Vacancy
              </Button>
            )}
          </div>
        }
      />

      {/* Search, Filters & Sort */}
      <Card className="p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6c7870]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search job title or organization..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by industry"
            value={industryFilter}
            onChange={(e) => {
              setIndustryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Industries</option>
            {industries.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by listing type"
            value={listingTypeFilter}
            onChange={(e) => {
              setListingTypeFilter(e.target.value as JobListingType | '');
              setPage(1);
            }}
          >
            <option value="">All Listing Types</option>
            <option value="MEMBER_POSTING">Member Posting</option>
            <option value="ADMIN_VACANCY">Admin Vacancy</option>
          </Select>

          <Select
            aria-label="Filter by audience"
            value={audienceFilter}
            onChange={(e) => {
              setAudienceFilter(e.target.value as JobAudience | '');
              setPage(1);
            }}
          >
            <option value="">All Audiences</option>
            <option value="CHURCH_ONLY">Church Members Only</option>
            <option value="ENTIRE_NKST">NKST General</option>
          </Select>

          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as JobListingStatus | '');
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="NEEDS_INFORMATION">Needs Information</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
            <option value="REJECTED">Rejected</option>
            <option value="EXPIRED">Expired</option>
            <option value="WITHDRAWN">Withdrawn</option>
            <option value="ARCHIVED">Archived</option>
          </Select>

          <Select
            aria-label="Filter by deadline"
            value={deadlineFilter}
            onChange={(e) => {
              setDeadlineFilter(
                e.target.value as
                | ''
                | 'active'
                | 'closing_today'
                | 'closing_soon'
                | 'open_until_filled'
                | 'expired',
              );
              setPage(1);
            }}
          >
            <option value="">All Deadlines</option>
            <option value="active">Active (Not Expired)</option>
            <option value="open_until_filled">Open Until Filled</option>
            <option value="closing_today">Closing Today</option>
            <option value="closing_soon">Closing Within 7 Days</option>
            <option value="expired">Expired</option>
          </Select>

          <Select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'createdAt' | 'deadline')}
          >
            <option value="createdAt">Sort: Date Posted</option>
            <option value="deadline">Sort: Application Deadline</option>
          </Select>

          <Select
            aria-label="Sort order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
          >
            <option value="desc">Newest / Furthest First</option>
            <option value="asc">Oldest / Soonest First</option>
          </Select>
        </div>

        {selectedIds.length > 0 && (canReview || canManage) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d48a1f]/40 bg-[#fef6e6] px-3 py-2">
            <span className="text-xs font-semibold text-[#9b5f0d]">
              {selectedIds.length} listing(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {canReview && (
                <Button
                  size="sm"
                  variant="emerald"
                  disabled={bulkBusy}
                  onClick={() => handleBulk('APPROVE')}
                >
                  Approve
                </Button>
              )}
              {canManage && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={bulkBusy}
                  onClick={() => handleBulk('PUBLISH')}
                >
                  Publish
                </Button>
              )}
              {canReview && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={bulkBusy}
                  onClick={() => handleBulk('REJECT')}
                >
                  Reject
                </Button>
              )}
              {canManage && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={bulkBusy}
                  onClick={() => handleBulk('ARCHIVE')}
                >
                  Archive
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Unified Jobs DataTable */}
      {loading ? (
        <LoadingRows count={6} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No job listings found"
          description="Create a vacancy directly or wait for verified members to submit job opportunities."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                  <th className="px-3 py-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all jobs"
                      checked={jobs.length > 0 && selectedIds.length === jobs.length}
                      onChange={toggleSelectAll}
                      className="h-3.5 w-3.5 rounded border-[#d6cfc0]"
                    />
                  </th>
                  <th className="px-3 py-3">Job Title</th>
                  <th className="px-3 py-3">Organization</th>
                  <th className="px-3 py-3">Industry</th>
                  <th className="px-3 py-3">
                    <SortableDateHeader
                      label="Application Deadline"
                      active={sortBy === 'deadline'}
                      direction={sortOrder}
                      onToggle={() => {
                        if (sortBy === 'deadline') {
                          setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                        } else {
                          setSortBy('deadline');
                          setSortOrder('asc');
                        }
                        setPage(1);
                      }}
                    />
                  </th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Posted By</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece7dc]">
                {jobs.map((job) => {
                  const canApproveOrReject =
                    canReview &&
                    (job.status === 'PENDING_REVIEW' || job.status === 'NEEDS_INFORMATION');
                  const canPublish =
                    canManage &&
                    (job.status === 'APPROVED' ||
                      job.status === 'PENDING_REVIEW' ||
                      job.status === 'DRAFT') &&
                    !job.isExpired;

                  return (
                    <tr key={job.id} className="hover:bg-[#faf7f0] transition-colors">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${job.title}`}
                          checked={selectedIds.includes(job.id)}
                          onChange={() => toggleSelectOne(job.id)}
                          className="h-3.5 w-3.5 rounded border-[#d6cfc0]"
                        />
                      </td>

                      <td className="px-3 py-3 font-semibold text-[#16241b]">
                        <p>{job.title}</p>
                        <p className="text-[11px] font-normal text-[#56635a]">
                          {job.employmentType ? formatEnumLabel(job.employmentType) : 'Flexible'} ·{' '}
                          {job.location || 'Location flexible'}
                        </p>
                      </td>

                      <td className="px-3 py-3 text-[#16241b]">{job.organization}</td>

                      <td className="px-3 py-3">
                        <Badge tone="neutral">{job.industry?.name || '—'}</Badge>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap text-[#16241b]">
                        <p>{job.deadline ? formatDate(job.deadline) : 'Open Until Filled'}</p>
                        {job.deadline && (
                          <p className="text-[11px] text-[#56635a]">{job.deadlineLabel}</p>
                        )}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        <Badge tone={statusTone(job.status)}>
                          {STATUS_LABEL[job.status] || job.status}
                        </Badge>
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap">
                        {job.submittedBy ? (
                          <button
                            type="button"
                            onClick={() => openPosterModal(job.submittedBy!.id)}
                            title={job.submittedBy.fullName}
                            className="font-medium text-[#0a542d] underline decoration-[#0a542d]/40 underline-offset-2 hover:text-[#063b20] cursor-pointer"
                          >
                            {formatShortenedPosterName(job.submittedBy.fullName)}
                          </button>
                        ) : (
                          <span className="text-[#56635a]">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setDetailJob(job)}
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0a542d]" />
                            View
                          </Button>
                          {canManage && job.status !== 'ARCHIVED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditModal(job)}
                              title="Edit listing"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canApproveOrReject && (
                            <>
                              <Button
                                variant="emerald"
                                size="sm"
                                onClick={() => handleApprove(job)}
                                title="Approve"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setReviewModal({ job, action: 'REJECT' })}
                                title="Reject"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          {canPublish && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => openPublishModal(job)}
                              title="Publish"
                            >
                              <Globe className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canManage && job.status !== 'ARCHIVED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleArchive(job)}
                              title="Archive"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(meta.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-between border-t border-[#e4dfd3] bg-[#faf7f0] px-4 py-3 text-xs">
              <span className="text-[#56635a]">
                Page {meta.page ?? page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={(meta.page ?? page) <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={(meta.page ?? page) >= (meta.totalPages ?? 1)}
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

      {/* Detail & Review Modal */}
      <Modal
        open={Boolean(detailJob)}
        onClose={() => setDetailJob(null)}
        title="Job Opportunity Details"
        maxWidth="max-w-3xl"
      >
        {detailJob && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e4dfd3] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#16241b]">{detailJob.title}</h3>
                <p className="text-[#56635a]">
                  {detailJob.organization} · {detailJob.location || 'Location not specified'}
                  {detailJob.employmentType ? ` · ${formatEnumLabel(detailJob.employmentType)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={statusTone(detailJob.status)}>
                  {STATUS_LABEL[detailJob.status] || detailJob.status}
                </Badge>
                <Badge tone={detailJob.audience === 'ENTIRE_NKST' ? 'emerald' : 'neutral'}>
                  {detailJob.audience === 'ENTIRE_NKST' ? 'NKST General' : 'Church Members Only'}
                </Badge>
                <Badge tone={detailJob.isExpired ? 'danger' : 'gold'}>
                  {detailJob.deadlineLabel}
                </Badge>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[#56635a]">Industry</p>
                <p className="font-semibold text-[#16241b]">{detailJob.industry?.name}</p>
              </div>
              <div>
                <p className="text-[#56635a]">Application Deadline</p>
                <p className="font-semibold text-[#16241b]">
                  {detailJob.deadline ? formatDate(detailJob.deadline) : 'Open Until Filled'}
                </p>
              </div>
              <div>
                <p className="text-[#56635a]">Designated Contact Person</p>
                {detailJob.contactName ? (
                  <>
                    <p className="font-semibold text-[#16241b]">
                      {detailJob.contactName} ({detailJob.contactPosition})
                    </p>
                    <p className="text-[#56635a]">
                      {detailJob.contactOrganization} · {detailJob.contactPhone} ·{' '}
                      {detailJob.contactEmail}
                    </p>
                  </>
                ) : (
                  <p className="text-[#869189]">None designated</p>
                )}
              </div>
              <div>
                <p className="text-[#56635a]">Submitted By</p>
                <p className="font-semibold text-[#16241b]">
                  {detailJob.submittedBy?.fullName || 'Administrator'}
                </p>
                <p className="text-[#56635a]">
                  {detailJob.church?.name || 'HQ / Entire NKST'} ·{' '}
                  {formatDate(detailJob.createdAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-[#56635a] mb-1">Job Description</p>
              <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 whitespace-pre-wrap text-[#16241b]">
                {detailJob.description || '—'}
              </div>
            </div>

            {detailJob.qualifications && (
              <div>
                <p className="font-semibold text-[#56635a] mb-1">Required Qualifications</p>
                <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 whitespace-pre-wrap text-[#16241b]">
                  {detailJob.qualifications}
                </div>
              </div>
            )}

            {detailJob.requiredSkills.length > 0 && (
              <div>
                <p className="font-semibold text-[#56635a] mb-1">Required Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {detailJob.requiredSkills.map((sk) => (
                    <Badge key={sk.id} tone={sk.category === 'PROFESSIONAL' ? 'gold' : 'emerald'}>
                      {sk.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="font-semibold text-[#56635a] mb-1">Application Methods</p>
              {detailJob.applicationMethods && detailJob.applicationMethods.length > 0 ? (
                <div className="space-y-2">
                  {detailJob.applicationMethods.map((m, idx) => (
                    <div
                      key={m.id || `${m.methodType}-${idx}`}
                      className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-2.5"
                    >
                      <p className="font-semibold text-[#063b20]">
                        {formatEnumLabel(m.methodType)}
                      </p>
                      {m.applicationUrl && <p>Portal: {m.applicationUrl}</p>}
                      {m.applicationEmail && <p>Email: {m.applicationEmail}</p>}
                      {m.applicationPhone && <p>Phone: {m.applicationPhone}</p>}
                      {m.submissionAddress && <p>Address: {m.submissionAddress}</p>}
                      {m.instructions && <p className="whitespace-pre-wrap">{m.instructions}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 whitespace-pre-wrap text-[#16241b]">
                  {detailJob.applicationInstructions || '—'}
                </div>
              )}
            </div>

            {detailJob.reviewNotes && (
              <div className="rounded-lg border border-[#d48a1f]/40 bg-[#fef6e6] p-3">
                <p className="font-semibold text-[#9b5f0d]">Review Notes</p>
                <p className="mt-0.5 text-[#16241b]">{detailJob.reviewNotes}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4dfd3] pt-3">
              <div className="flex flex-wrap gap-2">
                {canManage && detailJob.status === 'PUBLISHED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleWithdraw(detailJob)}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Withdraw
                  </Button>
                )}
                {canManage && detailJob.status !== 'ARCHIVED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleArchive(detailJob)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Archive
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {canReview &&
                  (detailJob.status === 'PENDING_REVIEW' ||
                    detailJob.status === 'NEEDS_INFORMATION') && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setReviewModal({ job: detailJob, action: 'REQUEST_INFORMATION' })
                        }
                      >
                        <MessageSquareWarning className="h-3.5 w-3.5 text-[#a96910]" />
                        Request Info
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setReviewModal({ job: detailJob, action: 'REJECT' })}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                      <Button
                        variant="emerald"
                        size="sm"
                        onClick={() => handleApprove(detailJob, false)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                    </>
                  )}
                {canManage &&
                  (detailJob.status === 'APPROVED' ||
                    detailJob.status === 'PENDING_REVIEW' ||
                    detailJob.status === 'DRAFT') &&
                  !detailJob.isExpired && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openPublishModal(detailJob)}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Publish
                    </Button>
                  )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Vacancy Modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingJob ? 'Edit Job Listing' : 'Add Vacancy / Job'}
        description="Publish an official employment opportunity or save an incomplete draft."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveVacancy} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required>Job Title</FieldLabel>
              <Input
                aria-label="Job Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Secondary School Mathematics Teacher"
              />
            </div>
            <div>
              <FieldLabel required>Organization / Institution</FieldLabel>
              <Input
                aria-label="Organization"
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder="e.g. NKST Secondary School Mkar"
              />
            </div>
            <div>
              <FieldLabel required>Industry</FieldLabel>
              <Select
                aria-label="Industry"
                value={form.industryId}
                onChange={(e) => setForm({ ...form, industryId: e.target.value })}
              >
                <option value="">Select Industry...</option>
                {industries.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Employment Type (Optional)</FieldLabel>
              <Select
                aria-label="Employment Type"
                value={form.employmentType}
                onChange={(e) =>
                  setForm({ ...form, employmentType: e.target.value as EmploymentType | '' })
                }
              >
                <option value="">Not Specified</option>
                <option value="FULL_TIME">Full-Time</option>
                <option value="PART_TIME">Part-Time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="TEMPORARY">Temporary</option>
                <option value="VOLUNTEER">Volunteer</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required>Job Description</FieldLabel>
              <Textarea
                aria-label="Job Description"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Summarize responsibilities and role scope..."
                className="min-h-[88px] max-h-[180px] overflow-y-auto resize-y"
              />
            </div>
            <div>
              <FieldLabel>Required Qualifications (Optional)</FieldLabel>
              <Textarea
                aria-label="Required Qualifications"
                rows={3}
                value={form.qualifications}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                placeholder="Optional degrees, certifications, or experience..."
                className="min-h-[88px] max-h-[180px] overflow-y-auto resize-y"
              />
            </div>
          </div>

          {/* Nigerian Location Selection */}
          <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 space-y-3">
            <p className="text-xs font-semibold text-[#063b20]">Job Location (Optional)</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <FieldLabel>State</FieldLabel>
                <Select
                  aria-label="State"
                  value={form.state}
                  onChange={(e) =>
                    setForm({ ...form, state: e.target.value, lga: '' })
                  }
                >
                  <option value="">Select State...</option>
                  {NIGERIA_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Local Government Area</FieldLabel>
                <Select
                  aria-label="Local Government Area"
                  value={form.lga}
                  disabled={!form.state}
                  onChange={(e) => setForm({ ...form, lga: e.target.value })}
                >
                  <option value="">
                    {form.state ? 'Select LGA...' : 'Select State first'}
                  </option>
                  {availableLgas.map((lga) => (
                    <option key={lga} value={lga}>
                      {lga}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Street Address / Office Address</FieldLabel>
                <Input
                  aria-label="Street Address / Office Address"
                  value={form.streetAddress}
                  onChange={(e) => setForm({ ...form, streetAddress: e.target.value })}
                  placeholder="Optional street or office..."
                />
              </div>
            </div>
          </div>

          {/* Optional Deadline & Audience */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>Application Deadline (Optional)</FieldLabel>
              <Input
                aria-label="Application Deadline"
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Publication Audience</FieldLabel>
              <Select
                aria-label="Publication Audience"
                value={form.audience}
                onChange={(e) =>
                  setForm({ ...form, audience: e.target.value as JobAudience })
                }
              >
                <option value="CHURCH_ONLY">Church Members Only</option>
                <option value="ENTIRE_NKST">NKST General</option>
              </Select>
            </div>
          </div>

          {isHqAdmin && churches.length > 0 && (
            <div>
              <FieldLabel>Target Church / Branch</FieldLabel>
              <Select
                value={form.churchId}
                onChange={(e) => setForm({ ...form, churchId: e.target.value })}
              >
                {churches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {/* Required Skills */}
          <div>
            <FieldLabel>Required Professional &amp; Vocational Skills (Optional)</FieldLabel>
            <div className="mt-1 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-2.5">
              {skills.map((sk) => {
                const selected = form.skillIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkillInForm(sk.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${selected
                        ? 'border-[#0a542d] bg-[#0a542d] text-white'
                        : 'border-[#dad3c4] bg-white text-[#16241b]'
                      }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Contact Person */}
          <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#16241b] cursor-pointer">
              <input
                type="checkbox"
                checked={form.hasContactPerson}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm((prev) => ({
                    ...prev,
                    hasContactPerson: checked,
                    ...(checked
                      ? {}
                      : {
                        contactName: '',
                        contactPosition: '',
                        contactOrganization: '',
                        contactPhone: '',
                        contactEmail: '',
                      }),
                  }));
                }}
                className="h-4 w-4 rounded border-[#d6cfc0] text-[#0a542d]"
              />
              Does this vacancy have a designated contact person?
            </label>

            {form.hasContactPerson && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel required>Contact Person&apos;s Full Name</FieldLabel>
                  <Input
                    aria-label="Contact Person Name"
                    value={form.contactName}
                    onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  />
                </div>
                <div>
                  <FieldLabel required>Position / Designation</FieldLabel>
                  <Input
                    aria-label="Contact Position"
                    value={form.contactPosition}
                    onChange={(e) => setForm({ ...form, contactPosition: e.target.value })}
                  />
                </div>
                <div>
                  <FieldLabel required>Organization</FieldLabel>
                  <Input
                    aria-label="Contact Organization"
                    value={form.contactOrganization}
                    onChange={(e) =>
                      setForm({ ...form, contactOrganization: e.target.value })
                    }
                  />
                </div>
                <div>
                  <FieldLabel required>Phone Number</FieldLabel>
                  <Input
                    aria-label="Contact Phone"
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel required>Email Address</FieldLabel>
                  <Input
                    aria-label="Contact Email"
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Application Method (Independent of Contact Person) */}
          <div className="rounded-lg border border-[#e4dfd3] bg-[#faf7f0] p-3 space-y-3">
            <p className="text-xs font-semibold text-[#063b20]">
              Application Method (Required for Publication)
            </p>
            <div className="flex flex-wrap gap-3">
              {METHOD_OPTIONS.map((opt) => {
                const checked = Boolean(methodsMap[opt.type]);
                return (
                  <label
                    key={opt.type}
                    className="flex items-center gap-1.5 text-xs text-[#16241b] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleApplicationMethod(opt.type)}
                      className="h-3.5 w-3.5 rounded border-[#d6cfc0] text-[#0a542d]"
                    />
                    {opt.label}
                  </label>
                );
              })}
            </div>

            {methodsMap.ONLINE_PORTAL && (
              <div>
                <FieldLabel required>Application URL</FieldLabel>
                <Input
                  aria-label="Application URL"
                  type="url"
                  value={methodsMap.ONLINE_PORTAL.applicationUrl || ''}
                  onChange={(e) =>
                    updateMethodField('ONLINE_PORTAL', { applicationUrl: e.target.value })
                  }
                  placeholder="https://careers.example.org/apply"
                />
              </div>
            )}

            {methodsMap.APPLICATION_EMAIL && (
              <div>
                <FieldLabel required>Application Email Address</FieldLabel>
                <Input
                  aria-label="Application Email Address"
                  type="email"
                  value={methodsMap.APPLICATION_EMAIL.applicationEmail || ''}
                  onChange={(e) =>
                    updateMethodField('APPLICATION_EMAIL', { applicationEmail: e.target.value })
                  }
                  placeholder="recruitment@example.org"
                />
              </div>
            )}

            {methodsMap.TELEPHONE && (
              <div>
                <FieldLabel required>Application Phone Number</FieldLabel>
                <Input
                  aria-label="Application Phone Number"
                  value={methodsMap.TELEPHONE.applicationPhone || ''}
                  onChange={(e) =>
                    updateMethodField('TELEPHONE', { applicationPhone: e.target.value })
                  }
                  placeholder="+2348000000000"
                />
              </div>
            )}

            {methodsMap.PHYSICAL_SUBMISSION && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel required>Submission Address</FieldLabel>
                  <Input
                    aria-label="Submission Address"
                    value={methodsMap.PHYSICAL_SUBMISSION.submissionAddress || ''}
                    onChange={(e) =>
                      updateMethodField('PHYSICAL_SUBMISSION', {
                        submissionAddress: e.target.value,
                      })
                    }
                    placeholder="Room 4, NKST Secretariat, Mkar"
                  />
                </div>
                <div>
                  <FieldLabel>Relevant Submission Instructions</FieldLabel>
                  <Input
                    aria-label="Physical Submission Instructions"
                    value={methodsMap.PHYSICAL_SUBMISSION.instructions || ''}
                    onChange={(e) =>
                      updateMethodField('PHYSICAL_SUBMISSION', {
                        instructions: e.target.value,
                      })
                    }
                    placeholder="Mon-Fri, 9am-3pm"
                  />
                </div>
              </div>
            )}

            {methodsMap.OTHER_INSTRUCTIONS && (
              <div>
                <FieldLabel required>Additional Application Instructions</FieldLabel>
                <Textarea
                  aria-label="Additional Application Instructions"
                  rows={3}
                  value={methodsMap.OTHER_INSTRUCTIONS.instructions || ''}
                  onChange={(e) =>
                    updateMethodField('OTHER_INSTRUCTIONS', {
                      instructions: e.target.value,
                    })
                  }
                  placeholder="Provide instructions for applicants..."
                  className="min-h-[88px] max-h-[180px] overflow-y-auto resize-y"
                />
              </div>
            )}
          </div>

          {!editingJob && (
            <label className="flex items-center gap-2 text-xs font-medium text-[#16241b]">
              <input
                type="checkbox"
                checked={form.publishImmediately}
                onChange={(e) =>
                  setForm({ ...form, publishImmediately: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#d6cfc0] text-[#0a542d]"
              />
              Publish immediately to selected audience
            </label>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>
            {!editingJob && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={saving}
                onClick={() => submitVacancy(true)}
              >
                <Save className="h-3.5 w-3.5" />
                Save as Draft
              </Button>
            )}
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              <Send className="h-3.5 w-3.5" />
              {editingJob ? 'Save Changes' : 'Save Vacancy'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Publish Audience Modal */}
      <Modal
        open={Boolean(publishTarget)}
        onClose={() => !publishing && setPublishTarget(null)}
        title="Publish Job Opportunity"
        description="Confirm the publication audience before making this listing live."
      >
        <div className="space-y-4">
          <div>
            <FieldLabel>Publication Audience</FieldLabel>
            <Select
              aria-label="Confirm Publication Audience"
              value={publishAudience}
              onChange={(e) => setPublishAudience(e.target.value as JobAudience)}
            >
              <option value="CHURCH_ONLY">Church Members Only</option>
              <option value="ENTIRE_NKST">NKST General</option>
            </Select>
          </div>

          {isHqAdmin && churches.length > 0 && (
            <div>
              <FieldLabel>Target Church</FieldLabel>
              <Select
                value={publishChurchId}
                onChange={(e) => setPublishChurchId(e.target.value)}
              >
                {churches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPublishTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={publishing}
              onClick={handleConfirmPublish}
            >
              <Globe className="h-3.5 w-3.5" />
              Confirm &amp; Publish
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject / Request Information Modal */}
      <ReasonModal
        open={Boolean(reviewModal)}
        onClose={() => setReviewModal(null)}
        title={
          reviewModal?.action === 'REJECT'
            ? 'Reject Job Submission'
            : 'Request Additional Information'
        }
        description={
          reviewModal?.action === 'REJECT'
            ? 'Explain why this job opportunity was rejected. The submitting member will be notified.'
            : 'Specify what additional details or corrections are needed from the submitter.'
        }
        confirmLabel={
          reviewModal?.action === 'REJECT' ? 'Reject Submission' : 'Send Request'
        }
        confirmVariant={reviewModal?.action === 'REJECT' ? 'danger' : 'primary'}
        reasonLabel="Review Notes"
        reasonPlaceholder="Enter clear review notes for the submitter..."
        onConfirm={handleReviewReasonSubmit}
      />

      {/* Poster Member Info Dialog */}
      <Modal
        open={posterModalOpen}
        onClose={() => setPosterModalOpen(false)}
        title="Posted By — Member Details"
      >
        {loadingPoster ? (
          <LoadingRows count={3} />
        ) : posterDetail ? (
          <div className="space-y-4 text-xs text-[#16241b]">
            <div className="flex items-center gap-3">
              {posterDetail.photoUrl ? (
                <img
                  src={posterDetail.photoUrl}
                  alt={posterDetail.fullName}
                  className="h-12 w-12 rounded-full border border-[#e4dfd3] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf6ee] text-sm font-semibold text-[#0a542d]">
                  {(posterDetail.firstName?.[0] || '') + (posterDetail.surname?.[0] || '')}
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-[#16241b]">
                  {posterDetail.fullName}
                </p>
                <p className="text-[#56635a]">
                  {posterDetail.church?.name || '—'}
                  {posterDetail.gender ? ` · ${posterDetail.gender}` : ''}
                </p>
              </div>
            </div>
            <div className="grid gap-2 rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-3 sm:grid-cols-2">
              <div>
                <span className="text-[11px] text-[#56635a]">Phone</span>
                <p className="font-medium">{posterDetail.phone || '—'}</p>
              </div>
              <div>
                <span className="text-[11px] text-[#56635a]">Email</span>
                <p className="font-medium break-all">{posterDetail.email || '—'}</p>
              </div>
              <div>
                <span className="text-[11px] text-[#56635a]">Verification</span>
                <div className="mt-0.5">
                  <Badge tone={statusTone(posterDetail.verificationState)}>
                    {posterDetail.verificationState}
                  </Badge>
                </div>
              </div>
              <div>
                <span className="text-[11px] text-[#56635a]">Location</span>
                <p className="font-medium">
                  {[posterDetail.lga, posterDetail.state].filter(Boolean).join(', ') || '—'}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" onClick={() => setPosterModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#56635a]">Member information unavailable.</p>
        )}
      </Modal>
    </div>
  );
}
