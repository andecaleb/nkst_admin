import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ChurchesPage from '@/app/(admin)/churches/page';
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
});
