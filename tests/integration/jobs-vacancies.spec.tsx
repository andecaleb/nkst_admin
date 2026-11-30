import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JobsVacanciesPage from '@/app/(admin)/jobs/page';
import { ToastProvider } from '@/components/ui/toast';
import { api } from '@/lib/api-client';
import type { JobListingRecord } from '@/types/api';

const mockUseAuth = vi.fn();
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => mockUseAuth(),
}));

const SAMPLE_JOBS: JobListingRecord[] = [
  {
    id: 'job-1',
    listingType: 'MEMBER_POSTING',
    status: 'PENDING_REVIEW',
    audience: 'CHURCH_ONLY',
    churchId: 'church-ikorodu',
    church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
    title: 'Software Developer',
    organization: 'Benue Tech Ltd',
    industryId: 'ind-it',
    industry: { id: 'ind-it', name: 'Information Technology', isActive: true },
    description: 'Build web apps.',
    qualifications: 'B.Sc Computer Science',
    employmentType: 'FULL_TIME',
    location: 'Lagos',
    applicationInstructions: 'Email CV to hr@benuetech.ng',
    deadline: '2026-12-20T23:59:59.000Z',
    daysRemaining: 20,
    deadlineLabel: '20 days remaining',
    isExpired: false,
    isClosingToday: false,
    contactName: 'Terna K.',
    contactPosition: 'CTO',
    contactOrganization: 'Benue Tech Ltd',
    contactPhone: '+2348011112222',
    contactEmail: 'terna@benuetech.ng',
    submittedById: 'member-1',
    submittedBy: { id: 'member-1', fullName: 'Terfa Tarka', churchId: 'church-ikorodu' },
    createdAt: '2026-11-28T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    requiredSkills: [{ id: 'sk-1', name: 'Software Development', category: 'PROFESSIONAL' }],
  },
  {
    id: 'job-2',
    listingType: 'ADMIN_VACANCY',
    status: 'PUBLISHED',
    audience: 'ENTIRE_NKST',
    churchId: null,
    church: null,
    title: 'Hospital Matron',
    organization: 'NKST Hospital Mkar',
    industryId: 'ind-health',
    industry: { id: 'ind-health', name: 'Healthcare', isActive: true },
    description: 'Lead nursing operations.',
    qualifications: 'RN / BNSc',
    employmentType: 'FULL_TIME',
    location: 'Mkar, Benue',
    applicationInstructions: 'Submit at Mkar Admin Office',
    deadline: '2026-11-30T23:59:59.000Z',
    daysRemaining: 0,
    deadlineLabel: 'Closing Today',
    isExpired: false,
    isClosingToday: true,
    contactName: 'Dr. M. Aondo',
    contactPosition: 'CMD',
    contactOrganization: 'NKST Hospital Mkar',
    contactPhone: '+2348022223333',
    contactEmail: 'cmd@nksthospital.org',
    submittedById: 'admin-1',
    submittedBy: { id: 'admin-1', fullName: 'HQ Admin' },
    publishedAt: '2026-11-25T09:00:00Z',
    createdAt: '2026-11-25T09:00:00Z',
    updatedAt: '2026-11-25T09:00:00Z',
    requiredSkills: [],
  },
];

describe('Integration: Jobs & Vacancies Unified Management UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      isHqAdmin: true,
      isChurchAdmin: false,
      administeredChurchIds: [],
      scopedChurchId: undefined,
      can: () => true,
    });
  });

  it('displays unified Member Posting & Admin Vacancy rows with deadline tracking and allows approving a submission', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/classifications/industries') {
        return { data: [{ id: 'ind-it', name: 'Information Technology', isActive: true }] };
      }
      if (path === '/classifications/skills') {
        return {
          data: [{ id: 'sk-1', name: 'Software Development', category: 'PROFESSIONAL', isActive: true }],
        };
      }
      if (path === '/churches') {
        return { data: [{ id: 'church-ikorodu', name: 'NKST Church Ikorodu' }] };
      }
      if (path === '/jobs/admin') {
        return {
          data: SAMPLE_JOBS,
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        };
      }
      return { data: [] };
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValueOnce({ data: {} });

    render(
      <ToastProvider>
        <JobsVacanciesPage />
      </ToastProvider>,
    );

    expect(await screen.findByText('Software Developer')).toBeInTheDocument();
    expect(screen.getByText('Hospital Matron')).toBeInTheDocument();
    expect(screen.getByText('20 days remaining')).toBeInTheDocument();
    expect(screen.getAllByText('Closing Today').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Member Posting').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Admin Vacancy').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByTitle('Approve'));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/jobs/job-1/review', {
        action: 'APPROVE',
        publishImmediately: false,
      });
    });
  });
});
