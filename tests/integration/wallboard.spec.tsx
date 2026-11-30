import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import WallboardPage from '@/app/(admin)/wallboard/page';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('Integration: Wallboard Page (HQ Admin vs Church Admin)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Central NKST Wallboard for HQ Admin with Registered Churches, Demographics, Jobs, Marketplace, Catechisms, and SVG navigation links', async () => {
    mockUseAuth.mockReturnValue({
      member: { id: 'hq-1', firstName: 'HQ', fullName: 'HQ Admin', churchId: 'church-hq' },
      isHqAdmin: true,
      isChurchAdmin: false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/audit/counts') {
        return {
          data: {
            totalChurches: 4,
            openReports: 2,
            membersByVerificationState: [
              { verificationState: 'verified', count: 14 },
              { verificationState: 'pending_verification', count: 3 },
            ],
            membersByState: [{ state: 'Benue', count: 10 }, { state: 'Lagos', count: 7 }],
            membersByChurch: [{ churchId: 'church-ikorodu', count: 8 }],
          },
        };
      }
      if (path === '/churches') {
        return { data: [{ id: 'church-ikorodu', name: 'NKST Church Ikorodu' }] };
      }
      if (path === '/members') {
        return {
          data: [
            { id: 'm1', gender: 'male', employmentStatus: 'SEEKING_EMPLOYMENT', verificationState: 'verified' },
            { id: 'm2', gender: 'female', employmentStatus: 'EMPLOYED', verificationState: 'verified' },
          ],
          meta: { total: 17 },
        };
      }
      if (path === '/jobs/admin') {
        return {
          data: [{ id: 'j1', status: 'PUBLISHED', deadline: null }],
          meta: { total: 5 },
        };
      }
      if (path === '/marketplace/listings') {
        return { data: [{ id: 'r1', churchId: 'church-ikorodu' }] };
      }
      if (path === '/marketplace/fulfilment-pool') {
        return { data: [{ id: 'o1', churchId: 'church-ikorodu' }] };
      }
      if (path === '/verification/queue') {
        return { data: [{ id: 'v1', pathway: 'catechism', churchId: 'church-ikorodu' }] };
      }
      if (path === '/posts/admin/all') {
        return { data: [{ id: 'p1', status: 'pending_review' }], meta: { total: 40 } };
      }
      if (path === '/groups') {
        return { data: [{ id: 'g1' }, { id: 'g2' }] };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <WallboardPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Central NKST Wallboard')).toBeInTheDocument();
    expect(screen.getByText('Registered Churches')).toBeInTheDocument();
    expect(screen.getByText('Member Demographics')).toBeInTheDocument();
    expect(screen.getByText('Job Postings & Vacancies')).toBeInTheDocument();
    expect(screen.getByText('Marketplace Items')).toBeInTheDocument();
    expect(screen.getByText('Catechisms & Verification')).toBeInTheDocument();

    // Direct SVG link buttons pointing to target module pages
    expect(screen.getByRole('link', { name: 'Go to Members & RBAC' })).toHaveAttribute('href', '/members');
    expect(screen.getByRole('link', { name: 'Go to Jobs & Vacancies' })).toHaveAttribute('href', '/jobs');
    expect(screen.getByRole('link', { name: 'Go to Marketplace' })).toHaveAttribute('href', '/marketplace');
    expect(screen.getByRole('link', { name: 'Go to Verification Queue' })).toHaveAttribute('href', '/verification');
    expect(screen.getByRole('link', { name: 'Go to Registered Churches' })).toHaveAttribute('href', '/churches');
  });

  it('renders Congregation Wallboard for Church Admin with Pastors & Church Leaders instead of global Registered Churches', async () => {
    mockUseAuth.mockReturnValue({
      member: {
        id: 'ca-1',
        firstName: 'Rev',
        fullName: 'Rev. Terna',
        churchId: 'church-ikorodu',
        church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
      },
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/branches/church-ikorodu/positions') {
        return {
          data: [
            { id: 'pos-1', title: 'Senior Pastor', filled: 1, seatLabel: '1 / 1' },
            { id: 'pos-2', title: 'Catechism Leader', filled: 2, seatLabel: '2 / 3' },
          ],
        };
      }
      if (path === '/members') {
        return {
          data: [{ id: 'm1', gender: 'male', employmentStatus: 'EMPLOYED', verificationState: 'verified' }],
          meta: { total: 8 },
        };
      }
      return { data: [], meta: { total: 0 } };
    });

    render(
      <ToastProvider>
        <WallboardPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Congregation Wallboard')).toBeInTheDocument();
    expect(screen.getByText('Pastors & Church Leaders')).toBeInTheDocument();
    expect(screen.getByText('Senior Pastor')).toBeInTheDocument();
    expect(screen.queryByText('Registered Churches')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage branch positions' })).toHaveAttribute(
      'href',
      '/branch/positions',
    );
  });
});
