'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Tags, Briefcase, Wrench, Plus, Pencil, RefreshCw, ShieldAlert } from 'lucide-react';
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
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import type { IndustryRecord, SkillCategory, SkillRecord } from '@/types/api';

export default function ClassificationsPage() {
  const { isHqAdmin } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'industries' | 'skills'>('industries');
  const [industries, setIndustries] = useState<IndustryRecord[]>([]);
  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [skillCategoryFilter, setSkillCategoryFilter] = useState<SkillCategory | ''>('');

  // Industry Modal
  const [indModalOpen, setIndModalOpen] = useState(false);
  const [editingIndustry, setEditingIndustry] = useState<IndustryRecord | null>(null);
  const [indName, setIndName] = useState('');
  const [indDesc, setIndDesc] = useState('');
  const [indActive, setIndActive] = useState(true);
  const [savingInd, setSavingInd] = useState(false);

  // Skill Modal
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<SkillRecord | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState<SkillCategory>('PROFESSIONAL');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillActive, setSkillActive] = useState(true);
  const [savingSkill, setSavingSkill] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [indRes, skillRes] = await Promise.all([
        api.get<IndustryRecord[]>('/classifications/industries', {
          includeInactive: true,
          search: search.trim() || undefined,
        }),
        api.get<SkillRecord[]>('/classifications/skills', {
          includeInactive: true,
          category: skillCategoryFilter || undefined,
          search: search.trim() || undefined,
        }),
      ]);
      setIndustries(Array.isArray(indRes.data) ? indRes.data : []);
      setSkills(Array.isArray(skillRes.data) ? skillRes.data : []);
    } catch (err) {
      toast.error(
        'Failed to load classifications',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [search, skillCategoryFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!isHqAdmin) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="HQ Administrator Access Required"
        description="Central industry and skill classifications are managed by HQ Platform Administrators."
      />
    );
  }

  const openCreateIndustry = () => {
    setEditingIndustry(null);
    setIndName('');
    setIndDesc('');
    setIndActive(true);
    setIndModalOpen(true);
  };

  const openEditIndustry = (ind: IndustryRecord) => {
    setEditingIndustry(ind);
    setIndName(ind.name);
    setIndDesc(ind.description || '');
    setIndActive(ind.isActive);
    setIndModalOpen(true);
  };

  const saveIndustry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indName.trim()) {
      toast.error('Industry name is required');
      return;
    }
    setSavingInd(true);
    try {
      if (editingIndustry) {
        await api.patch(`/classifications/industries/${editingIndustry.id}`, {
          name: indName.trim(),
          description: indDesc.trim() || undefined,
          isActive: indActive,
        });
        toast.success('Industry updated');
      } else {
        await api.post('/classifications/industries', {
          name: indName.trim(),
          description: indDesc.trim() || undefined,
          isActive: indActive,
        });
        toast.success('Industry created');
      }
      setIndModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        'Failed to save industry',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setSavingInd(false);
    }
  };

  const openCreateSkill = () => {
    setEditingSkill(null);
    setSkillName('');
    setSkillCategory(skillCategoryFilter || 'PROFESSIONAL');
    setSkillDesc('');
    setSkillActive(true);
    setSkillModalOpen(true);
  };

  const openEditSkill = (sk: SkillRecord) => {
    setEditingSkill(sk);
    setSkillName(sk.name);
    setSkillCategory(sk.category);
    setSkillDesc(sk.description || '');
    setSkillActive(sk.isActive);
    setSkillModalOpen(true);
  };

  const saveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) {
      toast.error('Skill name is required');
      return;
    }
    setSavingSkill(true);
    try {
      if (editingSkill) {
        await api.patch(`/classifications/skills/${editingSkill.id}`, {
          name: skillName.trim(),
          category: skillCategory,
          description: skillDesc.trim() || undefined,
          isActive: skillActive,
        });
        toast.success('Skill updated');
      } else {
        await api.post('/classifications/skills', {
          name: skillName.trim(),
          category: skillCategory,
          description: skillDesc.trim() || undefined,
          isActive: skillActive,
        });
        toast.success('Skill created');
      }
      setSkillModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        'Failed to save skill',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setSavingSkill(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Industries & Skills"
        description="Centrally manage reusable industry categories, professional skills, and vocational handwork skills shared across Member Profiles and Jobs & Vacancies."
        badge={
          <Badge tone="gold">
            {industries.length} Industries · {skills.length} Skills
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadData} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={tab === 'industries' ? openCreateIndustry : openCreateSkill}
            >
              <Plus className="h-3.5 w-3.5" />
              {tab === 'industries' ? 'Add Industry' : 'Add Skill'}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#e4dfd3] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('industries')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              tab === 'industries'
                ? 'bg-[#063b20] text-white'
                : 'text-[#56635a] hover:text-[#16241b]'
            }`}
          >
            <Tags className="h-3.5 w-3.5" />
            Industries ({industries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('skills')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              tab === 'skills'
                ? 'bg-[#063b20] text-white'
                : 'text-[#56635a] hover:text-[#16241b]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Professional &amp; Vocational Skills ({skills.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search classifications..."
            className="w-56"
          />
          {tab === 'skills' && (
            <Select
              aria-label="Filter by skill category"
              value={skillCategoryFilter}
              onChange={(e) => setSkillCategoryFilter(e.target.value as SkillCategory | '')}
              className="w-48"
            >
              <option value="">All Skill Categories</option>
              <option value="PROFESSIONAL">Professional Skills</option>
              <option value="VOCATIONAL">Vocational &amp; Handwork</option>
            </Select>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingRows count={6} />
      ) : tab === 'industries' ? (
        industries.length === 0 ? (
          <EmptyState
            icon={<Tags className="h-6 w-6" />}
            title="No industries found"
            description="Create central industry categories for job listings and member profiles."
          />
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                  <th className="px-4 py-3">Industry Name</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece7dc]">
                {industries.map((ind) => (
                  <tr key={ind.id} className="hover:bg-[#faf7f0]">
                    <td className="px-4 py-3 font-semibold text-[#16241b]">{ind.name}</td>
                    <td className="px-4 py-3 text-[#56635a]">{ind.description || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={ind.isActive ? 'emerald' : 'neutral'}>
                        {ind.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditIndustry(ind)}
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : skills.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-6 w-6" />}
          title="No skills found"
          description="Create professional or vocational skills for member profiles and job listings."
        />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#e4dfd3] bg-[#f4efe4] text-[11px] uppercase tracking-wider text-[#56635a]">
                <th className="px-4 py-3">Skill Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece7dc]">
              {skills.map((sk) => (
                <tr key={sk.id} className="hover:bg-[#faf7f0]">
                  <td className="px-4 py-3 font-semibold text-[#16241b]">{sk.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={sk.category === 'PROFESSIONAL' ? 'gold' : 'emerald'}>
                      {sk.category === 'PROFESSIONAL' ? 'Professional' : 'Vocational'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-[#56635a]">{sk.description || '—'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={sk.isActive ? 'emerald' : 'neutral'}>
                      {sk.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditSkill(sk)}
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Industry Modal */}
      <Modal
        open={indModalOpen}
        onClose={() => !savingInd && setIndModalOpen(false)}
        title={editingIndustry ? 'Edit Industry' : 'Add Industry'}
      >
        <form onSubmit={saveIndustry} className="space-y-4">
          <div>
            <FieldLabel required>Industry Name</FieldLabel>
            <Input
              aria-label="Industry Name"
              value={indName}
              onChange={(e) => setIndName(e.target.value)}
              placeholder="e.g. Information Technology"
            />
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea
              rows={3}
              value={indDesc}
              onChange={(e) => setIndDesc(e.target.value)}
              placeholder="Optional description..."
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#16241b]">
            <input
              type="checkbox"
              checked={indActive}
              onChange={(e) => setIndActive(e.target.checked)}
              className="h-4 w-4 rounded border-[#d6cfc0] text-[#0a542d]"
            />
            Active (selectable in Member Profiles &amp; Job Listings)
          </label>
          <div className="flex justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIndModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={savingInd}>
              Save Industry
            </Button>
          </div>
        </form>
      </Modal>

      {/* Skill Modal */}
      <Modal
        open={skillModalOpen}
        onClose={() => !savingSkill && setSkillModalOpen(false)}
        title={editingSkill ? 'Edit Skill' : 'Add Skill'}
      >
        <form onSubmit={saveSkill} className="space-y-4">
          <div>
            <FieldLabel required>Skill Name</FieldLabel>
            <Input
              aria-label="Skill Name"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="e.g. Software Development or Plumbing"
            />
          </div>
          <div>
            <FieldLabel required>Category</FieldLabel>
            <Select
              aria-label="Category"
              value={skillCategory}
              onChange={(e) => setSkillCategory(e.target.value as SkillCategory)}
            >
              <option value="PROFESSIONAL">Professional Skill</option>
              <option value="VOCATIONAL">Vocational / Handwork Skill</option>
            </Select>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <Textarea
              rows={3}
              value={skillDesc}
              onChange={(e) => setSkillDesc(e.target.value)}
              placeholder="Optional description..."
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[#16241b]">
            <input
              type="checkbox"
              checked={skillActive}
              onChange={(e) => setSkillActive(e.target.checked)}
              className="h-4 w-4 rounded border-[#d6cfc0] text-[#0a542d]"
            />
            Active (selectable in Member Profiles &amp; Job Listings)
          </label>
          <div className="flex justify-end gap-2 border-t border-[#e4dfd3] pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSkillModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={savingSkill}>
              Save Skill
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
