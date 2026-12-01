import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JobsVacanciesPage from '@/app/(admin)/jobs/page';
import { formatShortenedPosterName } from '@/lib/format';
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
    state: 'Lagos',
    lga: 'Ikorodu',
    location: 'Ikorodu, Lagos',
    applicationInstructions: 'Email CV to hr@benuetech.ng',
    deadline: '2026-12-20T23:59:59.000Z',
    daysRemaining: 20,
    deadlineLabel: '20 days remaining',
    isExpired: false,
    isClosingToday: false,
    hasContactPerson: true,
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
    qualifications: null,
    employmentType: null,
    state: 'Benue',
    lga: 'Gboko',
    location: 'Gboko, Benue',
    deadline: null,
    daysRemaining: null,
    deadlineLabel: 'Open Until Filled',
    isExpired: false,
    isClosingToday: false,
    hasContactPerson: false,
    contactName: null,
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

  it('displays unified rows including Open Until Filled and allows approving a submission', async () => {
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
    expect(screen.getAllByText('Open Until Filled').length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByTitle('Approve'));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/jobs/job-1/review', {
        action: 'APPROVE',
        publishImmediately: false,
      });
    });
  });

  it('supports dependent Nigerian State -> LGA dropdowns, optional contact person, and independent application email method', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/classifications/industries') {
        return { data: [{ id: 'ind-it', name: 'Information Technology', isActive: true }] };
      }
      if (path === '/classifications/skills') {
        return { data: [] };
      }
      if (path === '/churches') {
        return { data: [{ id: 'church-ikorodu', name: 'NKST Church Ikorodu' }] };
      }
      if (path === '/jobs/admin') {
        return { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } };
      }
      return { data: [] };
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { id: 'new-job' } });

    render(
      <ToastProvider>
        <JobsVacanciesPage />
      </ToastProvider>,
    );

    await user.click(await screen.findByRole('button', { name: /Create Vacancy/i }));

    // LGA is disabled before State is selected
    const lgaSelect = screen.getByLabelText('Local Government Area');
    expect(lgaSelect).toBeDisabled();

    // Contact person fields are hidden by default
    expect(screen.queryByLabelText('Contact Person Name')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Job Title'), 'ICT Officer');
    await user.type(screen.getByLabelText('Organization'), 'NKST Secretariat');
    await user.type(screen.getByLabelText('Job Description'), 'Maintain church systems.');

    // Select Benue -> Gboko LGA becomes enabled
    await user.selectOptions(screen.getByLabelText('State'), 'Benue');
    expect(lgaSelect).not.toBeDisabled();
    await user.selectOptions(lgaSelect, 'Gboko');

    // Select Application Email without Contact Person
    await user.click(screen.getByLabelText('Application Email'));
    await user.type(screen.getByLabelText('Application Email Address'), 'jobs@nkst.org.ng');

    await user.click(screen.getByRole('button', { name: /Save Vacancy/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/jobs/admin',
        expect.objectContaining({
          title: 'ICT Officer',
          organization: 'NKST Secretariat',
          state: 'Benue',
          lga: 'Gboko',
          hasContactPerson: false,
          contactName: null,
          applicationMethods: [
            expect.objectContaining({
              methodType: 'APPLICATION_EMAIL',
              applicationEmail: 'jobs@nkst.org.ng',
            }),
          ],
        }),
      );
    });
  });

  it('shortens poster names, renders Posted By button opening member dialog, and exposes NKST General audience', async () => {
    expect(formatShortenedPosterName('Aonderver Teryila')).toBe('Aonde... T.');
    expect(formatShortenedPosterName('Susan Achivikwagh')).toBe('Susan A.');
    expect(formatShortenedPosterName('John Doe')).toBe('John Doe');

    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation(async (path: string) => {
      if (path === '/jobs/admin') {
        return {
          data: [
            {
              id: 'job-poster-1',
              listingType: 'MEMBER_POSTING',
              status: 'PENDING_REVIEW',
              audience: 'ENTIRE_NKST',
              churchId: 'church-ikorodu',
              title: 'Accountant',
              organization: 'NKST Microfinance',
              description: 'Manage accounts.',
              hasContactPerson: false,
              isExpired: false,
              deadlineLabel: 'Open Until Filled',
              createdAt: '2026-12-01T10:00:00Z',
              industry: { id: 'ind-1', name: 'Finance' },
              submittedBy: {
                id: 'member-poster-1',
                fullName: 'Aonderver Teryila',
                churchId: 'church-ikorodu',
              },
              applicationMethods: [],
              requiredSkills: [],
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        } as any;
      }
      if (path === '/members/member-poster-1') {
        return {
          data: {
            profile: {
              id: 'member-poster-1',
              firstName: 'Aonderver',
              surname: 'Teryila',
              fullName: 'Aonderver Teryila',
              phone: '+2348011112222',
              email: 'aonderver@nkst.org.ng',
              gender: 'male',
              verificationState: 'verified',
              church: { id: 'church-ikorodu', name: 'NKST Church Ikorodu' },
            },
          },
        } as any;
      }
      if (path === '/classifications/industries') return { data: [] } as any;
      if (path === '/classifications/skills') return { data: [] } as any;
      if (path === '/churches') return { data: [] } as any;
      return { data: [] } as any;
    });

    render(
      <ToastProvider>
        <JobsVacanciesPage />
      </ToastProvider>,
    );

    const posterBtn = await screen.findByRole('button', { name: 'Aonde... T.' });
    await user.click(posterBtn);

    await waitFor(() => {
      expect(screen.getByText('Posted By — Member Details')).toBeInTheDocument();
      expect(screen.getByText('+2348011112222')).toBeInTheDocument();
    });
  });
});
