type LoadingListener = () => void;

let pendingRequests = 0;
const listeners = new Set<LoadingListener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function beginServerRequest(): void {
  pendingRequests += 1;
  emit();
}

export function endServerRequest(): void {
  pendingRequests = Math.max(0, pendingRequests - 1);
  emit();
}

export function getPendingRequestCount(): number {
  return pendingRequests;
}

export function subscribeLoading(listener: LoadingListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetLoadingTracker(): void {
  pendingRequests = 0;
  emit();
}
