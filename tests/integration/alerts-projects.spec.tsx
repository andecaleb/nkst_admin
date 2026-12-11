import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getVisibleNavGroups } from '@/components/layout/AdminShell';
import AlertsAdminPage from '@/app/(admin)/alerts/page';
import ProjectsAdminPage from '@/app/(admin)/projects/page';
import RegionsAndAssignmentsPage from '@/app/(admin)/regions/page';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('Integration: Admin Alerts, Projects & Regions Menus', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes Alerts & Projects nav links for Superadmin and Subadmin, and Regions strictly for Superadmin', () => {
    const superGroups = getVisibleNavGroups({
      isHqAdmin: true,
      isChurchAdmin: false,
      isGroupAdmin: false,
      can: () => true,
    });
    const superHrefs = superGroups.flatMap((g) => g.items.map((i) => i.href));
    expect(superHrefs).toContain('/alerts');
    expect(superHrefs).toContain('/projects');
    expect(superHrefs).toContain('/regions');

    const subGroups = getVisibleNavGroups({
      isHqAdmin: false,
      isChurchAdmin: true,
      isGroupAdmin: false,
      can: () => false,
    });
    const subHrefs = subGroups.flatMap((g) => g.items.map((i) => i.href));
    expect(subHrefs).toContain('/alerts');
    expect(subHrefs).toContain('/projects');
    expect(subHrefs).not.toContain('/regions');
  });

  it('locks Subadmin alert creation to CHURCH scope and hides Alert Types tab', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/admin/alert-types') {
        return {
          data: [
            {
              id: 't1',
              key: 'communion',
              label: 'Holy Communion',
              colorPrimary: '#6B1D2F',
              colorAccent: '#D4AF37',
              illustrationAsset: 'communion_chalice',
              defaultPriority: 'NORMAL',
              supportsCountdown: true,
              isActive: true,
              sortOrder: 1,
            },
          ],
        };
      }
      if (path === '/admin/alerts/reach-estimate') {
        return { data: { memberCount: 342 } };
      }
      return { data: [] };
    });

    mockUseAuth.mockReturnValue({
      isPlatformAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-1'],
      member: { id: 'sub-1', churchId: 'church-1' },
    });

    render(
      <ToastProvider>
        <AlertsAdminPage />
      </ToastProvider>,
    );

    expect(await screen.findByText(/Published & Scheduled Alerts/i)).toBeInTheDocument();
    expect(screen.queryByText(/Alert Types Manager/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create Alert/i }));
    expect(
      await screen.findByText(/Subadmins can publish only to their own assigned church/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Will be sent to 342 active member/i),
    ).toBeInTheDocument();
  });

  it('renders Review Queue for Superadmin and approves project via /admin/projects/:id/approve', async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/admin/review-queue') {
        return {
          data: [
            {
              id: 'proj-q1',
              churchId: 'church-1',
              church: { id: 'church-1', name: 'NKST Port Harcourt' },
              title: 'Youth Hall Construction',
              summary: 'Building new youth centre',
              description: 'Full description',
              category: 'Building',
              locationText: 'Port Harcourt',
              status: 'PENDING_REVIEW',
              progressStatus: 'PLANNED',
              currency: 'NGN',
              targetAmount: 10000000,
              amountRaised: 0,
              progressPercent: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              completeness: {
                hasSummary: true,
                hasDescription: true,
                hasTargetAmount: true,
                hasGallery: false,
                hasDocuments: false,
                hasContacts: true,
              },
            },
          ],
        };
      }
      return { data: [] };
    });

    mockUseAuth.mockReturnValue({
      isPlatformAdmin: true,
      isChurchAdmin: false,
      administeredChurchIds: [],
      member: { id: 'super-1', churchId: 'church-hq', isPlatformAdmin: true },
    });

    render(
      <ToastProvider>
        <ProjectsAdminPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Youth Hall Construction')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Approve Global/i }));
    await user.click(
      await screen.findByRole('button', { name: /Approve for Global Visibility/i }),
    );

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/projects/proj-q1/approve',
        expect.objectContaining({ announceToEveryone: true }),
      );
    });
  });

  it('blocks non-Superadmin from Regions & Hierarchy page', async () => {
    mockUseAuth.mockReturnValue({
      isPlatformAdmin: false,
      isChurchAdmin: true,
    });

    render(
      <ToastProvider>
        <RegionsAndAssignmentsPage />
      </ToastProvider>,
    );

    expect(await screen.findByText(/Superadmin access required/i)).toBeInTheDocument();
  });
});
