import { useSettings } from '../stores/settings';

function base() { return (useSettings.getState().serverUrl || 'http://localhost:3000').replace(/\/$/, ''); }

// Rutas de auth que NO deben reintentarse con refresh (evita bucles).
const NO_RETRY_PATHS = new Set(['/auth/login', '/auth/register', '/auth/refresh']);

let refreshPromise: Promise<'ok' | 'expired' | 'error'> | null = null;

// Renueva el access token (vive 15 min) con el refresh token guardado.
// Single-flight: varios 401 simultáneos comparten un único refresh.
async function refreshSession(): Promise<'ok' | 'expired' | 'error'> {
  const rt = localStorage.getItem('refreshToken');
  if (!rt) return 'expired';
  if (!refreshPromise) {
    refreshPromise = (async (): Promise<'ok' | 'expired' | 'error'> => {
      try {
        const out = await request('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: rt }) }, true);
        setTokens(out.accessToken, out.refreshToken);
        // El refresh token rotó: mantener sincronizada la tarjeta de ingreso rápido.
        try {
          const me = await request('/auth/me', {}, true);
          const { rememberAccount } = await import('./accounts');
          await rememberAccount(me.user, out.refreshToken);
        } catch { /* noop */ }
        return 'ok';
      } catch (e: any) {
        if (e?.status === 401 || e?.status === 403) {
          // Sesión realmente muerta: limpiar y avisar a la UI.
          clearTokens();
          window.dispatchEvent(new Event('restbox:session-expired'));
          return 'expired';
        }
        return 'error';
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function request(path: string, opts: any = {}, retried = false): Promise<any> {
  const token = localStorage.getItem('accessToken');
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(base() + path, { ...opts, headers });
  if (res.status === 401 && !retried && !NO_RETRY_PATHS.has(path)) {
    const out = await refreshSession();
    if (out === 'ok') return request(path, opts, true);
    if (out === 'expired') {
      const err: any = new Error('Sesión expirada. Iniciá sesión de nuevo.');
      err.status = 401;
      throw err;
    }
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = j?.error?.message || msg; } catch {}
    const err: any = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const remoteApi = {
  login: (email: string, password: string) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (email: string, password: string, name?: string) => request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) }),
  refresh: (refreshToken: string) => request('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
  me: () => request('/auth/me'),
  listOrgs: () => request('/organizations'),
  createOrg: (data: any) => request('/organizations', { method: 'POST', body: JSON.stringify(data) }),
  getOrg: (id: string) => request('/organizations/' + id),
  listOrgMembers: (id: string) => request('/organizations/' + id + '/members'),
  inviteOrgMember: (id: string, data: any) => request('/organizations/' + id + '/invite', { method: 'POST', body: JSON.stringify(data) }),
  removeOrgMember: (id: string, userId: string) => request('/organizations/' + id + '/members/' + userId, { method: 'DELETE' }),
  listWorkspaces: (orgId: string) => request('/workspaces/org/' + orgId),
  listMyWorkspaces: () => request('/workspaces/mine'),
  createWorkspace: (data: any) => request('/workspaces', { method: 'POST', body: JSON.stringify(data) }),
  listCollections: (wsId: string) => request('/collections/workspace/' + wsId),
  getCollection: (id: string) => request('/collections/' + id),
  createRequest: (collectionId: string, data: any) => request('/collections/' + collectionId + '/requests', { method: 'POST', body: JSON.stringify(data) }),
  createFolder: (collectionId: string, data: any) => request('/collections/' + collectionId + '/folders', { method: 'POST', body: JSON.stringify(data) }),
  deleteFolder: (id: string) => request('/folders/' + id, { method: 'DELETE' }),
  updateFolder: (id: string, data: any) => request('/folders/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  getGlobals: (workspaceId: string) => request('/environments/workspace/' + workspaceId + '/globals'),
  setGlobals: (workspaceId: string, variables: any[]) => request('/environments/workspace/' + workspaceId + '/globals', { method: 'PUT', body: JSON.stringify({ variables }) }),
  updateRequest: (id: string, data: any) => request('/requests/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteRequest: (id: string) => request('/requests/' + id, { method: 'DELETE' }),
  createCollection: (data: any) => request('/collections', { method: 'POST', body: JSON.stringify(data) }),
  updateCollection: (id: string, data: any) => request('/collections/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCollection: (id: string) => request('/collections/' + id, { method: 'DELETE' }),
  listEnvironments: (wsId: string) => request('/environments/workspace/' + wsId),
  createEnvironment: (data: any) => request('/environments', { method: 'POST', body: JSON.stringify(data) }),
  updateEnvironment: (id: string, data: any) => request('/environments/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteEnvironment: (id: string) => request('/environments/' + id, { method: 'DELETE' }),
  activity: (wsId: string) => request('/activity/workspace/' + wsId),
};

export function setTokens(access: string, refresh: string) {
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
}
export function clearTokens() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}
export function getRefreshToken() { return localStorage.getItem('refreshToken'); }

// Extrae el `sub` (user id) de un JWT sin verificarlo: solo para comparar identidad.
export function jwtSub(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.sub || null;
  } catch { return null; }
}