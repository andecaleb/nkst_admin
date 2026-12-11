'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Edit3,
  MapPin,
  Network,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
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
  PageHeader,
  Select,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import type {
  AdminAssignmentRecord,
  ChurchRecord,
  MemberProfile,
  RegionRecord,
} from '@/types/api';

export default function RegionsAndAssignmentsPage() {
  const { isPlatformAdmin } = useAuth();
  const toast = useToast();

  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [selectedChurchIds, setSelectedChurchIds] = useState<string[]>([]);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [churchDropdownOpen, setChurchDropdownOpen] = useState(false);
  const [churchSearch, setChurchSearch] = useState('');
  const [assignments, setAssignments] = useState<AdminAssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit Region form
  const [editingRegionId, setEditingRegionId] = useState<string | null>(null);
  const [regName, setRegName] = useState('');
  const [regCode, setRegCode] = useState('');
  const [regLevelLabel, setRegLevelLabel] = useState('Region');
  const [regParentId, setRegParentId] = useState('');
  const [savingRegion, setSavingRegion] = useState(false);
  const [deletingRegionId, setDeletingRegionId] = useState<string | null>(null);

  // Multi-church Subadmin assignment
  const [assigneeId, setAssigneeId] = useState('');
  const [churchRegionLink, setChurchRegionLink] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [assigningSubadmin, setAssigningSubadmin] = useState(false);

  const loadData = useCallback(async () => {
    if (!isPlatformAdmin) return;
    setLoading(true);
    try {
      const [regRes, chRes, memRes] = await Promise.all([
        api.get<RegionRecord[]>('/churches/regions', { includeInactive: true }, false, {
          cache: false,
        }),
        api.get<ChurchRecord[]>('/churches', { page: 1, limit: 100 }, true),
        api.get<MemberProfile[]>('/members', { page: 1, limit: 100 }, false, { cache: false }),
      ]);
      const rList = Array.isArray(regRes.data) ? regRes.data : [];
      let cList = Array.isArray(chRes.data) ? chRes.data : [];
      const totalChurchPages = chRes.meta?.totalPages ?? 1;
      if (totalChurchPages > 1) {
        const extraPages = await Promise.all(
          Array.from({ length: totalChurchPages - 1 }, (_, idx) =>
            api.get<ChurchRecord[]>('/churches', { page: idx + 2, limit: 100 }, true),
          ),
        );
        for (const pageRes of extraPages) {
          if (Array.isArray(pageRes.data)) cList = [...cList, ...pageRes.data];
        }
      }
      const mList = Array.isArray(memRes.data) ? memRes.data : [];
      setRegions(rList);
      setChurches(cList);
      setMembers(mList);
      if (cList.length > 0 && selectedChurchIds.length === 0) {
        setSelectedChurchIds([cList[0].id]);
      }
      if (mList.length > 0 && !assigneeId) {
        setAssigneeId(mList[0].id);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load hierarchy');
    } finally {
      setLoading(false);
    }
  }, [isPlatformAdmin, selectedChurchIds.length, assigneeId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const primaryChurchId = selectedChurchIds[0] || '';

  const loadAssignments = useCallback(async () => {
    if (!primaryChurchId || !isPlatformAdmin) {
      setAssignments([]);
      return;
    }
    try {
      const res = await api.get<AdminAssignmentRecord[]>(
        `/churches/${primaryChurchId}/admin-assignments`,
        undefined,
        false,
        { cache: false },
      );
      setAssignments(Array.isArray(res.data) ? res.data : []);
    } catch {
      setAssignments([]);
    }
  }, [primaryChurchId, isPlatformAdmin]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const c of churches) {
      if (c.state?.trim()) set.add(c.state.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [churches]);

  const filteredChurches = useMemo(() => {
    const q = churchSearch.trim().toLowerCase();
    if (!q) return churches;
    return churches.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.state || '').toLowerCase().includes(q) ||
        (c.lga || '').toLowerCase().includes(q),
    );
  }, [churches, churchSearch]);

  const toggleStateSelection = (stateName: string) => {
    const stateChurchIds = churches
      .filter((c) => (c.state || '').trim() === stateName)
      .map((c) => c.id);

    const isSelected = selectedStates.includes(stateName);
    if (isSelected) {
      setSelectedStates((prev) => prev.filter((s) => s !== stateName));
      const removeSet = new Set(stateChurchIds);
      setSelectedChurchIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedStates((prev) => [...prev, stateName]);
      setSelectedChurchIds((prev) => Array.from(new Set([...prev, ...stateChurchIds])));
    }
  };

  const toggleChurchSelection = (churchId: string) => {
    setSelectedChurchIds((prev) =>
      prev.includes(churchId) ? prev.filter((id) => id !== churchId) : [...prev, churchId],
    );
  };

  const resetRegionForm = () => {
    setEditingRegionId(null);
    setRegName('');
    setRegCode('');
    setRegLevelLabel('Region');
    setRegParentId('');
  };

  const startEditRegion = (r: RegionRecord) => {
    setEditingRegionId(r.id);
    setRegName(r.name);
    setRegCode(r.code || '');
    setRegLevelLabel(r.levelLabel || 'Region');
    setRegParentId(r.parentId || '');
  };

  const handleSaveRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) return;
    setSavingRegion(true);
    try {
      if (editingRegionId) {
        await api.patch(`/churches/regions/${editingRegionId}`, {
          name: regName.trim(),
          levelLabel: regLevelLabel.trim() || 'Region',
          parentId: regParentId || null,
        });
        toast.success('Region / Council updated.');
      } else {
        await api.post('/churches/regions', {
          name: regName.trim(),
          code: regCode.trim() || undefined,
          levelLabel: regLevelLabel.trim() || 'Region',
          parentId: regParentId || undefined,
        });
        toast.success('Region / Council created.');
      }
      resetRegionForm();
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save region');
    } finally {
      setSavingRegion(false);
    }
  };

  const handleDeleteRegion = async (r: RegionRecord) => {
    setDeletingRegionId(r.id);
    try {
      const res = await api.delete<{ deleted: boolean; unlinkedChurchesCount: number }>(
        `/churches/regions/${r.id}`,
      );
      const count = res.data?.unlinkedChurchesCount ?? 0;
      toast.success(
        `Deleted "${r.name}"`,
        count > 0
          ? `${count} church(es) in this region were collapsed/unlinked so you can reassign them.`
          : 'Region removed.',
      );
      if (editingRegionId === r.id) resetRegionForm();
      if (churchRegionLink === r.id) setChurchRegionLink('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to delete region');
    } finally {
      setDeletingRegionId(null);
    }
  };

  const handleAssignChurchesToRegion = async () => {
    if (selectedChurchIds.length === 0 || !churchRegionLink) return;
    setSavingLink(true);
    try {
      await Promise.all(
        selectedChurchIds.map((id) =>
          api.patch(`/churches/${id}`, {
            regionId: churchRegionLink,
          }),
        ),
      );
      toast.success(`Linked ${selectedChurchIds.length} church(es) to region.`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update church region');
    } finally {
      setSavingLink(false);
    }
  };

  const handleAddSubadminAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedChurchIds.length === 0 || !assigneeId) return;
    setAssigningSubadmin(true);
    try {
      await Promise.all(
        selectedChurchIds.map((id) =>
          api.post(`/churches/${id}/admin-assignments`, {
            userId: assigneeId,
          }),
        ),
      );
      toast.success(`Subadmin assigned to ${selectedChurchIds.length} church(es).`);
      await loadAssignments();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to assign subadmin');
    } finally {
      setAssigningSubadmin(false);
    }
  };

  if (!isPlatformAdmin) {
    return (
      <Card className="p-5">
        <EmptyState
          icon={<Network className="h-6 w-6" />}
          title="Superadmin access required"
          description="Only Central HQ Platform Admins can configure Regions/Councils and Subadmin multi-church assignments."
        />
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Configurable Hierarchy & Multi-Church Subadmins"
        description="Manage Region/Council levels, link states or churches to regions, and assign Subadmins to one or more churches."
        actions={
          <Button variant="secondary" onClick={loadData}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Regions CRUD */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#16241b]">
              <Network className="h-4 w-4 text-[#0a542d]" />
              Denomination Hierarchy ({regions.length})
            </h3>
            {editingRegionId && (
              <Button size="sm" variant="ghost" onClick={resetRegionForm}>
                Cancel Edit
              </Button>
            )}
          </div>

          <form
            onSubmit={handleSaveRegion}
            className="space-y-3 rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel required>Name</FieldLabel>
                <Input
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Kaduna Council"
                  required
                />
              </div>
              <div>
                <FieldLabel>Level Label</FieldLabel>
                <Input
                  value={regLevelLabel}
                  onChange={(e) => setRegLevelLabel(e.target.value)}
                  placeholder="Central, Region, Council..."
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Parent Level</FieldLabel>
                <Select
                  value={regParentId}
                  onChange={(e) => setRegParentId(e.target.value)}
                >
                  <option value="">Top Level (Central)</option>
                  {regions
                    .filter((r) => r.id !== editingRegionId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.levelLabel})
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <FieldLabel>Code (optional)</FieldLabel>
                <Input
                  value={regCode}
                  onChange={(e) => setRegCode(e.target.value)}
                  placeholder="KADUNA_COUNCIL"
                  disabled={Boolean(editingRegionId)}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" variant="primary" loading={savingRegion}>
                <Plus className="h-3.5 w-3.5" />
                {editingRegionId ? 'Save Region Changes' : 'Add Hierarchy Level'}
              </Button>
            </div>
          </form>

          {loading ? (
            <LoadingRows count={3} />
          ) : regions.length === 0 ? (
            <EmptyState
              icon={<Network className="h-5 w-5" />}
              title="No regions configured"
              description="Add a Region or Council above to organize your congregations."
            />
          ) : (
            <div className="space-y-2">
              {regions.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e4dfd3] bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-[#16241b]">
                      <span>{r.name}</span>
                      <Badge tone="neutral">{r.levelLabel}</Badge>
                      <Badge tone={r.isActive ? 'emerald' : 'neutral'}>
                        {r.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-[#56635a]">
                      Parent: {r.parent?.name || 'Root'} • Churches:{' '}
                      <span className="font-semibold text-[#0a542d]">
                        {r._count?.churches ?? 0}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => startEditRegion(r)}
                      title="Edit region"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={deletingRegionId === r.id}
                      onClick={() => handleDeleteRegion(r)}
                      title="Delete region and collapse all churches in it"
                      aria-label={`Delete ${r.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Church Region & Multi-Church Subadmin Assignments */}
        <Card className="p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#16241b]">
            <UserPlus className="h-4 w-4 text-[#0a542d]" />
            Church Region &amp; Subadmin Assignments
          </h3>

          <div className="space-y-4">
            {/* States Multi-Select (auto-selects all churches in chosen state) */}
            <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <FieldLabel>Select States (Auto-Selects All Churches in State)</FieldLabel>
                {selectedStates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStates([]);
                      setSelectedChurchIds([]);
                    }}
                    className="text-[11px] font-medium text-[#9c261d] hover:underline cursor-pointer"
                  >
                    Clear States
                  </button>
                )}
              </div>
              {availableStates.length === 0 ? (
                <p className="text-xs text-[#56635a]">No state metadata found on churches yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {availableStates.map((st) => {
                    const active = selectedStates.includes(st);
                    const countInState = churches.filter(
                      (c) => (c.state || '').trim() === st,
                    ).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => toggleStateSelection(st)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          active
                            ? 'border-[#0a542d] bg-[#0a542d] text-white'
                            : 'border-[#dad3c4] bg-white text-[#16241b] hover:bg-[#f4efe4]'
                        }`}
                      >
                        <MapPin className="h-3 w-3" />
                        <span>{st}</span>
                        <span className={active ? 'text-white/80' : 'text-[#56635a]'}>
                          ({countInState})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Multi-Select Church Dropdown */}
            <div className="relative">
              <FieldLabel>Select Churches (Multi-Select)</FieldLabel>
              <button
                type="button"
                onClick={() => setChurchDropdownOpen((o) => !o)}
                className="flex w-full items-center justify-between rounded-lg border border-[#dad3c4] bg-white px-3.5 py-2 text-left text-sm text-[#16241b] hover:border-[#0a542d] cursor-pointer"
              >
                <span>
                  {selectedChurchIds.length === 0
                    ? 'Choose one or more churches...'
                    : `${selectedChurchIds.length} church(es) selected`}
                </span>
                <ChevronDown className="h-4 w-4 text-[#56635a]" />
              </button>

              {churchDropdownOpen && (
                <div className="mt-1.5 rounded-xl border border-[#dad3c4] bg-white p-3 shadow-lg space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Filter churches by name or state..."
                      value={churchSearch}
                      onChange={(e) => setChurchSearch(e.target.value)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedChurchIds(churches.map((c) => c.id))}
                    >
                      All
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSelectedChurchIds([]);
                        setSelectedStates([]);
                      }}
                    >
                      Clear
                    </Button>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#f2ede2]">
                    {filteredChurches.map((c) => {
                      const checked = selectedChurchIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleChurchSelection(c.id)}
                          className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs hover:bg-[#faf7f0] cursor-pointer"
                        >
                          <span>
                            <span className="font-medium text-[#16241b]">{c.name}</span>{' '}
                            <span className="text-[#56635a]">({c.state})</span>
                          </span>
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#0a542d] bg-[#0a542d] text-white'
                                : 'border-[#cfc7b6] bg-white'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedChurchIds.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedChurchIds.map((cid) => {
                    const c = churches.find((item) => item.id === cid);
                    if (!c) return null;
                    return (
                      <span
                        key={cid}
                        className="inline-flex items-center gap-1 rounded-full border border-[#1e7e45]/30 bg-[#eaf6ee] px-2.5 py-0.5 text-[11px] font-medium text-[#0a542d]"
                      >
                        {c.name}
                        <button
                          type="button"
                          onClick={() => toggleChurchSelection(cid)}
                          aria-label={`Remove ${c.name}`}
                          className="rounded-full p-0.5 hover:bg-[#0a542d]/10 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 space-y-2">
              <FieldLabel>Assign Selected Churches to Region</FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  value={churchRegionLink}
                  onChange={(e) => setChurchRegionLink(e.target.value)}
                >
                  <option value="">Choose region...</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.levelLabel})
                    </option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={savingLink}
                  disabled={selectedChurchIds.length === 0 || !churchRegionLink}
                  onClick={handleAssignChurchesToRegion}
                >
                  Save ({selectedChurchIds.length})
                </Button>
              </div>
            </div>

            <form
              onSubmit={handleAddSubadminAssignment}
              className="rounded-xl border border-[#e4dfd3] bg-white p-4 space-y-2"
            >
              <FieldLabel>Assign Subadmin (Supports Multiple Churches)</FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.email || m.phone})
                    </option>
                  ))}
                </Select>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  loading={assigningSubadmin}
                  disabled={selectedChurchIds.length === 0 || !assigneeId}
                >
                  Assign ({selectedChurchIds.length})
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#56635a]">
                Assigned Subadmins{primaryChurchId ? ` (${assignments.length})` : ''}
              </div>
              {assignments.length === 0 ? (
                <p className="text-xs text-[#707d73]">
                  No Subadmins explicitly added to <code>admin_assignments</code> for the primary
                  selected church yet.
                </p>
              ) : (
                assignments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border border-[#e4dfd3] px-3 py-2 text-xs"
                  >
                    <div>
                      <strong>{a.user?.fullName || a.userId}</strong>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        await api.delete(
                          `/churches/${primaryChurchId}/admin-assignments/${a.userId}`,
                        );
                        await loadAssignments();
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
