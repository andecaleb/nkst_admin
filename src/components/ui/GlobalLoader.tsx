'use client';

import React, { useSyncExternalStore } from 'react';
import { getPendingRequestCount, subscribeLoading } from '@/lib/loading-tracker';

function getServerSnapshot(): number {
  return 0;
}

export function GlobalLoader() {
  const pendingCount = useSyncExternalStore(
    subscribeLoading,
    getPendingRequestCount,
    getServerSnapshot,
  );

  if (pendingCount <= 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading server request"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#062414]/25 backdrop-blur-[1.5px]"
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#e4dfd3] bg-white px-7 py-5 shadow-2xl">
        <div className="relative flex h-11 w-11 items-center justify-center">
          <div className="absolute inset-0 animate-spin rounded-full border-3 border-[#d48a1f]/25 border-t-[#0a542d]" />
          <div className="h-3 w-3 rounded-full bg-[#d48a1f]" />
        </div>
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-[#063b20]">
            Processing
          </p>
          <p className="mt-0.5 text-[11px] text-[#56635a]">
            Syncing with NKST server…
          </p>
        </div>
      </div>
    </div>
  );
}
