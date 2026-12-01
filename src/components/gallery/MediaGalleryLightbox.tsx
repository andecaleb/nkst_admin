'use client';

import React, { useEffect } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  ShieldCheck,
  ShieldOff,
  X,
  XCircle,
} from 'lucide-react';
import { AuthorizedMediaImage } from '@/components/gallery/AuthorizedMediaImage';
import { Badge, Button, statusTone } from '@/components/ui/primitives';
import type { PhotoRecord } from '@/types/api';

interface MediaGalleryLightboxProps {
  items: PhotoRecord[];
  currentIndex: number;
  open: boolean;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onApprove?: (item: PhotoRecord) => void;
  onReject?: (item: PhotoRecord) => void;
  onToggleVerify?: (item: PhotoRecord) => void;
  resolvingMediaUrl?: (url?: string | null) => string;
}

export function MediaGalleryLightbox({
  items,
  currentIndex,
  open,
  onClose,
  onChangeIndex,
  onApprove,
  onReject,
  onToggleVerify,
  resolvingMediaUrl = (u) => u || '',
}: MediaGalleryLightboxProps) {
  useEffect(() => {
    if (!open || items.length === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') {
        onChangeIndex((currentIndex - 1 + items.length) % items.length);
      }
      if (e.key === 'ArrowRight') {
        onChangeIndex((currentIndex + 1) % items.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items.length, currentIndex, onClose, onChangeIndex]);

  if (!open || items.length === 0) return null;

  const safeIndex = ((currentIndex % items.length) + items.length) % items.length;
  const item = items[safeIndex];
  const isVideo = item.mediaType === 'VIDEO';
  const mediaSrc = resolvingMediaUrl(item.fileUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Media Slideshow Preview"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2a332d] bg-[#0d120f] text-white shadow-2xl">
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#e6decb]">
              Slide {safeIndex + 1} of {items.length}
            </span>
            <Badge tone={statusTone(item.status)}>{item.status}</Badge>
            <Badge tone={statusTone(item.verificationStatus || 'UNVERIFIED')}>
              {item.verificationStatus || 'UNVERIFIED'}
            </Badge>
            {isVideo && (
              <Badge tone="gold">
                <Film className="h-3 w-3" /> {item.provider || 'VIDEO'}
              </Badge>
            )}
            {item.hasMinors && <Badge tone="amber">Minors Present</Badge>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close slideshow"
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Centered Presentation Stage (bounded to viewport & modal) */}
        <div className="relative flex h-[min(65vh,560px)] w-full items-center justify-center overflow-hidden bg-black p-2">
          {isVideo ? (
            <iframe
              src={item.fileUrl}
              title={item.caption || 'Video preview'}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <AuthorizedMediaImage
              src={mediaSrc}
              alt={item.caption || 'Gallery media'}
              className="h-auto max-h-full w-auto max-w-full object-contain"
            />
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => onChangeIndex((safeIndex - 1 + items.length) % items.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2.5 text-white transition hover:bg-black/90"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => onChangeIndex((safeIndex + 1) % items.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-2.5 text-white transition hover:bg-black/90"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Footer details & moderation controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">
              {item.caption || 'Untitled media'}
            </p>
            <p className="text-xs text-white/60">
              {item.uploader?.fullName || 'Church Admin'} · {item.category}
              {item.eventName ? ` · ${item.eventName}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onApprove && item.status !== 'approved' && (
              <Button size="sm" variant="emerald" onClick={() => onApprove(item)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
              </Button>
            )}
            {onReject && item.status !== 'rejected' && (
              <Button size="sm" variant="danger" onClick={() => onReject(item)}>
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            )}
            {onToggleVerify && (
              <Button size="sm" variant="secondary" onClick={() => onToggleVerify(item)}>
                {item.verificationStatus === 'VERIFIED' ? (
                  <>
                    <ShieldOff className="h-3.5 w-3.5" /> Unverify
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" /> Verify
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
