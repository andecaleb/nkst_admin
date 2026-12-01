'use client';

import React, { useEffect, useState } from 'react';
import { tokenStorage } from '@/lib/api-client';

interface AuthorizedMediaImageProps {
  src: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

/**
 * Renders gallery images stored behind the controlled `/gallery/media/:id/file` endpoint.
 * When an access token is present and the URL points to the controlled API endpoint,
 * fetches with `Authorization: Bearer` so pending/unverified/blocked items render for admins.
 */
export function AuthorizedMediaImage({
  src,
  alt,
  className = '',
  onClick,
}: AuthorizedMediaImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    const token = tokenStorage.getAccessToken();
    const isProtectedApiMedia = src.includes('/gallery/media/');
    if (!token || !isProtectedApiMedia || typeof URL.createObjectURL !== 'function') {
      setObjectUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    fetch(src, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) setObjectUrl(null);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  return (
    <img
      src={objectUrl || src}
      alt={alt}
      className={className}
      onClick={onClick}
    />
  );
}
