'use client';

import React from 'react';

export type ModuleVisualKey =
  | 'dashboard'
  | 'verification'
  | 'posts'
  | 'gallery'
  | 'resources'
  | 'churches'
  | 'groups'
  | 'positions'
  | 'regions'
  | 'alerts'
  | 'projects'
  | 'jobs'
  | 'messages'
  | 'audit'
  | 'default';

export interface ModuleGuideInfo {
  visual: ModuleVisualKey;
  summary: string;
  highlights: string[];
}

export function resolveModuleGuide(title: string, description?: string): ModuleGuideInfo {
  const t = title.toLowerCase();

  if (t.includes('alert')) {
    return {
      visual: 'alerts',
      summary:
        description ||
        'Broadcast urgent notices, scheduled programmes, and church-scoped announcements directly to the mobile Launch Carousel and Notifications feed.',
      highlights: [
        'Target Global (All NKST), specific Regions/Councils, or individual Church congregations.',
        'Schedule start/expiry windows and optional countdown timers for upcoming events.',
        'Configure custom alert types, brand colors, and illustrations (HQ Superadmin).',
      ],
    };
  }
  if (t.includes('project')) {
    return {
      visual: 'projects',
      summary:
        description ||
        'Manage local church development projects, track budgets and manual contributions, and submit proposals for central NKST global approval.',
      highlights: [
        'Track target amounts, raised funds, budget lines, and construction progress.',
        'Attach project gallery photos, official documents, and verified contact persons.',
        'HQ Superadmin reviews completeness checklists before approving global visibility.',
      ],
    };
  }
  if (t.includes('hierarchy') || t.includes('region')) {
    return {
      visual: 'regions',
      summary:
        description ||
        'Configure NKST denomination hierarchy levels (Central, Regions, Councils), link congregations, and assign multi-church Subadmins.',
      highlights: [
        'Build multi-tier Region/Council trees with parent-child relationships.',
        'Link any church congregation to its supervising Region or Council.',
        'Grant Subadmin oversight across one or multiple church branches.',
      ],
    };
  }
  if (t.includes('gallery') || t.includes('media')) {
    return {
      visual: 'gallery',
      summary:
        description ||
        'Curate official church albums, moderate member media submissions, embed video links, and enforce safeguarding protections.',
      highlights: [
        'Upload multi-image batches stored in lightweight AVIF format preserving original aspect ratios.',
        'Embed video links from YouTube, Facebook, X/Twitter, Vimeo, Dailymotion, and more.',
        'Toggle approve/reject and verified/unverified states, or escalate albums to HQ Superadmin.',
      ],
    };
  }
  if (t.includes('job') || t.includes('vacanc')) {
    return {
      visual: 'jobs',
      summary:
        description ||
        'Review member-submitted job opportunities and publish official Church-Only or NKST General vacancies.',
      highlights: [
        'Scope vacancies to Church Members Only or NKST General across all congregations.',
        'Filter by industry, deadline urgency, audience, and Nigerian State/LGA.',
        'Inspect poster member profiles directly from the table before approving.',
      ],
    };
  }
  if (t.includes('message')) {
    return {
      visual: 'messages',
      summary:
        description ||
        'Moderate member-to-member direct messages, inspect keyword-flagged items, and manage platform keyword rules.',
      highlights: [
        'Keyword-flagged messages are pinned at the top of the Approval Queue.',
        'View full sender & recipient names with church affiliations before approving or rejecting.',
        'HQ Admins can configure active keyword severity rules (low, medium, high).',
      ],
    };
  }
  if (t.includes('post') || t.includes('report')) {
    return {
      visual: 'posts',
      summary:
        description ||
        'Review community posts, announcements, and reported content to keep congregation feeds safe and edifying.',
      highlights: [
        'Publish official church or national posts and filter by audience, category, or group.',
        'Moderate pending submissions with audit-logged approval, correction, or rejection notes.',
      ],
    };
  }
  if (t.includes('church')) {
    return {
      visual: 'churches',
      summary:
        description ||
        'Inspect NKST congregations, pastor & leadership rosters, demographics, posts, galleries, and sole church admin assignments.',
      highlights: [
        'HQ Superadmins can register churches and assign sole Church Admins from verified members.',
        'Browse paginated church leadership, demographics, posts, gallery, resources, and groups.',
      ],
    };
  }
  if (t.includes('member') || t.includes('verification')) {
    return {
      visual: 'verification',
      summary:
        description ||
        'Verify member registrations, manage congregation directories, bulk-import CSV rosters, and inspect member profiles.',
      highlights: [
        'Approve or reject pending membership verification requests with audit trails.',
        'Update member details, church assignments, and account standing.',
      ],
    };
  }
  if (t.includes('position') || t.includes('permission') || t.includes('role')) {
    return {
      visual: 'positions',
      summary:
        description ||
        'Define church office positions, assign verified members to seats, and delegate fine-grained branch permissions.',
      highlights: [
        'HQ defines the central position catalog and seat limits.',
        'Branch admins assign members and configure least-privilege permissions per position.',
      ],
    };
  }
  if (t.includes('resource') || t.includes('marketplace') || t.includes('classification')) {
    return {
      visual: 'resources',
      summary:
        description ||
        'Manage sermons, books, marketplace listings, and central industry/vocational skill classifications.',
      highlights: [
        'Review submitted church resources before publishing to the mobile library.',
        'Maintain standardized industries and skills used across member profiles and job listings.',
      ],
    };
  }
  if (t.includes('group')) {
    return {
      visual: 'groups',
      summary:
        description ||
        'Oversee church fellowships, choirs, youth/women/men groups, join requests, and group leadership.',
      highlights: [
        'Create open or approval-based church and national groups.',
        'Manage member rosters, invitations, and group admin promotions.',
      ],
    };
  }
  if (t.includes('audit')) {
    return {
      visual: 'audit',
      summary:
        description ||
        'Inspect chronological system audit logs and cross-module moderation decisions across the NKST platform.',
      highlights: [
        'Track actor, entity, action, and timestamps for accountability.',
        'Sort logs ascending or descending by timestamp.',
      ],
    };
  }
  if (t.includes('wallboard') || t.includes('welcome') || t.includes('overview') || t.includes('dashboard')) {
    return {
      visual: 'dashboard',
      summary:
        description ||
        'Live operational overview of NKST congregations, verification progress, geographic membership distribution, and recent moderation activity.',
      highlights: [
        'Hover any state bubble on the Nigeria map to view NKST church and member counts.',
        'Jump directly to verification, moderation, gallery, and marketplace queues.',
      ],
    };
  }

  return {
    visual: 'default',
    summary: description || 'NKST Administrative Portal module.',
    highlights: ['Use filters, search, and action controls to manage records in your scope.'],
  };
}

