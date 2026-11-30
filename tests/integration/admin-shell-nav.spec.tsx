import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminShell } from '@/components/layout/AdminShell';
import { ToastProvider } from '@/components/ui/toast';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/jobs',
  useRouter: () => ({ replace: mockReplace }),
}));

describe('Integration: AdminShell Sidebar Redesign & Header Account Dropdown', () => {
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

  it('renders renamed collapsible sections with [-] / [+] toggles that operate independently and persist state', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AdminShell>
          <div>Main Content</div>
        </AdminShell>
      </ToastProvider>,
    );

    const govBtn = screen.getByRole('button', { name: /^Governance\s*\[/i });
    const contentBtn = screen.getByRole('button', { name: /^Community Content\s*\[/i });
    const communityBtn = screen.getByRole('button', { name: /^Community\s*\[/i });
    const opsBtn = screen.getByRole('button', { name: /^Operations\s*\[/i });

    expect(govBtn).toHaveAttribute('aria-expanded', 'true');
    expect(contentBtn).toHaveAttribute('aria-expanded', 'true');
    expect(communityBtn).toHaveAttribute('aria-expanded', 'true');
    expect(opsBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('All Posts')).toBeInTheDocument();

    // Collapse Community Content independently
    await user.click(contentBtn);
    expect(contentBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('All Posts')).not.toBeInTheDocument();

    // Other sections remain expanded
    expect(govBtn).toHaveAttribute('aria-expanded', 'true');
    expect(opsBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Jobs & Vacancies')).toBeInTheDocument();

    // Persisted in localStorage
    const stored = JSON.parse(window.localStorage.getItem('nkst_sidebar_expanded_groups') || '{}');
    expect(stored['Community Content']).toBe(false);
    expect(stored.Operations).toBe(true);
  });

  it('moves user account menu to top-right header dropdown with Profile Settings, Sessions, and Sign Out', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AdminShell>
          <div>Main Content</div>
        </AdminShell>
      </ToastProvider>,
    );

    // Dropdown menu is initially closed
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /User account menu/i });
    await user.click(trigger);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Profile Settings & Skills/i })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('menuitem', { name: /Active Device Sessions/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Sign Out/i })).toBeInTheDocument();
  });
});
