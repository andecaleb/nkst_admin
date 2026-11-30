import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ChurchesPage from '@/app/(admin)/churches/page';
import { ChurchOverviewView } from '@/components/churches/ChurchOverviewView';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import type { BranchPositionRecord, ChurchDetailRecord, MemberProfile } from '@/types/api';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const IKORODU_DETAIL: ChurchDetailRecord = {
  id: 'church-ikorodu',
  name: 'NKST Church Ikorodu',
  state: 'Lagos',
  lga: 'Ikorodu',
  town: 'Ikorodu',
  address: '14 Sagamu Road, Ikorodu',
  phones: ['+2348030000010'],
  email: 'ikorodu@nkst.org.ng',
  adminMemberId: 'admin-ik',
  isHeadquarters: false,
  status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  verifiedMemberCount: 7,
  marketplaceCount: 0,
  recentPosts: [],
  galleryPreview: [],
  recentResources: [],
};

const IKORODU_POSITIONS: BranchPositionRecord[] = [
  {
    id: 'pos-sp',
    title: 'Senior Pastor',
    description: 'Head pastor of the congregation',
    maxSeats: 1,
    seatLabel: '1',
    filled: 1,
    remaining: 0,
    isFull: true,
    permissions: ['branch.super_admin'],
    holders: [
      {
        assignmentId: 'asg-1',
        memberId: 'm-1',
        fullName: 'Rev. Aondowase Orngu',
        startedAt: '2026-01-05T00:00:00Z',
      },
    ],
  },
  {
    id: 'pos-elders',
    title: 'Elders',
    description: 'Congregation elders',
    maxSeats: null,
    seatLabel: 'Unlimited',
    filled: 1,
    remaining: null,
    isFull: false,
    permissions: [],
    holders: [
      {
        assignmentId: 'asg-2',
        memberId: 'm-2',
        fullName: 'Elder Terfa Tarka',
        startedAt: '2026-01-06T00:00:00Z',
      },
    ],
  },
];

const IKORODU_MEMBERS = [
  {
    id: 'm-1',
    churchId: 'church-ikorodu',
    gender: 'male',
    dateOfBirth: '1975-04-10',
    verificationState: 'verified',
  },
  {
    id: 'm-2',
    churchId: 'church-ikorodu',
    gender: 'female',
    dateOfBirth: '1998-06-15',
    verificationState: 'pending_verification',
  },
] as MemberProfile[];

