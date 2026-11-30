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

describe('Integration: AdminShell Treeview Sidebar & Header Account Dropdown', () => {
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

  it('auto-expands active route section, places [-]/[+] before text, enforces single-section expansion, and renders separator after Verification Queue', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AdminShell>
          <div>Main Content</div>
        </AdminShell>
      </ToastProvider>,
    );

    const contentBtn = screen.getByRole('button', { name: /^\[\+\]\s*Community Content/i });
    const communityBtn = screen.getByRole('button', { name: /^\[\+\]\s*Community$/i });
    const govBtn = screen.getByRole('button', { name: /^\[\+\]\s*Governance/i });
    const opsBtn = screen.getByRole('button', { name: /^\[-\]\s*Operations/i });

    // Only Operations (containing /jobs) is expanded on initial load
    expect(opsBtn).toHaveAttribute('aria-expanded', 'true');
    expect(contentBtn).toHaveAttribute('aria-expanded', 'false');
    expect(communityBtn).toHaveAttribute('aria-expanded', 'false');
    expect(govBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Jobs & Vacancies')).toBeInTheDocument();
    expect(screen.queryByText('All Posts')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Wallboard/i })).toHaveAttribute('href', '/wallboard');
    expect(screen.getByRole('link', { name: /Verification Queue/i })).toHaveAttribute('href', '/verification');
    expect(screen.getAllByRole('separator')).toHaveLength(2);

    // Expanding Community Content automatically collapses Operations
    await user.click(contentBtn);
    expect(contentBtn).toHaveAttribute('aria-expanded', 'true');
    expect(opsBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('All Posts')).toBeInTheDocument();
    expect(screen.queryByText('Jobs & Vacancies')).not.toBeInTheDocument();

    // Clicking expanded section collapses it
    await user.click(contentBtn);
    expect(contentBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('All Posts')).not.toBeInTheDocument();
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
