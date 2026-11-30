'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  BookOpenCheck,
  Briefcase,
  Building2,
  FileCheck2,
  Flag,
  RefreshCw,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import {
  Badge,
  Button,
  Card,
  LoadingRows,
  PageHeader,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatEnumLabel } from '@/lib/format';
import type {
  AdminCounts,
  BranchPositionRecord,
  ChurchRecord,
  FulfilmentOrderRecord,
  GroupRecord,
  JobListingRecord,
  MemberProfile,
  PostRecord,
  ResourceRecord,
  VerificationRequestRecord,
} from '@/types/api';

interface WallboardTileProps {
  title: string;
  figure: number | string;
  subtitle: string;
  href: string;
  linkLabel: string;
  icon: React.ReactNode;
  accent?: 'emerald' | 'gold' | 'amber' | 'danger';
}

function WallboardTile({
  title,
  figure,
  subtitle,
  href,
  linkLabel,
  icon,
  accent = 'emerald',
}: WallboardTileProps) {
  const accentStyles: Record<NonNullable<WallboardTileProps['accent']>, string> = {
    emerald: 'bg-[#eaf6ee] text-[#0a542d] border-[#1e7e45]/25',
    gold: 'bg-[#fef6e6] text-[#b57012] border-[#d48a1f]/30',
    amber: 'bg-[#fff4de] text-[#a96910] border-[#e5a435]/35',
    danger: 'bg-[#fdeceb] text-[#9c261d] border-[#b83227]/30',
  };

  return (
    <Card className="p-5 flex flex-col justify-between gap-4 hover:border-[#d48a1f]/60 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#56635a]">
          {title}
        </span>
        <Link
          href={href}
          aria-label={linkLabel}
          title={linkLabel}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dad3c4] bg-[#faf7f0] text-[#063b20] hover:border-[#d48a1f] hover:bg-[#fef6e6] hover:text-[#9b5f0d] transition-colors"
        >
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="flex items-center gap-4">
        <div
          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border ${accentStyles[accent]}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-3xl font-extrabold tracking-tight text-[#16241b] leading-none">
            {figure}
          </p>
          <p className="mt-1.5 text-xs text-[#56635a] leading-snug">{subtitle}</p>
        </div>
      </div>
    </Card>
  );
}

export default function WallboardPage() {
  const {
    member,
    isHqAdmin,
    isChurchAdmin,
    administeredChurchIds,
    scopedChurchId,
  } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<AdminCounts | null>(null);
  const [churches, setChurches] = useState<ChurchRecord[]>([]);
  const [membersList, setMembersList] = useState<MemberProfile[]>([]);
  const [membersTotal, setMembersTotal] = useState(0);
  const [jobs, setJobs] = useState<JobListingRecord[]>([]);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [marketListings, setMarketListings] = useState<ResourceRecord[]>([]);
  const [marketOrders, setMarketOrders] = useState<FulfilmentOrderRecord[]>([]);
  const [verificationQueue, setVerificationQueue] = useState<VerificationRequestRecord[]>([]);
  const [postsTotal, setPostsTotal] = useState(0);
  const [pendingPostsCount, setPendingPostsCount] = useState(0);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [branchPositions, setBranchPositions] = useState<BranchPositionRecord[]>([]);

  const activeChurchId = scopedChurchId || administeredChurchIds[0] || member?.churchId;

  const loadWallboard = useCallback(async () => {
    setLoading(true);
    try {
      const [
        countsRes,
        churchesRes,
        membersRes,
        jobsRes,
        listingsRes,
        ordersRes,
        verifRes,
        postsRes,
        groupsRes,
        positionsRes,
      ] = await Promise.all([
        api.get<AdminCounts>('/audit/counts').catch(() => ({ data: null as AdminCounts | null })),
        api
          .get<ChurchRecord[]>('/churches', { page: 1, limit: 100 })
          .catch(() => ({ data: [] as ChurchRecord[] })),
        api
          .get<MemberProfile[]>('/members', {
            churchId: isHqAdmin ? undefined : activeChurchId,
            page: 1,
            limit: 100,
          })
          .catch(() => ({ data: [] as MemberProfile[], meta: { total: 0 } })),
        api
          .get<JobListingRecord[]>('/jobs/admin', {
            churchId: isHqAdmin ? undefined : activeChurchId,
            page: 1,
            limit: 100,
          })
          .catch(() => ({ data: [] as JobListingRecord[], meta: { total: 0 } })),
        api
          .get<ResourceRecord[]>('/marketplace/listings', {
            churchId: isHqAdmin ? undefined : activeChurchId,
          })
          .catch(() => ({ data: [] as ResourceRecord[] })),
        api
          .get<FulfilmentOrderRecord[]>('/marketplace/fulfilment-pool')
          .catch(() => ({ data: [] as FulfilmentOrderRecord[] })),
        api
          .get<VerificationRequestRecord[]>('/verification/queue', {
            churchId: isHqAdmin ? undefined : activeChurchId,
          })
          .catch(() => ({ data: [] as VerificationRequestRecord[] })),
        api
          .get<PostRecord[]>('/posts/admin/all', {
            churchId: isHqAdmin ? undefined : activeChurchId,
            page: 1,
            limit: 100,
          })
          .catch(() => ({ data: [] as PostRecord[], meta: { total: 0 } })),
        api
          .get<GroupRecord[]>('/groups', {
            churchId: isHqAdmin ? undefined : activeChurchId,
            page: 1,
            limit: 100,
          })
          .catch(() => ({ data: [] as GroupRecord[] })),
        !isHqAdmin && activeChurchId
          ? api
              .get<BranchPositionRecord[]>(`/branches/${activeChurchId}/positions`)
              .catch(() => ({ data: [] as BranchPositionRecord[] }))
          : Promise.resolve({ data: [] as BranchPositionRecord[] }),
      ]);

      setCounts(countsRes.data);

      const rawChurches = Array.isArray(churchesRes.data) ? churchesRes.data : [];
      setChurches(
        isHqAdmin
          ? rawChurches
          : rawChurches.filter((c) => administeredChurchIds.includes(c.id)),
      );

      const rawMembers = Array.isArray(membersRes.data) ? membersRes.data : [];
      setMembersList(rawMembers);
      setMembersTotal(membersRes.meta?.total ?? rawMembers.length);

      const rawJobs = Array.isArray(jobsRes.data) ? jobsRes.data : [];
      setJobs(rawJobs);
      setJobsTotal(jobsRes.meta?.total ?? rawJobs.length);

      const rawListings = Array.isArray(listingsRes.data) ? listingsRes.data : [];
      setMarketListings(
        isHqAdmin
          ? rawListings
          : rawListings.filter((l) => administeredChurchIds.includes(l.churchId)),
      );

      const rawOrders = Array.isArray(ordersRes.data) ? ordersRes.data : [];
      setMarketOrders(
        isHqAdmin
          ? rawOrders
          : rawOrders.filter((o) => administeredChurchIds.includes(o.churchId)),
      );

      const rawVerif = Array.isArray(verifRes.data) ? verifRes.data : [];
      setVerificationQueue(
        isHqAdmin
          ? rawVerif
          : rawVerif.filter((v) => administeredChurchIds.includes(v.churchId)),
      );

      const rawPosts = Array.isArray(postsRes.data) ? postsRes.data : [];
      setPostsTotal(postsRes.meta?.total ?? rawPosts.length);
      setPendingPostsCount(rawPosts.filter((p) => p.status === 'pending_review').length);

      setGroups(Array.isArray(groupsRes.data) ? groupsRes.data : []);
      setBranchPositions(Array.isArray(positionsRes.data) ? positionsRes.data : []);
    } catch (err) {
      toast.error(
        'Failed to load wallboard',
        err instanceof ApiError ? err.message : undefined,
      );
    } finally {
      setLoading(false);
    }
  }, [isHqAdmin, activeChurchId, administeredChurchIds, toast]);

  useEffect(() => {
    loadWallboard();
  }, [loadWallboard]);

  const memberStats = useMemo(() => {
    if (isHqAdmin && counts?.membersByVerificationState?.length) {
      const total = counts.membersByVerificationState.reduce((s, i) => s + i.count, 0);
      const verified =
        counts.membersByVerificationState.find((i) => i.verificationState === 'verified')?.count ??
        0;
      const pending =
        counts.membersByVerificationState.find(
          (i) => i.verificationState === 'pending_verification',
        )?.count ?? 0;
      return { total: Math.max(total, membersTotal), verified, pending };
    }
    const verified = membersList.filter((m) => m.verificationState === 'verified').length;
    const pending = membersList.filter(
      (m) => m.verificationState === 'pending_verification',
    ).length;
    return { total: membersTotal || membersList.length, verified, pending };
  }, [isHqAdmin, counts, membersList, membersTotal]);

  const employmentBreakdown = useMemo(() => {
    const employed = membersList.filter((m) => m.employmentStatus === 'EMPLOYED').length;
    const seeking = membersList.filter((m) => m.employmentStatus === 'SEEKING_EMPLOYMENT').length;
    const unemployed = membersList.filter((m) => m.employmentStatus === 'UNEMPLOYED').length;
    const male = membersList.filter((m) => m.gender === 'male').length;
    const female = membersList.filter((m) => m.gender === 'female').length;
    return { employed, seeking, unemployed, male, female };
  }, [membersList]);

  const jobStats = useMemo(() => {
    const published = jobs.filter((j) => j.status === 'PUBLISHED').length;
    const pending = jobs.filter(
      (j) => j.status === 'PENDING_REVIEW' || j.status === 'NEEDS_INFORMATION',
    ).length;
    const openUntilFilled = jobs.filter((j) => !j.deadline).length;
    return { total: jobsTotal || jobs.length, published, pending, openUntilFilled };
  }, [jobs, jobsTotal]);

  const catechismCount = useMemo(
    () => verificationQueue.filter((v) => v.pathway === 'catechism').length,
    [verificationQueue],
  );

  const churchNameById = useMemo(() => {
    const map: Record<string, string> = {};
    churches.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [churches]);

  const activeLeadersCount = useMemo(
    () => branchPositions.reduce((sum, p) => sum + p.filled, 0),
    [branchPositions],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={isHqAdmin ? 'Central NKST Wallboard' : 'Congregation Wallboard'}
        description={
          isHqAdmin
            ? 'Live community-wide operational figures across all registered NKST churches, member demographics, jobs, marketplace, catechisms, and content.'
            : `Live congregation metrics for ${member?.church?.name || churches[0]?.name || 'your church'} across members, leadership, jobs, catechisms, and marketplace.`
        }
        badge={
          <Badge tone={isHqAdmin ? 'gold' : 'emerald'}>
            <Activity className="h-3 w-3" />
            {isHqAdmin ? 'Central HQ View' : 'Church Admin View'}
          </Badge>
        }
        actions={
          <Button variant="secondary" size="sm" onClick={loadWallboard} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {loading ? (
        <LoadingRows count={6} />
      ) : (
        <>
          {/* Primary Wallboard KPI Tiles with Large Icons + Direct Route Icon Buttons */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <WallboardTile
              title={isHqAdmin ? 'Member Demographics' : 'Congregation Members'}
              figure={memberStats.total}
              subtitle={`${memberStats.verified} verified · ${employmentBreakdown.seeking} seeking employment`}
              href="/members"
              linkLabel="Go to Members & RBAC"
              accent="emerald"
              icon={<Users className="h-9 w-9" />}
            />

            <WallboardTile
              title="Job Postings & Vacancies"
              figure={jobStats.total}
              subtitle={`${jobStats.published} published · ${jobStats.pending} pending · ${jobStats.openUntilFilled} open`}
              href="/jobs"
              linkLabel="Go to Jobs & Vacancies"
              accent="gold"
              icon={<Briefcase className="h-9 w-9" />}
            />

            <WallboardTile
              title="Marketplace Items"
              figure={marketListings.length}
              subtitle={`${marketOrders.length} active fulfilment order(s)`}
              href="/marketplace"
              linkLabel="Go to Marketplace"
              accent="emerald"
              icon={<Store className="h-9 w-9" />}
            />

            <WallboardTile
              title="Catechisms & Verification"
              figure={verificationQueue.length}
              subtitle={`${catechismCount} catechism pathway · ${memberStats.pending} pending review`}
              href="/verification"
              linkLabel="Go to Verification Queue"
              accent="amber"
              icon={<BookOpenCheck className="h-9 w-9" />}
            />

            {isHqAdmin ? (
              <WallboardTile
                title="Registered Churches"
                figure={counts?.totalChurches ?? churches.length}
                subtitle={`${counts?.membersByState?.length ?? 0} states represented`}
                href="/churches"
                linkLabel="Go to Registered Churches"
                accent="gold"
                icon={<Building2 className="h-9 w-9" />}
              />
            ) : (
              <WallboardTile
                title="Pastors & Church Leaders"
                figure={activeLeadersCount}
                subtitle={`Across ${branchPositions.length} active church position(s)`}
                href="/churches"
                linkLabel="Go to Church Overview"
                accent="gold"
                icon={<UserCheck className="h-9 w-9" />}
              />
            )}

            <WallboardTile
              title="Community Posts"
              figure={postsTotal}
              subtitle={`${pendingPostsCount} post(s) awaiting moderation`}
              href="/moderation/posts"
              linkLabel="Go to All Posts"
              accent="emerald"
              icon={<FileCheck2 className="h-9 w-9" />}
            />

            <WallboardTile
              title="Open Content Reports"
              figure={counts?.openReports ?? 0}
              subtitle="Flagged posts, comments & photos"
              href="/moderation/reports"
              linkLabel="Go to Content Reports"
              accent={(counts?.openReports ?? 0) > 0 ? 'danger' : 'emerald'}
              icon={<Flag className="h-9 w-9" />}
            />

            <WallboardTile
              title="Fellowships & Groups"
              figure={groups.length}
              subtitle={isHqAdmin ? 'Across national & church scopes' : 'Active congregation groups'}
              href="/groups"
              linkLabel="Go to Groups"
              accent="gold"
              icon={<UsersRound className="h-9 w-9" />}
            />
          </div>

          {/* Role-Specific Demographics & Breakdown Panels */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#063b20]">
                  Member Employment &amp; Gender Demographics
                </h2>
                <Link
                  href="/members"
                  aria-label="Inspect member demographics"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dad3c4] text-[#063b20] hover:bg-[#faf7f0]"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-3">
                  <p className="text-[#56635a]">Employed</p>
                  <p className="mt-1 text-xl font-bold text-[#0a542d]">
                    {employmentBreakdown.employed}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-3">
                  <p className="text-[#56635a]">Seeking Employment</p>
                  <p className="mt-1 text-xl font-bold text-[#b57012]">
                    {employmentBreakdown.seeking}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e4dfd3] bg-[#faf7f0] p-3">
                  <p className="text-[#56635a]">Unemployed</p>
                  <p className="mt-1 text-xl font-bold text-[#56635a]">
                    {employmentBreakdown.unemployed}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone="neutral">Male: {employmentBreakdown.male}</Badge>
                <Badge tone="neutral">Female: {employmentBreakdown.female}</Badge>
                <Badge tone="emerald">Verified: {memberStats.verified}</Badge>
                <Badge tone="amber">Pending Verification: {memberStats.pending}</Badge>
              </div>
            </Card>

            {isHqAdmin ? (
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#063b20]">
                    Registered Churches Breakdown
                  </h2>
                  <Link
                    href="/churches"
                    aria-label="View all registered churches"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dad3c4] text-[#063b20] hover:bg-[#faf7f0]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                {counts?.membersByChurch && counts.membersByChurch.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {counts.membersByChurch.map((row) => (
                      <div
                        key={row.churchId}
                        className="flex items-center justify-between rounded-lg border border-[#ece7dc] bg-[#faf7f0] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#16241b] truncate">
                          {churchNameById[row.churchId] || row.churchId}
                        </span>
                        <Badge tone="gold">{row.count} members</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#56635a]">
                    {churches.length} registered NKST congregation(s) loaded.
                  </p>
                )}
              </Card>
            ) : (
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#063b20]">
                    Congregation Leadership &amp; Positions
                  </h2>
                  <Link
                    href="/branch/positions"
                    aria-label="Manage branch positions"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dad3c4] text-[#063b20] hover:bg-[#faf7f0]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                {branchPositions.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {branchPositions.map((pos) => (
                      <div
                        key={pos.id}
                        className="flex items-center justify-between rounded-lg border border-[#ece7dc] bg-[#faf7f0] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#16241b]">{pos.title}</span>
                        <Badge tone={pos.filled > 0 ? 'emerald' : 'neutral'}>
                          {pos.filled} assigned ({pos.seatLabel})
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#56635a]">
                    No active branch positions configured yet for{' '}
                    {member?.church?.name || 'your congregation'}.
                  </p>
                )}
              </Card>
            )}
          </div>

          {isChurchAdmin && !isHqAdmin && counts?.membersByVerificationState && (
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#063b20] inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#d48a1f]" />
                  Congregation Verification Summary
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {counts.membersByVerificationState.map((s) => (
                    <Badge key={s.verificationState} tone="neutral">
                      {formatEnumLabel(s.verificationState)}: {s.count}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
