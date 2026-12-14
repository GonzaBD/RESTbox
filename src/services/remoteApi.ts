import { useSettings } from '../stores/settings';

function base() { return (useSettings.getState().serverUrl || 'http://localhost:3000').replace(/\/$/, ''); }

async function request(path: string, opts: any = {}) {
  const token = localStorage.getItem('accessToken');
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(base() + path, { ...opts, headers });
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