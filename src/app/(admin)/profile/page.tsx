'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Save, Wrench, Building2, CheckCircle2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  LoadingRows,
  PageHeader,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import type {
  EmploymentStatus,
  IndustryRecord,
  MemberProfile,
  MemberSkillRecord,
  SkillExperienceLevel,
  SkillRecord,
} from '@/types/api';

export default function ProfileSettingsPage() {
  const { member: authMember } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [industries, setIndustries] = useState<IndustryRecord[]>([]);
  const [skills, setSkills] = useState<SkillRecord[]>([]);

  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus | ''>('');
  const [selectedIndustryIds, setSelectedIndustryIds] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<Record<string, MemberSkillRecord>>({});

  const loadProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, indRes, skillRes] = await Promise.all([
        api.get<MemberProfile>('/members/me'),
        api.get<IndustryRecord[]>('/classifications/industries'),
        api.get<SkillRecord[]>('/classifications/skills'),
      ]);
      const me = meRes.data;
      setProfile(me);
      setEmploymentStatus(me.employmentStatus || '');
      setSelectedIndustryIds((me.industries || []).map((i) => i.id));

      const map: Record<string, MemberSkillRecord> = {};
      (me.skills || []).forEach((s) => {
        map[s.skillId] = {
          skillId: s.skillId,
          experienceLevel: s.experienceLevel ?? 'INTERMEDIATE',
          yearsOfExperience: s.yearsOfExperience ?? undefined,
          certifications: s.certifications ?? '',
          description: s.description ?? '',
        };
      });
      setSelectedSkills(map);

      setIndustries(Array.isArray(indRes.data) ? indRes.data : []);
      setSkills(Array.isArray(skillRes.data) ? skillRes.data : []);
    } catch (err) {
      toast.error(
        'Failed to load profile settings',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  const toggleIndustry = (id: string) => {
    setSelectedIndustryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSkill = (skill: SkillRecord) => {
    setSelectedSkills((prev) => {
      const next = { ...prev };
      if (next[skill.id]) {
        delete next[skill.id];
      } else {
        next[skill.id] = {
          skillId: skill.id,
          experienceLevel: 'INTERMEDIATE',
          yearsOfExperience: undefined,
          certifications: '',
          description: '',
        };
      }
      return next;
    });
  };

  const updateSkillDetail = (
    skillId: string,
    patch: Partial<MemberSkillRecord>,
  ) => {
    setSelectedSkills((prev) => ({
      ...prev,
      [skillId]: {
        ...prev[skillId],
        ...patch,
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/members/me', {
        employmentStatus: employmentStatus || undefined,
        industryIds: selectedIndustryIds,
        skills: Object.values(selectedSkills).map((s) => ({
          skillId: s.skillId,
          experienceLevel: s.experienceLevel || undefined,
          yearsOfExperience:
            s.yearsOfExperience !== undefined && s.yearsOfExperience !== null
              ? Number(s.yearsOfExperience)
              : undefined,
          certifications: s.certifications?.trim() || undefined,
          description: s.description?.trim() || undefined,
        })),
      });
      toast.success('Profile settings updated', 'Your employment status, industries, and skills have been saved.');
      await loadProfileData();
    } catch (err) {
      toast.error(
        'Failed to update profile',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingRows count={6} />;
  }

  const professionalSkills = skills.filter((s) => s.category === 'PROFESSIONAL');
  const vocationalSkills = skills.filter((s) => s.category === 'VOCATIONAL');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile Settings & Skills"
        description={`Manage your employment status, industries, and professional/vocational competencies for ${profile?.fullName || authMember?.fullName || 'your account'}.`}
        badge={<Badge tone="gold">{profile?.church?.name || 'NKST Member'}</Badge>}
      />

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
            <Building2 className="h-4 w-4 text-[#d48a1f]" />
            Employment Status
          </div>
          <div className="max-w-md">
            <FieldLabel>Current Employment Status</FieldLabel>
            <Select
              aria-label="Current Employment Status"
              value={employmentStatus}
              onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus | '')}
            >
              <option value="">Not Specified</option>
              <option value="EMPLOYED">Employed (or Self-Employed)</option>
              <option value="UNEMPLOYED">Unemployed (Not Actively Seeking)</option>
              <option value="SEEKING_EMPLOYMENT">Seeking Employment (Actively Looking)</option>
            </Select>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
              <Briefcase className="h-4 w-4 text-[#d48a1f]" />
              Industries ({selectedIndustryIds.length} selected)
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {industries.map((ind) => {
              const active = selectedIndustryIds.includes(ind.id);
              return (
                <button
                  key={ind.id}
                  type="button"
                  onClick={() => toggleIndustry(ind.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-[#0a542d] bg-[#0a542d] text-white'
                      : 'border-[#dad3c4] bg-[#faf7f0] text-[#16241b] hover:border-[#d48a1f]'
                  }`}
                >
                  {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {ind.name}
                </button>
              );
            })}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
              <Briefcase className="h-4 w-4 text-[#d48a1f]" />
              Professional Skills
            </div>
            <div className="flex flex-wrap gap-2">
              {professionalSkills.map((sk) => {
                const active = Boolean(selectedSkills[sk.id]);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#d48a1f] bg-[#fef6e6] text-[#9b5f0d]'
                        : 'border-[#dad3c4] bg-white text-[#16241b] hover:border-[#d48a1f]'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
              <Wrench className="h-4 w-4 text-[#0a542d]" />
              Vocational &amp; Handwork Skills
            </div>
            <div className="flex flex-wrap gap-2">
              {vocationalSkills.map((sk) => {
                const active = Boolean(selectedSkills[sk.id]);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#0a542d] bg-[#eaf6ee] text-[#0a542d]'
                        : 'border-[#dad3c4] bg-white text-[#16241b] hover:border-[#0a542d]'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {Object.keys(selectedSkills).length > 0 && (
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#063b20]">
              Selected Skill Details (Optional)
            </h3>
            <div className="space-y-3">
              {Object.values(selectedSkills).map((entry) => {
                const meta = skills.find((s) => s.id === entry.skillId);
                return (
                  <div
                    key={entry.skillId}
                    className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#16241b]">
                        {meta?.name || entry.skillId}
                      </span>
                      <Badge tone={meta?.category === 'PROFESSIONAL' ? 'gold' : 'emerald'}>
                        {meta?.category === 'PROFESSIONAL' ? 'Professional' : 'Vocational'}
                      </Badge>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <FieldLabel>Experience Level</FieldLabel>
                        <Select
                          value={entry.experienceLevel || ''}
                          onChange={(e) =>
                            updateSkillDetail(entry.skillId, {
                              experienceLevel:
                                (e.target.value as SkillExperienceLevel) || undefined,
                            })
                          }
                        >
                          <option value="BEGINNER">Beginner</option>
                          <option value="INTERMEDIATE">Intermediate</option>
                          <option value="EXPERT">Expert</option>
                        </Select>
                      </div>
                      <div>
                        <FieldLabel>Years of Experience</FieldLabel>
                        <Input
                          type="number"
                          min={0}
                          max={60}
                          value={entry.yearsOfExperience ?? ''}
                          onChange={(e) =>
                            updateSkillDetail(entry.skillId, {
                              yearsOfExperience: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            })
                          }
                        />
                      </div>
                      <div>
                        <FieldLabel>Certifications</FieldLabel>
                        <Input
                          value={entry.certifications || ''}
                          onChange={(e) =>
                            updateSkillDetail(entry.skillId, {
                              certifications: e.target.value,
                            })
                          }
                          placeholder="e.g. COREN, Trade Test..."
                        />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Brief Experience Description</FieldLabel>
                      <Textarea
                        rows={2}
                        value={entry.description || ''}
                        onChange={(e) =>
                          updateSkillDetail(entry.skillId, {
                            description: e.target.value,
                          })
                        }
                        placeholder="Summarize your practical experience..."
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={saving}>
            <Save className="h-4 w-4" />
            Save Profile Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
