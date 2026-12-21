import { readStoredLocale } from '../i18n/I18nProvider';
import { dictionaries } from '../i18n/messages';

const tokenUrl = import.meta.env.VITE_KEYCLOAK_TOKEN_URL || 'http://localhost:8080/realms/aem/protocol/openid-connect/token';
const clientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'aem-web';
const TOKEN_KEY = 'aem.token';
const REFRESH_KEY = 'aem.refresh';

function t(key: 'signInRequired' | 'signInFailedCheck' | 'downloadFailed' | 'requestFailed', vars?: Record<string, string | number>) {
  const template = dictionaries[readStoredLocale()][key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));
}

function languageHeaders(headers: Headers) {
  const locale = readStoredLocale();
  headers.set('Accept-Language', locale);
  headers.set('X-Language', locale);
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

function setRefreshToken(token: string | null) {
  if (token) sessionStorage.setItem(REFRESH_KEY, token);
  else sessionStorage.removeItem(REFRESH_KEY);
}

async function refreshAccessToken() {
  const refresh = sessionStorage.getItem(REFRESH_KEY);
  if (!refresh) return false;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: refresh,
  });
  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) return false;
  const data = (await response.json()) as { access_token: string; refresh_token?: string };
  setToken(data.access_token);
  if (data.refresh_token) setRefreshToken(data.refresh_token);
  return true;
}

function expireSession() {
  setToken(null);
  setRefreshToken(null);
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.assign('/login');
  }
}

export async function api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  languageHeaders(headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  if (response.status === 401) {
    if (!retried && (await refreshAccessToken())) {
      return api<T>(path, init, true);
    }
    expireSession();
    throw new Error(t('signInRequired'));
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = body?.error?.message ?? t('requestFailed', { status: response.status });
    throw new Error(Array.isArray(message) ? message.join(', ') : String(message));
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return response.json() as Promise<T>;
  return undefined as T;
}

export async function loginWithPassword(username: string, password: string) {
  const body = new URLSearchParams({
    grant_type: 'password',
    client_id: clientId,
    username,
    password,
  });
  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) {
    throw new Error(t('signInFailedCheck'));
  }
  const data = (await response.json()) as { access_token: string; refresh_token?: string };
  setToken(data.access_token);
  setRefreshToken(data.refresh_token ?? null);
}

export function logout() {
  setToken(null);
  setRefreshToken(null);
}

export async function downloadFile(path: string, fileName: string) {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  languageHeaders(headers);
  let response = await fetch(`/api/v1${path}`, { headers });
  if (response.status === 401 && (await refreshAccessToken())) {
    const retry = new Headers();
    const next = getToken();
    if (next) retry.set('Authorization', `Bearer ${next}`);
    languageHeaders(retry);
    response = await fetch(`/api/v1${path}`, { headers: retry });
  }
  if (!response.ok) throw new Error(t('downloadFailed'));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