export function ModuleIllustration({
  visual,
  size = 'md',
}: {
  visual: ModuleVisualKey;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-10 w-10' : 'h-12 w-12';

  return (
    <div
      aria-hidden="true"
      className={`${dims} shrink-0 overflow-hidden rounded-2xl border border-[#e4dfd3] bg-gradient-to-br from-[#eaf6ee] via-[#fef8ea] to-[#f4efe4] p-2 shadow-xs flex items-center justify-center`}
    >
      {renderSvg(visual)}
    </div>
  );
}

function renderSvg(visual: ModuleVisualKey) {
  switch (visual) {
    case 'alerts':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <circle cx="24" cy="24" r="20" fill="#fef3d8" />
          <path d="M24 10v3M14 14l2 2M34 14l-2 2" stroke="#d48a1f" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M16 24a8 8 0 1116 0c0 5 2 7 3 8H13c1-1 3-3 3-8z" fill="#0a542d" />
          <path d="M21 34a3 3 0 006 0" stroke="#d48a1f" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'projects':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="6" y="10" width="36" height="28" rx="5" fill="#eaf6ee" stroke="#0a542d" strokeWidth="1.8" />
          <path d="M12 30V20l6-4 6 4v10M28 30V16l8 4v10" fill="#0a542d" fillOpacity="0.88" />
          <rect x="16" y="24" width="4" height="6" fill="#fef6e6" />
          <circle cx="34" cy="12" r="4" fill="#d48a1f" />
        </svg>
      );
    case 'regions':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <circle cx="24" cy="11" r="4.5" fill="#0a542d" />
          <circle cx="12" cy="33" r="4" fill="#d48a1f" />
          <circle cx="24" cy="35" r="4" fill="#0a542d" />
          <circle cx="36" cy="33" r="4" fill="#d48a1f" />
          <path d="M24 15.5V31M24 22H12v7M24 22h12v7" stroke="#0a542d" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'gallery':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="7" y="10" width="34" height="28" rx="5" fill="#0a542d" />
          <circle cx="17" cy="19" r="3.5" fill="#d48a1f" />
          <path d="M10 34l9-9 6 5 5-6 8 10H10z" fill="#eaf6ee" />
        </svg>
      );
    case 'jobs':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="8" y="16" width="32" height="22" rx="4" fill="#0a542d" />
          <path d="M18 16v-3a3 3 0 013-3h6a3 3 0 013 3v3" stroke="#d48a1f" strokeWidth="2.4" />
          <path d="M8 25h32" stroke="#fef6e6" strokeWidth="1.8" />
          <circle cx="24" cy="25" r="2.8" fill="#d48a1f" />
        </svg>
      );
    case 'messages':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="7" y="11" width="26" height="19" rx="4" fill="#0a542d" />
          <path d="M12 30l-3 6 7-4" fill="#0a542d" />
          <rect x="17" y="20" width="24" height="16" rx="4" fill="#d48a1f" />
          <path d="M21 26h14M21 30h9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'churches':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <path d="M24 7v8M20 11h8" stroke="#d48a1f" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M14 23l10-8 10 8v17H14V23z" fill="#0a542d" />
          <path d="M21 40v-8a3 3 0 016 0v8" fill="#fef6e6" />
        </svg>
      );
    case 'verification':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <path d="M24 7l13 5v10c0 9-5.5 15.5-13 19-7.5-3.5-13-10-13-19V12l13-5z" fill="#0a542d" />
          <path d="M18 24l4 4 8-9" stroke="#fef6e6" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'positions':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <circle cx="24" cy="18" r="9" fill="#d48a1f" />
          <path d="M18 26l-3 14 9-5 9 5-3-14" fill="#0a542d" />
          <circle cx="24" cy="18" r="4" fill="#fef6e6" />
        </svg>
      );
    case 'resources':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <path d="M9 12c5-2 11-1 15 2 4-3 10-4 15-2v23c-5-2-11-1-15 2-4-3-10-4-15-2V12z" fill="#0a542d" />
          <path d="M24 14v23" stroke="#d48a1f" strokeWidth="2.2" />
        </svg>
      );
    case 'groups':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <circle cx="24" cy="16" r="5" fill="#0a542d" />
          <circle cx="13" cy="20" r="4" fill="#d48a1f" />
          <circle cx="35" cy="20" r="4" fill="#d48a1f" />
          <path d="M15 35a9 9 0 0118 0" fill="#0a542d" />
          <path d="M7 36a7 7 0 0110-4M41 36a7 7 0 00-10-4" stroke="#d48a1f" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'posts':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="10" y="9" width="28" height="30" rx="4" fill="#0a542d" />
          <path d="M16 17h16M16 23h16M16 29h10" stroke="#fef6e6" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="33" cy="31" r="4" fill="#d48a1f" />
        </svg>
      );
    case 'audit':
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <circle cx="22" cy="22" r="11" stroke="#0a542d" strokeWidth="3" fill="#eaf6ee" />
          <path d="M30 30l9 9" stroke="#d48a1f" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M18 22h8M22 18v8" stroke="#0a542d" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
          <rect x="8" y="26" width="7" height="12" rx="2" fill="#0a542d" />
          <rect x="20" y="18" width="7" height="20" rx="2" fill="#d48a1f" />
          <rect x="32" y="11" width="7" height="27" rx="2" fill="#0a542d" />
        </svg>
      );
  }
}
