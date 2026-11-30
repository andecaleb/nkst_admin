import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AllPostsPage from '@/app/(admin)/moderation/posts/page';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import type { PostRecord } from '@/types/api';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const SAMPLE_POSTS: PostRecord[] = [
  {
    id: 'post-pending',
    authorId: 'author-1',
    churchId: 'church-ikorodu',
    type: 'text',
    category: 'notice',
    audience: 'church',
    body: 'Choir practice holds Saturday 4pm',
    status: 'pending_review',
    isOfficial: false,
    isPinned: false,
    createdAt: '2026-11-30T10:00:00Z',
    author: {
      id: 'author-1',
      fullName: 'Terfa Tarka',
      churchId: 'church-ikorodu',
      isVerified: true,
      verificationBadge: 'Verified',
      profileVisibility: 'public',
    },
    church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
  },
  {
    id: 'post-approved',
    authorId: 'author-2',
    churchId: 'church-ikorodu',
    type: 'text',
    category: 'general',
    audience: 'church',
    body: 'Sunday thanksgiving was blessed',
    status: 'approved',
    isOfficial: false,
    isPinned: false,
    createdAt: '2026-11-29T10:00:00Z',
    author: {
      id: 'author-2',
      fullName: 'Dooshima Tarkaa',
      churchId: 'church-ikorodu',
      isVerified: true,
      verificationBadge: 'Verified',
      profileVisibility: 'public',
    },
    church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
  },
];

