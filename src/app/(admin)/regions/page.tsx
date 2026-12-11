'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Network, Plus, RefreshCw, UserPlus, Trash2 } from 'lucide-react';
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
  const [selectedChurchId, setSelectedChurchId] = useState('');
  const [assignments, setAssignments] = useState<AdminAssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Region form
  const [regName, setRegName] = useState('');
  const [regCode, setRegCode] = useState('');
  const [regLevelLabel, setRegLevelLabel] = useState('Region');
  const [regParentId, setRegParentId] = useState('');
  const [creatingRegion, setCreatingRegion] = useState(false);

  // Multi-church Subadmin assignment
  const [assigneeId, setAssigneeId] = useState('');
  const [churchRegionLink, setChurchRegionLink] = useState('');

  const loadData = useCallback(async () => {
    if (!isPlatformAdmin) return;
    setLoading(true);
    try {
      const [regRes, chRes, memRes] = await Promise.all([
        api.get<RegionRecord[]>('/churches/regions', { includeInactive: true }, false, {
          cache: false,
        }),
        api.get<ChurchRecord[]>('/churches', { limit: 100 }, true),
        api.get<MemberProfile[]>('/members', { limit: 100 }, false, { cache: false }),
      ]);
      const rList = Array.isArray(regRes.data) ? regRes.data : [];
      const cList = Array.isArray(chRes.data) ? chRes.data : [];
      const mList = Array.isArray(memRes.data) ? memRes.data : [];
      setRegions(rList);
      setChurches(cList);
      setMembers(mList);
      if (cList.length > 0 && !selectedChurchId) {
        setSelectedChurchId(cList[0].id);
      }
      if (mList.length > 0 && !assigneeId) {
        setAssigneeId(mList[0].id);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load hierarchy');
    } finally {
      setLoading(false);
    }
  }, [isPlatformAdmin, selectedChurchId, assigneeId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadAssignments = useCallback(async () => {
    if (!selectedChurchId || !isPlatformAdmin) return;
    try {
      const res = await api.get<AdminAssignmentRecord[]>(
        `/churches/${selectedChurchId}/admin-assignments`,
        undefined,
        false,
        { cache: false },
      );
      setAssignments(Array.isArray(res.data) ? res.data : []);
    } catch {
      setAssignments([]);
    }
  }, [selectedChurchId, isPlatformAdmin]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const handleCreateRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) return;
    setCreatingRegion(true);
    try {
      await api.post('/churches/regions', {
        name: regName.trim(),
        code: regCode.trim() || undefined,
        levelLabel: regLevelLabel.trim() || 'Region',
        parentId: regParentId || undefined,
      });
      setRegName('');
      setRegCode('');
      toast.success('Region / Council created.');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create region');
    } finally {
      setCreatingRegion(false);
    }
  };

  const handleAssignChurchToRegion = async () => {
    if (!selectedChurchId || !churchRegionLink) return;
    try {
      await api.patch(`/churches/${selectedChurchId}`, {
        regionId: churchRegionLink,
      });
      toast.success('Church linked to region.');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update church region');
    }
  };

  const handleAddSubadminAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChurchId || !assigneeId) return;
    try {
      await api.post(`/churches/${selectedChurchId}/admin-assignments`, {
        userId: assigneeId,
      });
      toast.success('Subadmin assigned to church.');
      await loadAssignments();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to assign subadmin');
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
        description="Manage Region/Council levels, link churches to regions, and assign Subadmins to one or more churches."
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
          <h3 className="flex items-center gap-2 text-base font-bold text-[#16241b]">
            <Network className="h-4 w-4 text-[#0a542d]" />
            Denomination Hierarchy ({regions.length})
          </h3>

          <form
            onSubmit={handleCreateRegion}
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
                  {regions.map((r) => (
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
                />
              </div>
            </div>
            <Button type="submit" size="sm" variant="primary" loading={creatingRegion}>
              <Plus className="h-3.5 w-3.5" />
              Add Hierarchy Level
            </Button>
          </form>

          {loading ? (
            <LoadingRows count={3} />
          ) : (
            <div className="space-y-2">
              {regions.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-[#e5dfd2] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#16241b]">
                      {r.name}{' '}
                      <Badge tone="neutral">{r.levelLabel}</Badge>
                    </div>
                    <div className="text-[#5d6b60]">
                      Parent: {r.parent?.name || 'Root'} • Churches:{' '}
                      {r._count?.churches ?? 0}
                    </div>
                  </div>
                  <Badge tone={r.isActive ? 'emerald' : 'neutral'}>
                    {r.isActive ? 'Active' : 'Inactive'}
                  </Badge>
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
            <div>
              <FieldLabel>Select Church</FieldLabel>
              <Select
                value={selectedChurchId}
                onChange={(e) => setSelectedChurchId(e.target.value)}
              >
                {churches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.state})
                  </option>
                ))}
              </Select>
            </div>

            <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-4 space-y-2">
              <FieldLabel>Assign Church to Region</FieldLabel>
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
                <Button size="sm" variant="secondary" onClick={handleAssignChurchToRegion}>
                  Save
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
                <Button type="submit" size="sm" variant="primary">
                  Assign
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#5d6b60]">
                Assigned Subadmins ({assignments.length})
              </div>
              {assignments.length === 0 ? (
                <p className="text-xs text-[#707d73]">
                  No Subadmins explicitly added to <code>admin_assignments</code> for this church yet.
                </p>
              ) : (
                assignments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border border-[#e5dfd2] px-3 py-2 text-xs"
                  >
                    <div>
                      <strong>{a.user?.fullName || a.userId}</strong>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        await api.delete(
                          `/churches/${selectedChurchId}/admin-assignments/${a.userId}`,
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
