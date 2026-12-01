import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MediaGalleryPage from '@/app/(admin)/moderation/gallery/page';
import { AdminShell } from '@/components/layout/AdminShell';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import type { MediaAlbumSummary, MediaReportRecord, PhotoRecord } from '@/types/api';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/moderation/gallery',
  useRouter: () => ({ replace: mockReplace }),
}));

const SAMPLE_ALBUMS: MediaAlbumSummary[] = [
  {
    id: 'album-1',
    churchId: 'church-hq',
    church: { id: 'church-hq', name: 'NKST HQ Mkar' },
    title: 'Synod 2026 Thanksgiving',
    eventName: 'Synod Thanksgiving',
    albumType: 'OFFICIAL',
    creatorType: 'ADMIN',
    status: 'ACTIVE',
    ownerName: 'Rev. Caleb Ande',
    totalMediaCount: 2,
    pendingCount: 1,
    approvedCount: 1,
    openReportCount: 0,
    createdAt: '2026-11-30T10:00:00Z',
  },
  {
    id: 'album-2',
    churchId: 'church-ikorodu',
    church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
    title: 'Terseer Aondo',
    albumType: 'MEMBER',
    creatorType: 'MEMBER',
    status: 'UNDER_REVIEW',
    ownerName: 'Terseer Aondo',
    totalMediaCount: 3,
    pendingCount: 2,
    approvedCount: 1,
    openReportCount: 1,
    createdAt: '2026-11-29T09:00:00Z',
  },
];

const SAMPLE_PHOTOS: PhotoRecord[] = [
  {
    id: 'photo-1',
    albumId: 'album-1',
    churchId: 'church-hq',
    uploaderId: 'member-1',
    mediaType: 'IMAGE',
    fileUrl: '/api/v1/gallery/media/photo-1/file?variant=processed',
    thumbnailUrl: '/api/v1/gallery/media/photo-1/file?variant=thumb',
    caption: 'Choir Procession',
    category: 'worship_service',
    hasMinors: false,
    consentConfirmed: true,
    status: 'pending_review',
    verificationStatus: 'UNVERIFIED',
    createdAt: '2026-11-30T10:15:00Z',
  },
  {
    id: 'photo-2',
    albumId: 'album-1',
    churchId: 'church-hq',
    uploaderId: 'admin-1',
    mediaType: 'VIDEO',
    fileUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    externalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    provider: 'youtube',
    providerMediaId: 'dQw4w9WgXcQ',
    caption: 'Synod Highlight Video',
    category: 'events',
    hasMinors: false,
    consentConfirmed: true,
    status: 'approved',
    verificationStatus: 'VERIFIED',
    createdAt: '2026-11-30T10:20:00Z',
  },
];

const SAMPLE_REPORTS: MediaReportRecord[] = [
  {
    id: 'rep-1',
    albumId: 'album-2',
    churchId: 'church-ikorodu',
    reporterId: 'admin-2',
    category: 'PRIVACY_CONCERN',
    description: 'Needs safeguarding check',
    status: 'OPEN',
    createdAt: '2026-12-01T08:00:00Z',
    album: { id: 'album-2', title: 'Terseer Aondo', status: 'UNDER_REVIEW' },
    church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
    reporter: { id: 'admin-2', firstName: 'Grace', surname: 'Dooshima' },
  },
];

