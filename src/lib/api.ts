export type ApiErrorBody = { detail?: string | { msg?: string }[]; message?: string; code?: string };
export type ApiError = Error & { status?: number; code?: string };
export type ApiUser = { id: string; email: string; role: 'applicant' | 'helper' | 'admin' };
type TokenResponse = { access_token: string; refresh_token: string; token_type: 'bearer'; expires_in: number };

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') ?? '';
export const apiConfigured = configuredBase.length > 0;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function getApiBaseUrl(): string | null {
  return apiConfigured ? configuredBase : null;
}

export function hasApiSession(): boolean {
  return accessToken !== null;
}

function setTokenResponse(tokens: TokenResponse): void {
  accessToken = tokens.access_token;
  refreshToken = tokens.refresh_token;
}

function buildUrl(path: string): string {
  if (!apiConfigured) throw new Error('Ubuntu Aid API is not configured. Set VITE_API_BASE_URL to the versioned API origin.');
  return `${configuredBase}/${path.replace(/^\/+/, '')}`;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    const body = payload as ApiErrorBody | undefined;
    const detail = typeof body?.detail === 'string'
      ? body.detail
      : Array.isArray(body?.detail)
        ? body.detail.map((item) => item.msg).filter(Boolean).join('; ')
        : undefined;
    const error = new Error(detail || body?.message || `Request failed (${response.status}).`) as ApiError;
    error.status = response.status;
    error.code = body?.code;
    throw error;
  }
  return payload as T;
}

async function rotateTokens(): Promise<string | null> {
  if (!apiConfigured || !refreshToken) return null;
  if (!refreshInFlight) {
    refreshInFlight = fetch(buildUrl('/auth/refresh'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    }).then(async (response) => {
      if (!response.ok) return null;
      const tokens = await response.json() as TokenResponse;
      if (!tokens.access_token || !tokens.refresh_token) return null;
      setTokenResponse(tokens);
      return tokens.access_token;
    }).catch(() => null).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export type ApiRequestOptions = RequestInit & { retryWithRefresh?: boolean };

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { retryWithRefresh = true, headers: customHeaders, ...init } = options;
  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const request = () => fetch(buildUrl(path), { ...init, headers });
  let response = await request();
  const publicAuthRoute = /^\/?auth\/(login|register|refresh)/.test(path);
  if (response.status === 401 && retryWithRefresh && refreshToken && !publicAuthRoute) {
    const refreshed = await rotateTokens();
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed}`);
      response = await request();
    } else {
      clearApiSession();
    }
  }
  return parseResponse<T>(response);
}

export async function apiLogin(email: string, password: string): Promise<ApiUser> {
  const tokens = await apiRequest<TokenResponse>('/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password }), retryWithRefresh: false,
  });
  setTokenResponse(tokens);
  try {
    return await apiRequest<ApiUser>('/auth/me');
  } catch (error) {
    clearApiSession();
    throw error;
  }
}

export async function apiRegister(email: string, password: string, role: 'applicant' | 'helper'): Promise<ApiUser> {
  await apiRequest<{ id: string; email: string; role: string }>('/auth/register', {
    method: 'POST', body: JSON.stringify({ email, password, role }), retryWithRefresh: false,
  });
  return apiLogin(email, password);
}

export async function apiLogout(): Promise<void> {
  const token = refreshToken;
  try {
    if (token && accessToken) {
      await apiRequest<void>('/auth/logout', {
        method: 'POST', body: JSON.stringify({ refresh_token: token }), retryWithRefresh: false,
      });
    }
  } finally {
    clearApiSession();
  }
}

export function clearApiSession(): void {
  accessToken = null;
  refreshToken = null;
}
