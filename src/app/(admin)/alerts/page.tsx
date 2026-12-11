'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Clock,
  Users,
  Eye,
  Palette,
  AlertTriangle,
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
import { formatDateTime } from '@/lib/format';
import type {
  AlertPriority,
  AlertRecord,
  AlertScope,
  AlertStatus,
  AlertTypeRecord,
  ChurchRecord,
  ProjectRecord,
  RegionRecord,
} from '@/types/api';

const ILLUSTRATION_OPTIONS = [
  'communion_chalice',
  'event_programme',
  'security_warning',
  'urgent_notice',
  'project_building',
  'general_announcement',
];

function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AlertsAdminPage() {
  const { isPlatformAdmin, isChurchAdmin, administeredChurchIds, member } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'alerts' | 'types'>('alerts');
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [alertTypes, setAlertTypes] = useState<AlertTypeRecord[]>([]);
  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterScope, setFilterScope] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRegionId, setFilterRegionId] = useState('');

  // Create / Edit Alert modal state
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [editingAlert, setEditingAlert] = useState<AlertRecord | null>(null);
  const [typeKey, setTypeKey] = useState('general');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<AlertScope>(isPlatformAdmin ? 'GLOBAL' : 'CHURCH');
  const [targetRegionIds, setTargetRegionIds] = useState<string[]>([]);
  const [targetChurchIds, setTargetChurchIds] = useState<string[]>([]);
  const [locationTag, setLocationTag] = useState('');
  const [priority, setPriority] = useState<AlertPriority>('NORMAL');
  const [eventStartsAt, setEventStartsAt] = useState('');
  const [startsShowingAt, setStartsShowingAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaAction, setCtaAction] = useState('');
  const [linkedProjectId, setLinkedProjectId] = useState('');
  const [reachCount, setReachCount] = useState<number | null>(null);
  const [savingAlert, setSavingAlert] = useState(false);

  // Alert Type modal state (Superadmin)
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<AlertTypeRecord | null>(null);
  const [typeFormKey, setTypeFormKey] = useState('');
  const [typeFormLabel, setTypeFormLabel] = useState('');
  const [typeColorPrimary, setTypeColorPrimary] = useState('#125C36');
  const [typeColorAccent, setTypeColorAccent] = useState('#D4AF37');
  const [typeIllustration, setTypeIllustration] = useState('general_announcement');
  const [typeDefaultPriority, setTypeDefaultPriority] = useState<AlertPriority>('NORMAL');
  const [typeSupportsCountdown, setTypeSupportsCountdown] = useState(false);
  const [savingType, setSavingType] = useState(false);

  const ownChurchIds = useMemo(() => {
    if (administeredChurchIds.length > 0) return administeredChurchIds;
    return member?.churchId ? [member.churchId] : [];
  }, [administeredChurchIds, member?.churchId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [alertsRes, typesRes, regionsRes, churchesRes, projectsRes] = await Promise.all([
        api.get<AlertRecord[]>(
          '/admin/alerts',
          {
            limit: 50,
            scope: filterScope || undefined,
            type: filterType || undefined,
            status: filterStatus || undefined,
            regionId: filterRegionId || undefined,
          },
          false,
          { cache: false },
        ),
        api.get<AlertTypeRecord[]>('/admin/alert-types', { includeInactive: true }, false, {
          cache: false,
        }),
        api.get<RegionRecord[]>('/churches/regions', undefined, true),
        api.get<ChurchRecord[]>('/churches', { limit: 100 }, true),
        api.get<ProjectRecord[]>('/admin/projects', { limit: 50 }, false, { cache: false }),
      ]);
      setAlerts(Array.isArray(alertsRes.data) ? alertsRes.data : []);
      setAlertTypes(Array.isArray(typesRes.data) ? typesRes.data : []);
      setRegions(Array.isArray(regionsRes.data) ? regionsRes.data : []);
      setChurches(Array.isArray(churchesRes.data) ? churchesRes.data : []);
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load alerts');
    } finally {
      setLoading(false);
    }
  }, [filterScope, filterType, filterStatus, filterRegionId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live reach estimate when composing an alert
  useEffect(() => {
    if (!alertModalOpen) return;
    let active = true;
    const fetchReach = async () => {
      try {
        const res = await api.get<{ memberCount: number }>(
          '/admin/alerts/reach-estimate',
          {
            scope,
            targetRegionIds: scope === 'REGION' ? targetRegionIds.join(',') : undefined,
            targetChurchIds: scope === 'CHURCH' ? targetChurchIds.join(',') : undefined,
          },
          false,
          { cache: false },
        );
        if (active) setReachCount(res.data?.memberCount ?? null);
      } catch {
        if (active) setReachCount(null);
      }
    };
    fetchReach();
    return () => {
      active = false;
    };
  }, [alertModalOpen, scope, targetRegionIds, targetChurchIds]);

  const openCreateAlert = () => {
    const activeTypes = alertTypes.filter((t) => t.isActive);
    const defaultType = activeTypes[0]?.key || 'general';
    const now = new Date();
    const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    setEditingAlert(null);
    setTypeKey(defaultType);
    setPriority(activeTypes[0]?.defaultPriority || 'NORMAL');
    setTitle('');
    setBody('');
    setScope(isPlatformAdmin ? 'GLOBAL' : 'CHURCH');
    setTargetRegionIds([]);
    setTargetChurchIds(isPlatformAdmin ? [] : ownChurchIds);
    setLocationTag('');
    setEventStartsAt('');
    setStartsShowingAt(toDateTimeLocalInput(now.toISOString()));
    setExpiresAt(toDateTimeLocalInput(weekLater.toISOString()));
    setCtaLabel('');
    setCtaAction('');
    setLinkedProjectId('');
    setAlertModalOpen(true);
  };

  const openEditAlert = (a: AlertRecord) => {
    setEditingAlert(a);
    setTypeKey(a.typeKey);
    setTitle(a.title);
    setBody(a.body);
    setScope(a.scope);
    setTargetRegionIds(a.targetRegionIds ?? []);
    setTargetChurchIds(a.targetChurchIds ?? []);
    setLocationTag(a.locationTag ?? '');
    setPriority(a.priority);
    setEventStartsAt(toDateTimeLocalInput(a.eventStartsAt));
    setStartsShowingAt(toDateTimeLocalInput(a.startsShowingAt));
    setExpiresAt(toDateTimeLocalInput(a.expiresAt));
    setCtaLabel(a.ctaLabel ?? '');
    setCtaAction(a.ctaAction ?? '');
    setLinkedProjectId(a.linkedProjectId ?? '');
    setAlertModalOpen(true);
  };

  const handleSaveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim() || !expiresAt) {
      toast.error('Title, message body, and expiry date are required.');
      return;
    }

    const effectiveScope: AlertScope = isPlatformAdmin ? scope : 'CHURCH';
    const payload = {
      typeKey,
      title: title.trim(),
      body: body.trim(),
      scope: effectiveScope,
      targetRegionIds: effectiveScope === 'REGION' ? targetRegionIds : [],
      targetChurchIds:
        effectiveScope === 'CHURCH'
          ? targetChurchIds.length > 0
            ? targetChurchIds
            : ownChurchIds
          : [],
      locationTag: locationTag.trim() || undefined,
      priority,
      eventStartsAt: eventStartsAt ? new Date(eventStartsAt).toISOString() : undefined,
      startsShowingAt: startsShowingAt ? new Date(startsShowingAt).toISOString() : undefined,
      expiresAt: new Date(expiresAt).toISOString(),
      ctaLabel: ctaLabel.trim() || undefined,
      ctaAction: ctaAction.trim() || undefined,
      linkedProjectId: linkedProjectId || undefined,
    };

    setSavingAlert(true);
    try {
      if (editingAlert) {
        await api.patch(`/admin/alerts/${editingAlert.id}`, payload);
        toast.success('Alert updated.');
      } else {
        await api.post('/admin/alerts', payload);
        toast.success('Alert published to mobile members.');
      }
      setAlertModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save alert');
    } finally {
      setSavingAlert(false);
    }
  };

  const handleDeleteAlert = async (a: AlertRecord) => {
    try {
      await api.delete(`/admin/alerts/${a.id}`);
      toast.success(`Archived alert "${a.title}".`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to delete alert');
    }
  };

  const openCreateType = () => {
    setEditingType(null);
    setTypeFormKey('');
    setTypeFormLabel('');
    setTypeColorPrimary('#125C36');
    setTypeColorAccent('#D4AF37');
    setTypeIllustration('general_announcement');
    setTypeDefaultPriority('NORMAL');
    setTypeSupportsCountdown(false);
    setTypeModalOpen(true);
  };

  const openEditType = (t: AlertTypeRecord) => {
    setEditingType(t);
    setTypeFormKey(t.key);
    setTypeFormLabel(t.label);
    setTypeColorPrimary(t.colorPrimary);
    setTypeColorAccent(t.colorAccent);
    setTypeIllustration(t.illustrationAsset);
    setTypeDefaultPriority(t.defaultPriority);
    setTypeSupportsCountdown(t.supportsCountdown);
    setTypeModalOpen(true);
  };

  const handleSaveAlertType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeFormLabel.trim() || (!editingType && !typeFormKey.trim())) {
      toast.error('Key and label are required.');
      return;
    }
    setSavingType(true);
    try {
      if (editingType) {
        await api.patch(`/admin/alert-types/${editingType.key}`, {
          label: typeFormLabel.trim(),
          colorPrimary: typeColorPrimary.trim(),
          colorAccent: typeColorAccent.trim(),
          illustrationAsset: typeIllustration,
          defaultPriority: typeDefaultPriority,
          supportsCountdown: typeSupportsCountdown,
        });
        toast.success('Alert type updated.');
      } else {
        await api.post('/admin/alert-types', {
          key: typeFormKey.trim().toLowerCase(),
          label: typeFormLabel.trim(),
          colorPrimary: typeColorPrimary.trim(),
          colorAccent: typeColorAccent.trim(),
          illustrationAsset: typeIllustration,
          defaultPriority: typeDefaultPriority,
          supportsCountdown: typeSupportsCountdown,
        });
        toast.success('Alert type created.');
      }
      setTypeModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save alert type');
    } finally {
      setSavingType(false);
    }
  };

  const toggleAlertTypeActive = async (t: AlertTypeRecord) => {
    try {
      await api.patch(`/admin/alert-types/${t.key}`, { isActive: !t.isActive });
      toast.success(`${t.label} ${!t.isActive ? 'activated' : 'deactivated'}.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update alert type');
    }
  };

  const previewType = alertTypes.find((t) => t.key === typeKey);
  const selectableChurches = isPlatformAdmin
    ? churches
    : churches.filter((c) => ownChurchIds.includes(c.id));

  if (!isPlatformAdmin && !isChurchAdmin) {
    return (
      <Card className="p-5">
        <EmptyState
          icon={<BellRing className="h-6 w-6" />}
          title="Admin access required"
          description="Only Platform Admins (Superadmins) or Church Admins (Subadmins) can manage Alerts."
        />
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Alerts & Launch Announcements"
        description={
          isPlatformAdmin
            ? 'Publish global, region-targeted, or church-scoped alerts and configure data-driven alert types.'
            : 'Publish scheduled and urgent alerts scoped strictly to your assigned church congregation(s).'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={loadData}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            {tab === 'types' && isPlatformAdmin ? (
              <Button variant="primary" onClick={openCreateType}>
                <Plus className="h-4 w-4" />
                Add Alert Type
              </Button>
            ) : (
              <Button variant="primary" onClick={openCreateAlert}>
                <Plus className="h-4 w-4" />
                Create Alert
              </Button>
            )}
          </div>
        }
      />

      {/* Sanctuary Backdrop Hero & Alert KPI Strip */}
      <div className="relative mb-5 overflow-hidden rounded-2xl border border-[#dad3c4] bg-[#0a2e1a] text-white shadow-sm">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: "url('/images/nkst-hero.jpg')" }}
        />
        <div className="relative z-10 grid grid-cols-1 gap-4 bg-gradient-to-r from-[#0a2e1a]/90 via-[#0a542d]/80 to-[#1e3a8a]/75 p-5 md:grid-cols-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <BellRing className="h-5 w-5 text-[#f6d365]" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Active Alerts
              </div>
              <div className="text-xl font-extrabold">
                {alerts.filter((a) => a.status === 'ACTIVE').length}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/25">
              <AlertTriangle className="h-5 w-5 text-red-200" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Urgent / Security
              </div>
              <div className="text-xl font-extrabold">
                {alerts.filter((a) => a.priority === 'URGENT').length}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/20">
              <Clock className="h-5 w-5 text-amber-200" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Scheduled Queue
              </div>
              <div className="text-xl font-extrabold">
                {alerts.filter((a) => a.status === 'SCHEDULED').length}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
              <Palette className="h-5 w-5 text-[#e8c15a]" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/75">
                Alert Types
              </div>
              <div className="text-xl font-extrabold">
                {alertTypes.filter((t) => t.isActive).length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex items-center gap-2 border-b border-[#e5dfd2] pb-2">
        <button
          type="button"
          onClick={() => setTab('alerts')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            tab === 'alerts'
              ? 'bg-[#0a542d] text-white'
              : 'text-[#4f5d52] hover:bg-[#efe9da]'
          }`}
        >
          <BellRing className="mr-1.5 inline h-3.5 w-3.5" />
          Published & Scheduled Alerts ({alerts.length})
        </button>
        {isPlatformAdmin && (
          <button
            type="button"
            onClick={() => setTab('types')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'types'
                ? 'bg-[#0a542d] text-white'
                : 'text-[#4f5d52] hover:bg-[#efe9da]'
            }`}
          >
            <Palette className="mr-1.5 inline h-3.5 w-3.5" />
            Alert Types Manager ({alertTypes.length})
          </button>
        )}
      </div>

      {tab === 'alerts' ? (
        <Card className="p-5 space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Select
              aria-label="Filter by alert type"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="">All Alert Types</option>
              {alertTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>

            {isPlatformAdmin && (
              <Select
                aria-label="Filter by alert scope"
                value={filterScope}
                onChange={(e) => setFilterScope(e.target.value)}
              >
                <option value="">All Scopes</option>
                <option value="GLOBAL">Global (All NKST)</option>
                <option value="REGION">Region Targeted</option>
                <option value="CHURCH">Church Targeted</option>
              </Select>
            )}

            <Select
              aria-label="Filter by alert status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="DRAFT">Draft</option>
              <option value="EXPIRED">Expired</option>
            </Select>

            {isPlatformAdmin && (
              <Select
                aria-label="Filter by region"
                value={filterRegionId}
                onChange={(e) => setFilterRegionId(e.target.value)}
              >
                <option value="">All Regions</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.levelLabel})
                  </option>
                ))}
              </Select>
            )}
          </div>

          {loading ? (
            <LoadingRows count={5} />
          ) : alerts.length === 0 ? (
            <EmptyState
              icon={<BellRing className="h-6 w-6" />}
              title="No alerts match the current filters"
              description="Create a new alert to show it on the mobile Launch Carousel and Notifications page."
              action={
                <Button variant="primary" onClick={openCreateAlert}>
                  <Plus className="h-4 w-4" />
                  Create First Alert
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#e4dfd3]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                    <th className="px-4 py-3">Alert</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Window / Event</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece7dc] bg-white">
                  {alerts.map((a) => {
                    const canModify =
                      isPlatformAdmin || a.createdBy?.id === member?.id;
                    return (
                      <tr key={a.id} className="align-top hover:bg-[#faf7f0] transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#16241b]">{a.title}</div>
                          <div className="mt-0.5 line-clamp-2 max-w-md text-xs text-[#5d6b60]">
                            {a.body}
                          </div>
                          {a.locationTag && (
                            <span className="mt-1 inline-block rounded bg-[#efe9da] px-2 py-0.5 text-[10.5px] font-medium text-[#46534a]">
                              Location: {a.locationTag}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                            style={{
                              backgroundColor: a.alertType?.colorPrimary || '#125C36',
                            }}
                          >
                            {a.alertType?.label || a.typeKey}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#46534a]">
                          {a.scope}
                          {a.scope === 'CHURCH' && a.targetChurchIds.length > 0 && (
                            <div className="text-[11px] text-[#707d73]">
                              {a.targetChurchIds.length} church(es)
                            </div>
                          )}
                          {a.scope === 'REGION' && a.targetRegionIds.length > 0 && (
                            <div className="text-[11px] text-[#707d73]">
                              {a.targetRegionIds.length} region(s)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(a.priority)}>{a.priority}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#5d6b60]">
                          <div>Starts: {formatDateTime(a.startsShowingAt)}</div>
                          <div>Expires: {formatDateTime(a.expiresAt)}</div>
                          {a.eventStartsAt && (
                            <div className="font-medium text-[#0a542d]">
                              <Clock className="mr-1 inline h-3 w-3" />
                              Event: {formatDateTime(a.eventStartsAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canModify && (
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openEditAlert(a)}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleDeleteAlert(a)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {alertTypes.map((t) => (
              <div
                key={t.key}
                className="flex flex-col justify-between rounded-xl border border-[#e5dfd2] bg-white p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold text-white"
                      style={{ backgroundColor: t.colorPrimary }}
                    >
                      {t.label}
                    </span>
                    <Badge tone={t.isActive ? 'emerald' : 'neutral'}>
                      {t.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-[#5d6b60]">
                    <div>Key: <code>{t.key}</code></div>
                    <div>Default Priority: <strong>{t.defaultPriority}</strong></div>
                    <div>Countdown Supported: <strong>{t.supportsCountdown ? 'Yes' : 'No'}</strong></div>
                    <div>Illustration: <code>{t.illustrationAsset}</code></div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#efe9da] pt-3">
                  <Button size="sm" variant="secondary" onClick={() => openEditType(t)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant={t.isActive ? 'danger' : 'emerald'}
                    onClick={() => toggleAlertTypeActive(t)}
                  >
                    {t.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Create / Edit Alert Modal with Live Mobile Preview */}
      <Modal
        open={alertModalOpen}
        onClose={() => setAlertModalOpen(false)}
        title={editingAlert ? 'Edit Alert' : 'Create Mobile Launch Alert'}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSaveAlert} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Alert Type</FieldLabel>
                <Select
                  value={typeKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setTypeKey(nextKey);
                    const found = alertTypes.find((x) => x.key === nextKey);
                    if (found) setPriority(found.defaultPriority);
                  }}
                >
                  {alertTypes
                    .filter((t) => t.isActive || t.key === typeKey)
                    .map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Priority</FieldLabel>
                <Select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AlertPriority)}
                >
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="URGENT">URGENT (Pinned First & Unmutable)</option>
                </Select>
              </div>
            </div>

            {isPlatformAdmin ? (
              <div>
                <FieldLabel>Audience Scope</FieldLabel>
                <Select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as AlertScope)}
                >
                  <option value="GLOBAL">GLOBAL — Every NKST Member</option>
                  <option value="REGION">REGION — Selected Regions/Councils</option>
                  <option value="CHURCH">CHURCH — Selected Church(es)</option>
                </Select>
              </div>
            ) : (
              <div className="rounded-lg border border-[#dad3c4] bg-[#f8f5ec] px-3 py-2 text-xs text-[#46534a]">
                <strong>Scope Locked:</strong> Subadmins can publish only to their own assigned church(es).
              </div>
            )}

            {isPlatformAdmin && scope === 'REGION' && (
              <div>
                <FieldLabel>Target Regions</FieldLabel>
                <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#dad3c4] p-2">
                  {regions.map((r) => {
                    const selected = targetRegionIds.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          setTargetRegionIds((prev) =>
                            selected ? prev.filter((id) => id !== r.id) : [...prev, r.id],
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          selected
                            ? 'bg-[#0a542d] text-white'
                            : 'bg-[#efe9da] text-[#46534a]'
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {scope === 'CHURCH' && (
              <div>
                <FieldLabel>Target Church(es)</FieldLabel>
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-[#dad3c4] p-2">
                  {selectableChurches.map((c) => {
                    const selected = targetChurchIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setTargetChurchIds((prev) =>
                            selected ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          selected
                            ? 'bg-[#0a542d] text-white'
                            : 'bg-[#efe9da] text-[#46534a]'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {reachCount !== null && (
              <div className="flex items-center gap-2 rounded-lg bg-[#eaf6ee] px-3 py-2 text-xs font-semibold text-[#0a542d]">
                <Users className="h-4 w-4" />
                Reach estimate: Will be sent to {reachCount} active member(s)
              </div>
            )}

            <div>
              <FieldLabel required>Title (max 80 characters)</FieldLabel>
              <Input
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly Holy Communion Service"
                required
              />
            </div>

            <div>
              <FieldLabel required>Body (max 500 characters)</FieldLabel>
              <Textarea
                rows={3}
                maxLength={500}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Concise message shown on the mobile announcement card..."
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Location Tag (optional)</FieldLabel>
                <Input
                  value={locationTag}
                  onChange={(e) => setLocationTag(e.target.value)}
                  placeholder="e.g. Makurdi"
                />
              </div>
              <div>
                <FieldLabel>Link Project (optional)</FieldLabel>
                <Select
                  value={linkedProjectId}
                  onChange={(e) => setLinkedProjectId(e.target.value)}
                >
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <FieldLabel>Starts Showing At</FieldLabel>
                <Input
                  type="datetime-local"
                  value={startsShowingAt}
                  onChange={(e) => setStartsShowingAt(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel required>Expires At</FieldLabel>
                <Input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel>Event Countdown Time</FieldLabel>
                <Input
                  type="datetime-local"
                  value={eventStartsAt}
                  onChange={(e) => setEventStartsAt(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>CTA Button Label (optional)</FieldLabel>
                <Input
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="View service details"
                />
              </div>
              <div>
                <FieldLabel>CTA Action / Route</FieldLabel>
                <Input
                  value={ctaAction}
                  onChange={(e) => setCtaAction(e.target.value)}
                  placeholder="/projects/..."
                />
              </div>
            </div>
          </div>

          {/* Live Full-Screen Mobile Carousel Preview */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#5d6b60]">
                <Eye className="h-3.5 w-3.5" />
                Live Mobile Launch Screen Preview
              </div>
              <div
                className="flex min-h-[420px] flex-col justify-between rounded-3xl p-6 text-white shadow-lg"
                style={{
                  background: `linear-gradient(155deg, ${
                    previewType?.colorPrimary || '#125C36'
                  }, #0a1912)`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-[#0f172a]"
                    style={{
                      backgroundColor: previewType?.colorAccent || '#D4AF37',
                    }}
                  >
                    {previewType?.label || typeKey}
                  </span>
                  <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold">
                    Skip
                  </span>
                </div>

                <div className="my-6 text-center">
                  <h3 className="text-xl font-extrabold leading-snug">
                    {title.trim() || 'Alert Title Preview'}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-white/90">
                    {body.trim() ||
                      'Your alert summary appears here on first open of the NKST mobile app.'}
                  </p>
                  {locationTag && (
                    <div className="mt-3 inline-block rounded-full bg-black/30 px-3 py-1 text-xs">
                      {locationTag}
                    </div>
                  )}
                  {previewType?.supportsCountdown && eventStartsAt && (
                    <div className="mt-4 flex justify-center gap-2 text-xs font-bold">
                      <div className="rounded-lg bg-black/30 px-3 py-2">02 Days</div>
                      <div className="rounded-lg bg-black/30 px-3 py-2">08 Hours</div>
                      <div className="rounded-lg bg-black/30 px-3 py-2">15 Mins</div>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div
                    className="w-full rounded-xl py-2.5 text-center text-sm font-bold text-[#0f172a]"
                    style={{
                      backgroundColor: previewType?.colorAccent || '#D4AF37',
                    }}
                  >
                    {priority === 'URGENT'
                      ? 'I understand'
                      : ctaLabel.trim() || 'Continue to Home'}
                  </div>
                  <div className="flex justify-center gap-1.5">
                    <span className="h-2 w-6 rounded-full bg-white" />
                    <span className="h-2 w-2 rounded-full bg-white/40" />
                    <span className="h-2 w-2 rounded-full bg-white/40" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setAlertModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingAlert}>
                {editingAlert ? 'Save Changes' : 'Publish Alert'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Alert Type Editor Modal (Superadmin) */}
      <Modal
        open={typeModalOpen}
        onClose={() => setTypeModalOpen(false)}
        title={editingType ? `Edit Type: ${editingType.key}` : 'Create Alert Type'}
      >
        <form onSubmit={handleSaveAlertType} className="space-y-4">
          {!editingType && (
            <div>
              <FieldLabel required>Key (lowercase identifier)</FieldLabel>
              <Input
                value={typeFormKey}
                onChange={(e) => setTypeFormKey(e.target.value)}
                placeholder="e.g. revival"
                required
              />
            </div>
          )}
          <div>
            <FieldLabel required>Display Label</FieldLabel>
            <Input
              value={typeFormLabel}
              onChange={(e) => setTypeFormLabel(e.target.value)}
              placeholder="e.g. Revival Week"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Primary Colour (Hex)</FieldLabel>
              <Input
                value={typeColorPrimary}
                onChange={(e) => setTypeColorPrimary(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel>Accent Colour (Hex)</FieldLabel>
              <Input
                value={typeColorAccent}
                onChange={(e) => setTypeColorAccent(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Illustration Vector Asset</FieldLabel>
              <Select
                value={typeIllustration}
                onChange={(e) => setTypeIllustration(e.target.value)}
              >
                {ILLUSTRATION_OPTIONS.map((asset) => (
                  <option key={asset} value={asset}>
                    {asset}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Default Priority</FieldLabel>
              <Select
                value={typeDefaultPriority}
                onChange={(e) => setTypeDefaultPriority(e.target.value as AlertPriority)}
              >
                <option value="LOW">LOW</option>
                <option value="NORMAL">NORMAL</option>
                <option value="URGENT">URGENT</option>
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#16241b]">
            <input
              type="checkbox"
              checked={typeSupportsCountdown}
              onChange={(e) => setTypeSupportsCountdown(e.target.checked)}
            />
            Supports Event Countdown Timer
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTypeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingType}>
              Save Alert Type
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
