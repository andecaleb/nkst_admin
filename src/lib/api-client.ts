import type { ApiResult, JsonApiErrorResponse, JsonApiSuccess } from '@/types/api';
import { beginServerRequest, endServerRequest } from '@/lib/loading-tracker';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:8080/api/v1';

const ACCESS_TOKEN_KEY = 'nkst_admin_access_token';
const REFRESH_TOKEN_KEY = 'nkst_admin_refresh_token';

export class ApiError extends Error {
  status: number;
  title: string;
  details: string[];

  constructor(status: number, message: string, title = 'Request Failed', details: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.details = details.length > 0 ? details : [message];
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setTokens(accessToken: string, refreshToken: string) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear() {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
    apiCache.clear();
  },
};

const DEFAULT_GET_CACHE_TTL_MS = 15_000;
const CATALOG_CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 150;

const responseCache = new Map<string, { expiresAt: number; value: ApiResult<unknown> }>();
const inflightRequests = new Map<string, Promise<ApiResult<unknown>>>();

function resolveGetCacheTtl(path: string, explicitTtlMs?: number): number {
  if (explicitTtlMs !== undefined) return explicitTtlMs;
  if (
    path.startsWith('/churches') ||
    path.startsWith('/classifications/') ||
    path.startsWith('/roles') ||
    path.startsWith('/hq/positions')
  ) {
    return CATALOG_CACHE_TTL_MS;
  }
  return DEFAULT_GET_CACHE_TTL_MS;
}

export const apiCache = {
  clear(prefix?: string) {
    if (!prefix) {
      responseCache.clear();
      inflightRequests.clear();
      return;
    }
    for (const key of responseCache.keys()) {
      if (key.includes(prefix)) responseCache.delete(key);
    }
  },
  size() {
    return responseCache.size;
  },
};

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

function parseErrorResponse(status: number, body: JsonApiErrorResponse | null): ApiError {
  if (body?.errors && Array.isArray(body.errors) && body.errors.length > 0) {
    const details = body.errors
      .map((e) => e.detail || e.title)
      .filter((msg): msg is string => Boolean(msg));
    const first = body.errors[0];
    return new ApiError(
      status,
      details.join('; ') || 'An unexpected error occurred',
      first?.title || 'Request Failed',
      details,
    );
  }
  if (body?.message) {
    const details = Array.isArray(body.message) ? body.message : [body.message];
    return new ApiError(status, details.join('; '), 'Request Failed', details);
  }
  return new ApiError(status, `Request failed with status ${status}`);
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        tokenStorage.clear();
        return null;
      }
      const json = (await res.json()) as JsonApiSuccess<{
        accessToken: string;
        refreshToken: string;
      }>;
      const tokens = json.data;
      if (tokens?.accessToken && tokens?.refreshToken) {
        tokenStorage.setTokens(tokens.accessToken, tokens.refreshToken);
        return tokens.accessToken;
      }
      tokenStorage.clear();
      return null;
    } catch {
      tokenStorage.clear();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
  cache?: boolean;
  ttlMs?: number;
  _retried?: boolean;
}

async function executeApiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const { method = 'GET', body, params, skipAuth = false, _retried = false } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (!skipAuth) {
    const token = tokenStorage.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      `Unable to reach NKST API at ${API_BASE_URL}. Please ensure the backend service is running.`,
      'Network Error',
    );
  }

  if (response.status === 401 && !skipAuth && !_retried) {
    const newAccessToken = await attemptTokenRefresh();
    if (newAccessToken) {
      return executeApiRequest<T>(path, { ...options, _retried: true });
    }
  }

  let json: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json') || contentType.includes('application/vnd.api+json')) {
    try {
      json = await response.json();
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    throw parseErrorResponse(response.status, json as JsonApiErrorResponse | null);
  }

  const envelope = json as JsonApiSuccess<T> | null;
  if (envelope && typeof envelope === 'object' && 'data' in envelope) {
    return {
      data: envelope.data,
      meta: envelope.meta,
    };
  }

  return { data: json as T };
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? 'GET';
  const useCache = method === 'GET' && options.cache !== false;

  if (useCache) {
    const cacheKey = `${options.skipAuth ? 'pub' : tokenStorage.getAccessToken() || 'anon'}:${buildUrl(path, options.params)}`;
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value as ApiResult<T>;
    }
    if (cached) {
      responseCache.delete(cacheKey);
    }

    const existingInflight = inflightRequests.get(cacheKey);
    if (existingInflight) {
      return existingInflight as Promise<ApiResult<T>>;
    }

    const ttlMs = resolveGetCacheTtl(path, options.ttlMs);
    const promise = (async () => {
      beginServerRequest();
      try {
        const result = await executeApiRequest<T>(path, options);
        if (ttlMs > 0) {
          if (responseCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = responseCache.keys().next().value;
            if (oldestKey) responseCache.delete(oldestKey);
          }
          responseCache.set(cacheKey, {
            expiresAt: Date.now() + ttlMs,
            value: result as ApiResult<unknown>,
          });
        }
        return result;
      } finally {
        inflightRequests.delete(cacheKey);
        endServerRequest();
      }
    })();

    inflightRequests.set(cacheKey, promise as Promise<ApiResult<unknown>>);
    return promise;
  }

  beginServerRequest();
  try {
    const result = await executeApiRequest<T>(path, options);
    if (method !== 'GET') {
      apiCache.clear();
    }
    return result;
  } finally {
    endServerRequest();
  }
}

export const api = {
  get: <T>(
    path: string,
    params?: RequestOptions['params'],
    skipAuth = false,
    cacheOptions?: { cache?: boolean; ttlMs?: number },
  ) =>
    apiRequest<T>(path, {
      method: 'GET',
      params,
      skipAuth,
      cache: cacheOptions?.cache,
      ttlMs: cacheOptions?.ttlMs,
    }),
  post: <T>(path: string, body?: unknown, skipAuth = false) =>
    apiRequest<T>(path, { method: 'POST', body, skipAuth }),
  postForm: <T>(path: string, formData: FormData) =>
    apiRequest<T>(path, { method: 'POST', body: formData }),
  patch: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
  invalidateCache: (prefix?: string) => apiCache.clear(prefix),
  baseUrl: API_BASE_URL,
};
