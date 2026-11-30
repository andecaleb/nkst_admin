'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { ChurchOverviewView } from '@/components/churches/ChurchOverviewView';

export default function ChurchDetailPage() {
  const params = useParams<{ churchId: string }>();
  const churchId = params?.churchId;

  if (!churchId) return null;

  return <ChurchOverviewView churchId={churchId} />;
}