describe('Integration: All Posts DataTable & Preview Moderation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows all church posts in a DataTable, opens inline author modal without navigating, and shows Delete on all rows', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/posts/admin/all') {
        return {
          data: SAMPLE_POSTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      if (path === '/members/author-1') {
        return {
          data: {
            profile: {
              id: 'author-1',
              firstName: 'Terfa',
              surname: 'Tarka',
              fullName: 'Terfa Tarka',
              email: 'terfa@nkst.org.ng',
              phone: '+2348031234567',
              gender: 'male',
              churchId: 'church-ikorodu',
              church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
              verificationState: 'verified',
              isVerified: true,
              verificationBadge: 'Verified',
              profileVisibility: 'public',
            },
          },
        };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('All Posts')).toBeInTheDocument();
    expect(screen.getByText('Choir practice holds Saturday 4pm')).toBeInTheDocument();
    expect(screen.getByText('Sunday thanksgiving was blessed')).toBeInTheDocument();

    // Review badges: Pending & Approved (not repeated in Church column since non-HQ)
    expect(screen.queryByRole('columnheader', { name: 'Church' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Pending').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Approved').length).toBeGreaterThanOrEqual(1);

    // Only 1 pending post -> 1 Approve button, 1 Reject button; 2 Delete buttons (all posts)
    expect(screen.getAllByRole('button', { name: /^Approve$/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Reject$/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Delete post/i })).toHaveLength(2);

    // Clicking author button loads and opens inline Member Information modal without leaving All Posts
    await user.click(screen.getByRole('button', { name: /Terfa Tarka/i }));
    expect(
      await screen.findByText('Author profile details loaded without leaving All Posts.'),
    ).toBeInTheDocument();
    expect(screen.getByText('terfa@nkst.org.ng')).toBeInTheDocument();
  });

  it('shows the Church column and Church filter for Super Admin (isHqAdmin)', async () => {
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isChurchAdmin: false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/posts/admin/all') {
        return {
          data: SAMPLE_POSTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      if (path === '/churches') {
        return { data: [{ id: 'church-ikorodu', name: 'NKST Church Ikorodu' }] };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    expect(await screen.findByRole('columnheader', { name: 'Church' })).toBeInTheDocument();
    expect(screen.getAllByText('NKST Church Ikorodu').length).toBeGreaterThanOrEqual(2);
  });

  it('opens Preview modal with moderation actions and rejects with inbox message', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/posts/admin/all') {
        return {
          data: [SAMPLE_POSTS[0]],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        };
      }
      return { data: [] };
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValueOnce({ data: {} });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    await screen.findByText('Choir practice holds Saturday 4pm');
    await user.click(screen.getByRole('button', { name: /Preview/i }));

    expect(await screen.findByText('Post Preview & Moderation')).toBeInTheDocument();

    // Reject from inside the Preview modal
    const rejectButtons = screen.getAllByRole('button', { name: /^Reject$/i });
    await user.click(rejectButtons[rejectButtons.length - 1]);

    await user.type(
      screen.getByPlaceholderText(/delivered to the user's inbox/i),
      'Please clarify the venue.',
    );
    await user.click(screen.getByRole('button', { name: /Reject & Send to Inbox/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/posts/post-pending/moderate', {
        action: 'reject',
        reason: 'Please clarify the venue.',
      });
    });
  });

  it('opens Add New modal next to Refresh, publishes official post to Pastors Only, and applies Audience/Group filters', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/groups') {
        return {
          data: [{ id: 'grp-choir', name: 'Mass Choir', churchId: 'church-ikorodu' }],
        };
      }
      if (path === '/posts/admin/all') {
        return {
          data: SAMPLE_POSTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      return { data: [] };
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { id: 'new-ann-1' } });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    await screen.findByText('Choir practice holds Saturday 4pm');

    // Filter by Audience and Group
    await user.selectOptions(screen.getByLabelText('Filter by audience'), 'group');
    await user.selectOptions(screen.getByLabelText('Filter by group'), 'grp-choir');

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        '/posts/admin/all',
        expect.objectContaining({
          audience: 'group',
          groupId: 'grp-choir',
          churchId: 'church-ikorodu',
        }),
      );
    });

    // Click Add New button next to Refresh
    await user.click(screen.getByRole('button', { name: /Add New/i }));
    expect(await screen.findByText('Add New Post')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Category'), 'advert');
    await user.selectOptions(screen.getByLabelText('Target Audience'), 'pastors');
    await user.type(
      screen.getByLabelText('Message / Content'),
      'Pastors council retreat holds Friday.',
    );
    await user.click(screen.getByRole('button', { name: /Publish Post/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/communication/announcements', {
        type: 'text',
        category: 'advert',
        audience: 'church',
        audienceChurchId: 'church-ikorodu',
        audienceGroupId: undefined,
        targetRole: 'pastors',
        body: 'Pastors council retreat holds Friday.',
        isPinned: false,
        pinDays: undefined,
      });
    });
  });

  it('allows admin to switch to Regular Member Post and target a specific Church Group', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/groups') {
        return {
          data: [{ id: 'grp-choir', name: 'Mass Choir', churchId: 'church-ikorodu' }],
        };
      }
      if (path === '/posts/admin/all') {
        return {
          data: SAMPLE_POSTS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      return { data: [] };
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { id: 'new-post-1' } });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    await screen.findByText('Choir practice holds Saturday 4pm');

    await user.click(screen.getByRole('button', { name: /Add New/i }));
    await user.click(screen.getByRole('button', { name: /Regular Member Post/i }));
    await user.selectOptions(screen.getByLabelText('Target Audience'), 'group');
    await user.selectOptions(screen.getByLabelText('Select Church Group'), 'grp-choir');
    await user.type(screen.getByLabelText('Message / Content'), 'Choir uniforms arrive Sunday.');
    await user.click(screen.getByRole('button', { name: /Submit Post/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/posts', {
        type: 'text',
        category: 'announcement',
        audience: 'group',
        audienceGroupId: 'grp-choir',
        body: 'Choir uniforms arrive Sunday.',
      });
    });
  });

  it('hides Approve and Reject buttons for rejected and approved posts, keeping only Preview, Delete, and status flag', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      isHqAdmin: false,
      isChurchAdmin: true,
      administeredChurchIds: ['church-ikorodu'],
      scopedChurchId: 'church-ikorodu',
    });

    const rejectedPost: PostRecord = {
      ...SAMPLE_POSTS[1],
      id: 'post-rejected',
      body: 'Unverified event flyer',
      status: 'rejected',
    };

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/posts/admin/all') {
        return {
          data: [rejectedPost, SAMPLE_POSTS[1]],
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      return { data: [] };
    });

    render(
      <ToastProvider>
        <AllPostsPage />
      </ToastProvider>,
    );

    await screen.findByText('Unverified event flyer');
    await screen.findByText('Sunday thanksgiving was blessed');

    // Rejected and Approved flags are visible in the Review column
    expect(screen.getAllByText('Rejected').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Approved').length).toBeGreaterThanOrEqual(1);

    // Approve and Reject buttons are hidden on all rows
    expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();

    // Preview and Delete remain
    expect(screen.getAllByRole('button', { name: /Preview/i })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /Delete/i })).toHaveLength(2);

    // Open Preview modal for the rejected post — Approve/Reject stay hidden there too
    await user.click(screen.getAllByRole('button', { name: /Preview/i })[0]);
    expect(await screen.findByText('Post Preview & Moderation')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Approve$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Delete Post$/ })).toBeInTheDocument();
  });
});
