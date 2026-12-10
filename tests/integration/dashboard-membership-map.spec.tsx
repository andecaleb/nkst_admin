import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DashboardPage from '@/app/(admin)/page';
import {
  NIGERIA_STATE_GEO,
  aggregateMembersByState,
  computeBubbleRadius,
  normalizeNigeriaStateName,
} from '@/components/dashboard/NigeriaMembershipMap';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('NigeriaMembershipMap Helpers & Dashboard 3-Card Analytics', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      member: { id: 'hq-1', firstName: 'Caleb', fullName: 'Caleb Ande', churchId: 'ch-hq' },
      isPlatformAdmin: true,
      isChurchAdmin: false,
      administeredChurchIds: [],
    });
  });

  it('includes all 36 Nigerian states + FCT, normalizes FCT/state names, and scales bubble radii proportionally', () => {
    expect(NIGERIA_STATE_GEO).toHaveLength(37);
    expect(normalizeNigeriaStateName('FCT Abuja')).toBe('FCT');
    expect(normalizeNigeriaStateName('Federal Capital Territory')).toBe('FCT');
    expect(normalizeNigeriaStateName('Lagos State')).toBe('Lagos');

    const aggregated = aggregateMembersByState([
      { state: 'Lagos', count: 8 },
      { state: 'FCT Abuja', count: 2 },
      { state: 'Rivers', count: 0 },
    ]);
    expect(aggregated.get('Lagos')).toBe(8);
    expect(aggregated.get('FCT')).toBe(2);
    expect(aggregated.has('Rivers')).toBe(false);

    expect(computeBubbleRadius(0, 10)).toBe(0);
    expect(computeBubbleRadius(10, 10)).toBeGreaterThan(computeBubbleRadius(2, 10));
  });

  it('renders live verification progress, Nigeria SVG map with non-zero state bubbles & tooltip, and church headcount rows', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/audit/counts') {
        return {
          data: {
            totalChurches: 4,
            openReports: 0,
            membersByVerificationState: [
              { verificationState: 'registered', count: 2 },
              { verificationState: 'pending_verification', count: 4 },
              { verificationState: 'verified', count: 11 },
            ],
            membersByState: [
              { state: 'Lagos', count: 8 },
              { state: 'Rivers', count: 5 },
              { state: 'Kogi', count: 3 },
              { state: 'Benue', count: 1 },
              { state: 'Kano', count: 0 },
            ],
            membersByChurch: [
              { churchId: 'ch-1', count: 8 },
              { churchId: 'ch-2', count: 5 },
            ],
          },
        };
      }
      if (path === '/churches') {
        return {
          data: [
            { id: 'ch-1', name: 'NKST Church Ikorodu', state: 'Lagos' },
            { id: 'ch-2', name: 'NKST Church Port Harcourt', state: 'Rivers' },
            { id: 'ch-3', name: 'NKST Church Lekki', state: 'Lagos' },
          ],
        };
      }
      if (path === '/audit/moderation-actions') {
        return { data: [] };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <DashboardPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Members by Verification State')).toBeInTheDocument();
    expect(screen.getByText('Members by State')).toBeInTheDocument();
    expect(screen.getByText('Members by Church')).toBeInTheDocument();

    // Map SVG and legend
    expect(
      screen.getByRole('img', { name: 'Nigeria membership distribution map by state' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Members per state')).toBeInTheDocument();

    // Non-zero states render interactive bubbles; zero-count Kano is omitted
    const lagosBubble = screen.getByRole('button', {
      name: 'Lagos: 2 churches, 8 members',
    });
    expect(lagosBubble).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Benue: 0 churches, 1 member' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kano/i })).not.toBeInTheDocument();

    // Hovering a bubble shows the fly-out pointer with NKST churches and total members
    await user.hover(lagosBubble);
    const flyout = screen.getByRole('status');
    expect(flyout).toHaveTextContent('Lagos');
    expect(flyout).toHaveTextContent('NKST Churches');
    expect(flyout).toHaveTextContent('2');
    expect(flyout).toHaveTextContent('Total Members');
    expect(flyout).toHaveTextContent('8');

    // Church list rows
    expect(screen.getByText('NKST Church Ikorodu')).toBeInTheDocument();
    expect(screen.getByText('NKST Church Port Harcourt')).toBeInTheDocument();
  });

  it('renders empty map state cleanly when API returns no state data (no fake sample numbers)', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/audit/counts') {
        return {
          data: {
            totalChurches: 0,
            openReports: 0,
            membersByVerificationState: [],
            membersByState: [],
            membersByChurch: [],
          },
        };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <DashboardPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('No state distribution data available yet.')).toBeInTheDocument();
    expect(screen.getByText('No verification data yet.')).toBeInTheDocument();
    expect(screen.getByText('No church affiliation counts yet.')).toBeInTheDocument();
  });
});
