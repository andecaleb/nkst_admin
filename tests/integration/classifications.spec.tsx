import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassificationsPage from '@/app/(admin)/classifications/page';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('Integration: Central Industries & Skills Classifications', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks non-HQ admins from managing central classifications', async () => {
    mockUseAuth.mockReturnValue({ isHqAdmin: false });
    vi.spyOn(api, 'get').mockResolvedValue({ data: [] });

    render(
      <ToastProvider>
        <ClassificationsPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('HQ Administrator Access Required')).toBeInTheDocument();
  });

  it('allows HQ Admin to create an Industry and a Vocational Skill', async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({ isHqAdmin: true });

    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/classifications/industries') {
        return {
          data: [
            {
              id: 'ind-1',
              name: 'Information Technology',
              description: null,
              isActive: true,
              createdAt: '',
              updatedAt: '',
            },
          ],
        };
      }
      if (path === '/classifications/skills') {
        return {
          data: [
            {
              id: 'sk-1',
              name: 'Plumbing',
              category: 'VOCATIONAL',
              description: null,
              isActive: true,
              createdAt: '',
              updatedAt: '',
            },
          ],
        };
      }
      return { data: [] };
    });

    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });

    render(
      <ToastProvider>
        <ClassificationsPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Information Technology')).toBeInTheDocument();

    // Add Industry
    await user.click(screen.getByRole('button', { name: /Add Industry/i }));
    await user.type(screen.getByLabelText('Industry Name'), 'Renewable Energy');
    await user.click(screen.getByRole('button', { name: /Save Industry/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/classifications/industries', {
        name: 'Renewable Energy',
        description: undefined,
        isActive: true,
      });
    });

    // Switch to Skills tab & Add Skill
    await user.click(screen.getByRole('button', { name: /Professional & Vocational Skills/i }));
    expect(await screen.findByText('Plumbing')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add Skill/i }));
    await user.type(screen.getByLabelText('Skill Name'), 'Solar Installation');
    await user.selectOptions(screen.getByLabelText('Category'), 'VOCATIONAL');
    await user.click(screen.getByRole('button', { name: /Save Skill/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/classifications/skills', {
        name: 'Solar Installation',
        category: 'VOCATIONAL',
        description: undefined,
        isActive: true,
      });
    });
  });
});
