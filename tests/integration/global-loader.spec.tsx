import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GlobalLoader } from '@/components/ui/GlobalLoader';
import { api } from '@/lib/api-client';
import { resetLoadingTracker } from '@/lib/loading-tracker';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Integration: GlobalLoader AJAX Spinner', () => {
  beforeEach(() => {
    resetLoadingTracker();
  });

  it('shows centered spinner during an in-flight API request and hides when finished', async () => {
    const deferred = createDeferred<Response>();
    vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferred.promise);

    render(<GlobalLoader />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const reqPromise = api.get('/churches');
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(screen.getByText(/Processing/i)).toBeInTheDocument();

    deferred.resolve(
      new Response(JSON.stringify({ jsonapi: { version: '1.1' }, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await reqPromise;

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });

  it('stays visible across overlapping concurrent requests and hides on error completion', async () => {
    const d1 = createDeferred<Response>();
    const d2 = createDeferred<Response>();
    vi.spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise);

    render(<GlobalLoader />);

    const p1 = api.get('/members');
    const p2 = api.post('/hq/positions', { title: 'Test' }).catch(() => null);

    expect(await screen.findByRole('status')).toBeInTheDocument();

    // First resolves -> second still pending, so spinner stays visible
    d1.resolve(
      new Response(JSON.stringify({ jsonapi: { version: '1.1' }, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await p1;
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Second rejects with 500 -> spinner must disappear cleanly
    d2.resolve(
      new Response(
        JSON.stringify({ errors: [{ status: '500', detail: 'Server error' }] }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await p2;

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});