describe('Integration: Media Gallery', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    mockUseAuth.mockReturnValue({
      member: {
        id: 'admin-1',
        fullName: 'Rev. Caleb Ande',
        email: 'caleb@nkst.org.ng',
        churchId: 'church-hq',
        church: { id: 'church-hq', name: 'NKST HQ Mkar' },
      },
      roles: ['PLATFORM_ADMIN'],
      permissions: [],
      activeChurchId: 'church-hq',
      churches: [
        { id: 'church-hq', name: 'NKST HQ Mkar', isHeadquarters: true },
        { id: 'church-ikorodu', name: 'NKST Church Ikorodu', isHeadquarters: false },
      ],
      loading: false,
      isAuthenticated: true,
      hasAdminAccess: true,
      isHqAdmin: true,
      isChurchAdmin: false,
      isGroupAdmin: false,
      can: () => true,
      suspensionNotice: null,
      logout: vi.fn().mockResolvedValue(undefined),
      logoutAll: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('displays Media Gallery in AdminShell navigation and hides legacy Gallery Review label', () => {
    render(
      <ToastProvider>
        <AdminShell>
          <div>Gallery Child</div>
        </AdminShell>
      </ToastProvider>,
    );

    expect(screen.getByText('Media Gallery')).toBeInTheDocument();
    expect(screen.queryByText('Gallery Review')).not.toBeInTheDocument();
  });

  it('renders paginated albums table, opens album moderation, and supports bulk approve', async () => {
    const user = userEvent.setup();

    const getSpy = vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches') {
        return {
          data: [
            { id: 'church-hq', name: 'NKST HQ Mkar', isHeadquarters: true },
            { id: 'church-ikorodu', name: 'NKST Church Ikorodu', isHeadquarters: false },
          ],
        } as any;
      }
      if (path === '/gallery/admin/albums') {
        return {
          data: SAMPLE_ALBUMS,
          meta: { total: 2, page: 1, limit: 10, totalPages: 1 },
        } as any;
      }
      if (path === '/gallery/admin/albums/album-1') {
        return {
          data: {
            ...SAMPLE_ALBUMS[0],
            photos: SAMPLE_PHOTOS,
            reports: [],
            moderationLogs: [],
          },
        } as any;
      }
      return { data: [] } as any;
    });

    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({
      data: { succeeded: 1 },
    } as any);

    render(
      <ToastProvider>
        <MediaGalleryPage />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Synod 2026 Thanksgiving')).toBeInTheDocument();
    });
    expect(screen.getByText('Terseer Aondo', { selector: 'span' })).toBeInTheDocument();

    // Open Moderate panel for album-1
    const moderateButtons = screen.getAllByRole('button', { name: 'Moderate' });
    await user.click(moderateButtons[0]);

    await waitFor(() => {
      expect(screen.getByAltText('Choir Procession')).toBeInTheDocument();
    });

    // Verify bottom-right toggle icon buttons & tooltips are rendered
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unverified (Click to Verify)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Verified (Click to Unverify)' }),
    ).toBeInTheDocument();

    // Select first media item and click Bulk Approve
    const checkbox = screen.getByLabelText('Select media Choir Procession');
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: /Bulk Approve/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/gallery/admin/media/bulk', {
        photoIds: ['photo-1'],
        decision: 'approve',
      });
    });

    // Open Slideshow Preview and navigate
    const previewButtons = screen.getAllByRole('button', { name: /Slideshow Preview/i });
    await user.click(previewButtons[previewButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getByText('Slide 1 of 2')).toBeInTheDocument();
    });
    await user.click(screen.getByLabelText('Next slide'));
    expect(screen.getByText('Slide 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Close slideshow'));

    expect(getSpy).toHaveBeenCalled();
  });

  it('allows HQ Superadmin to view and resolve reported albums', async () => {
    const user = userEvent.setup();

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/churches') return { data: [] } as any;
      if (path === '/gallery/admin/albums') {
        return { data: SAMPLE_ALBUMS, meta: { total: 2, page: 1, limit: 10, totalPages: 1 } } as any;
      }
      if (path === '/gallery/superadmin/reports') {
        return {
          data: SAMPLE_REPORTS,
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        } as any;
      }
      return { data: [] } as any;
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} } as any);

    render(
      <ToastProvider>
        <MediaGalleryPage />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Superadmin Reports' }));

    await waitFor(() => {
      expect(screen.getByText('Needs safeguarding check')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    await user.type(
      screen.getByPlaceholderText('Document the Superadmin decision...'),
      'Blocked pending consent verification',
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/gallery/superadmin/reports/rep-1', {
        decision: 'resolve',
        resolution: 'Blocked pending consent verification',
        albumStatus: 'BLOCKED',
      });
    });
  });
});