describe('Integration: Churches Page Scoping (Church Admin vs HQ Admin)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows current church info, pastors/leadership, and member demographics directly for a Church Admin', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isPlatformAdmin: false,
      isChurchAdmin: true,
      can: () => true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches/church-ikorodu') return { data: IKORODU_DETAIL };
      if (path === '/branch/positions') return { data: IKORODU_POSITIONS };
      if (path === '/members') return { data: IKORODU_MEMBERS };
      return { data: [] };
    });

    render(
      <ToastProvider>
        <ChurchesPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('NKST Church Ikorodu')).toBeInTheDocument();
    expect(screen.getByText('14 Sagamu Road, Ikorodu')).toBeInTheDocument();

    // Pastors & Leadership visible on default tab
    expect(screen.getByText('Senior Pastor')).toBeInTheDocument();
    expect(screen.getByText('Rev. Aondowase Orngu')).toBeInTheDocument();
    expect(screen.getByText('Elder Terfa Tarka')).toBeInTheDocument();

    // Multi-church directory controls must NOT appear for Church Admin
    expect(screen.queryByPlaceholderText(/Search church name/i)).not.toBeInTheDocument();

    // Switch to Demographics tab and verify gender/verification/age breakdown
    await user.click(screen.getByRole('button', { name: /Demographics \(2\)/i }));
    expect(await screen.findByText('Gender Distribution')).toBeInTheDocument();
    expect(screen.getAllByText('1 (50%)')).toHaveLength(2);
    expect(screen.getByText('Young Adults (18–35)')).toBeInTheDocument();
    expect(screen.getByText('Adults (36–59)')).toBeInTheDocument();
  });

  it('shows the multi-church directory table for HQ Platform Admin', async () => {
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isPlatformAdmin: true,
      isChurchAdmin: false,
      can: () => false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches') return { data: [IKORODU_DETAIL], meta: { total: 1, page: 1, totalPages: 1 } };
      return { data: [] };
    });

    render(
      <ToastProvider>
        <ChurchesPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Churches & Congregations')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search church name/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Church/i })).toBeInTheDocument();
  });

  it('allows HQ Super Admin on individual church Recent Posts tab to view, flag, approve, reject, and delete posts', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isPlatformAdmin: true,
      isChurchAdmin: false,
      can: () => false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches/church-ikorodu') return { data: IKORODU_DETAIL };
      if (path === '/branches/church-ikorodu/positions') return { data: IKORODU_POSITIONS };
      if (path === '/members') return { data: IKORODU_MEMBERS };
      if (path === '/posts/admin/all') {
        return {
          data: [
            {
              id: 'post-1',
              authorId: 'm-1',
              churchId: 'church-ikorodu',
              type: 'text',
              category: 'notice',
              audience: 'church',
              body: 'Youth fellowship starts 5pm.',
              status: 'pending_review',
              isOfficial: false,
              isPinned: false,
              createdAt: '2026-11-30T10:00:00Z',
              author: {
                id: 'm-1',
                fullName: 'Terfa Tarka',
                churchId: 'church-ikorodu',
                isVerified: true,
                verificationBadge: 'Verified',
                profileVisibility: 'public',
              },
            },
          ],
        };
      }
      return { data: [] };
    });

    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { id: 'rep-1' } });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} });
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({ data: {} });

    render(
      <ToastProvider>
        <ChurchOverviewView churchId="church-ikorodu" />
      </ToastProvider>,
    );

    expect(await screen.findByText('NKST Church Ikorodu')).toBeInTheDocument();
    // Super Admin sees church leadership too
    expect(screen.getByText('Senior Pastor')).toBeInTheDocument();

    // Switch to Recent Posts tab
    await user.click(screen.getByRole('button', { name: /Recent Posts \(1\)/i }));
    expect(await screen.findByText('Youth fellowship starts 5pm.')).toBeInTheDocument();

    // Flag post
    await user.click(screen.getByRole('button', { name: /^Flag$/i }));
    expect(await screen.findByText('Flag Post')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Flag Details'), 'Needs HQ review.');
    await user.click(screen.getByRole('button', { name: /Submit Flag/i }));
    expect(postSpy).toHaveBeenCalledWith('/posts/reports', {
      subjectType: 'post',
      subjectId: 'post-1',
      reason: 'inappropriate',
      detail: 'Needs HQ review.',
    });

    // View post modal
    await user.click(screen.getByRole('button', { name: /^View$/i }));
    expect(await screen.findByText('Post Preview & Moderation')).toBeInTheDocument();

    // Approve post from modal
    const approveButtons = screen.getAllByRole('button', { name: /^Approve$/i });
    await user.click(approveButtons[approveButtons.length - 1]);
    expect(patchSpy).toHaveBeenCalledWith('/posts/post-1/moderate', { action: 'approve' });

    // Delete post
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Delete/i }));
    expect(deleteSpy).toHaveBeenCalledWith('/posts/post-1');
  });

  it('shows searchable member dropdown with name, phone, gender/title, and avatar in Assign Sole Church Admin modal', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isPlatformAdmin: true,
      isChurchAdmin: false,
      can: () => false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches/church-ikorodu') return { data: IKORODU_DETAIL };
      if (path === '/branches/church-ikorodu/positions') return { data: IKORODU_POSITIONS };
      if (path === '/members') {
        return {
          data: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              fullName: 'Elder Terfa Tarka',
              phone: '+2348031234567',
              gender: 'male',
              churchPosition: 'Elder',
              photoUrl: 'https://cdn.nkst.org/terfa.jpg',
              churchId: 'church-ikorodu',
              verificationState: 'verified',
            },
            {
              id: '22222222-2222-4222-8222-222222222222',
              fullName: 'Deaconess Dooshima Tarkaa',
              phone: '+2348099988776',
              gender: 'female',
              churchPosition: 'Deaconess',
              churchId: 'church-ikorodu',
              verificationState: 'verified',
            },
          ],
        };
      }
      return { data: [] };
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValueOnce({ data: {} });

    render(
      <ToastProvider>
        <ChurchOverviewView churchId="church-ikorodu" />
      </ToastProvider>,
    );

    await screen.findByText('NKST Church Ikorodu');
    await user.click(screen.getByRole('button', { name: /Assign Admin/i }));
    expect(await screen.findByText('Assign Sole Church Admin')).toBeInTheDocument();

    // Open member dropdown
    await user.click(screen.getByRole('button', { name: /Select Church Member/i }));
    const listbox = screen.getByRole('listbox', { name: 'Church members list' });
    expect(within(listbox).getByText('Elder Terfa Tarka')).toBeInTheDocument();
    expect(within(listbox).getByText(/\+2348031234567 · Male/)).toBeInTheDocument();
    expect(within(listbox).getByText(/\+2348099988776 · Female/)).toBeInTheDocument();
    expect(within(listbox).getByAltText('Elder Terfa Tarka')).toHaveAttribute(
      'src',
      'https://cdn.nkst.org/terfa.jpg',
    );

    await user.click(within(listbox).getByRole('option', { name: /Deaconess Dooshima Tarkaa/i }));
    await user.click(screen.getByRole('button', { name: /Assign Church Admin/i }));

    expect(patchSpy).toHaveBeenCalledWith('/churches/church-ikorodu/admin', {
      memberId: '22222222-2222-4222-8222-222222222222',
    });
  });

  it('paginates (10/20/30/50 per page) with total pages and sorts items on each church detail tab', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isPlatformAdmin: true,
      isChurchAdmin: false,
      can: () => false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    const twelvePosts = Array.from({ length: 12 }, (_, idx) => ({
      id: `post-${idx + 1}`,
      authorId: 'm-1',
      churchId: 'church-ikorodu',
      type: 'text',
      category: 'notice',
      audience: 'church',
      body: `Church Post #${String(idx + 1).padStart(2, '0')}`,
      status: 'approved',
      isOfficial: false,
      isPinned: false,
      createdAt: `2026-11-${String(10 + idx).padStart(2, '0')}T10:00:00Z`,
      author: {
        id: 'm-1',
        fullName: idx === 0 ? 'Alpha Author' : 'Zeta Author',
        churchId: 'church-ikorodu',
        isVerified: true,
        verificationBadge: 'Verified',
        profileVisibility: 'public',
      },
    }));

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches/church-ikorodu') return { data: IKORODU_DETAIL };
      if (path === '/branches/church-ikorodu/positions') return { data: IKORODU_POSITIONS };
      if (path === '/members') return { data: IKORODU_MEMBERS };
      if (path === '/posts/admin/all') return { data: twelvePosts };
      return { data: [] };
    });

    render(
      <ToastProvider>
        <ChurchOverviewView churchId="church-ikorodu" />
      </ToastProvider>,
    );

    await screen.findByText('NKST Church Ikorodu');

    // Leadership tab has 10/20/30/50 per-page selector and sort selector
    const leaderPerPage = screen.getByLabelText('positions per page');
    expect(within(leaderPerPage).getByRole('option', { name: '10 / page' })).toBeInTheDocument();
    expect(within(leaderPerPage).getByRole('option', { name: '20 / page' })).toBeInTheDocument();
    expect(within(leaderPerPage).getByRole('option', { name: '30 / page' })).toBeInTheDocument();
    expect(within(leaderPerPage).getByRole('option', { name: '50 / page' })).toBeInTheDocument();
    expect(screen.getByLabelText('Sort positions')).toBeInTheDocument();

    // Recent Posts tab with 12 posts: Page 1 of 2 at 10/page, Page 1 of 1 at 20/page
    await user.click(screen.getByRole('button', { name: /Recent Posts \(12\)/i }));
    expect(await screen.findByText('Church Post #12')).toBeInTheDocument();
    expect(screen.queryByText('Church Post #01')).not.toBeInTheDocument();
    expect(
      screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Page 1 of 2 (12 total)'),
    ).toBeInTheDocument();

    // Sort Oldest First -> Post #01 moves to page 1
    await user.selectOptions(screen.getByLabelText('Sort posts'), 'date_asc');
    expect(screen.getByText('Church Post #01')).toBeInTheDocument();

    // Switch to 20 / page -> Page 1 of 1 and all 12 posts shown
    await user.selectOptions(screen.getByLabelText('posts per page'), '20');
    expect(
      screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Page 1 of 1 (12 total)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Church Post #12')).toBeInTheDocument();
  });
});
