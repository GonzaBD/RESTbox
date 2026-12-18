import { create } from 'zustand';
import { uid } from '../utils/id';
import type { User } from '../types/models';
import { globalStorage as storage } from '../services/storage';
import { remoteApi, setTokens, clearTokens, jwtSub } from '../services/remoteApi';
import { rememberAccount, openRefreshToken, forgetAccount, listAccounts } from '../services/accounts';

const USERS_KEY = 'auth:users';
const SESSION_KEY = 'auth:session';

interface State {
  users: User[];
  currentUser: User | null;
  remote: boolean;
  organizations: any[];
  workspaces: any[];
  currentOrgId: string | null;
  currentWorkspaceId: string | null;
  currentOrgRole: string | null;
  currentWorkspaceRole: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  saveUsers: () => Promise<void>;
  register: (username: string, password: string, role?: User['role'], displayName?: string) => Promise<User | null>;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  deleteUser: (id: string) => Promise<void>;
  updateUser: (id: string, patch: Partial<User> & { password?: string }) => Promise<void>;
  isAdmin: () => boolean;
  remoteLogin: (email: string, password: string) => Promise<boolean>;
  remoteRegister: (email: string, password: string, name?: string) => Promise<boolean>;
  loadOrgs: () => Promise<void>;
  loadWorkspaces: (orgId: string) => Promise<void>;
  setOrg: (id: string | null) => void;
  setWorkspace: (id: string | null) => void;
  isViewer: () => boolean;
  remoteLogout: () => void;
  quickLogin: (userId: string) => Promise<'ok' | 'expired' | 'error'>;
}

export const useAuth = create<State>((set, get) => ({
  users: [],
  currentUser: null,
  remote: false,
  organizations: [],
  workspaces: [],
  currentOrgId: null,
  currentWorkspaceId: null,
  currentOrgRole: null,
  currentWorkspaceRole: null,
  loaded: false,
  load: async () => {
    const users = (await storage.get<User[]>(USERS_KEY)) || [];
    const sessionUserId = await storage.get<string>(SESSION_KEY);
    let currentUser = sessionUserId ? users.find(u => u.id === sessionUserId) || null : null;
    let remote = false;
    // seed admin if none
    if (users.length === 0) {
      if (!window?.api?.crypto) {
        const admin: User = { id: uid(), username: 'admin', displayName: 'Administrator', role: 'admin', passwordHash: 'admin', salt: '', createdAt: Date.now() };
        users.push(admin);
        await storage.set(USERS_KEY, users);
      } else {
        const { hash, salt } = await window.api.crypto.hashPassword('admin');
        const admin: User = { id: uid(), username: 'admin', displayName: 'Administrator', role: 'admin', passwordHash: hash, salt, createdAt: Date.now() };
        users.push(admin);
        await storage.set(USERS_KEY, users);
      }
    }
    // restore remote session if a token exists
    const token = (typeof localStorage !== 'undefined') ? localStorage.getItem('accessToken') : null;
    if (token) {
      try {
        const me = await remoteApi.me();
        currentUser = { id: me.user.id, username: me.user.email, displayName: me.user.name, role: 'editor', passwordHash: '', salt: '', createdAt: Date.now() } as any;
        remote = true;
        // load orgs/workspaces in background
        setTimeout(() => { useAuth.getState().loadOrgs(); }, 0);
      } catch (e) {
        // token invalid/expired -> clear
        clearTokens();
        currentUser = null;
        remote = false;
      }
    }
    set({ users, currentUser, remote, loaded: true });
  },
  saveUsers: async () => {
    await storage.set(USERS_KEY, get().users);
  },
  register: async (username, password, role = 'editor', displayName) => {
    if (get().users.some(u => u.username === username)) return null;
    const { hash, salt } = await window.api.crypto.hashPassword(password);
    const u: User = { id: uid(), username, displayName: displayName || username, role, passwordHash: hash, salt, createdAt: Date.now() };
    set(s => ({ users: [...s.users, u] }));
    await get().saveUsers();
    return u;
  },
  login: async (username, password) => {
    const u = get().users.find(x => x.username === username);
    if (!u) return false;
    let ok = false;
    if (!window?.api?.crypto || !u.salt) {
      ok = password === u.passwordHash;
    } else {
      ok = await window.api.crypto.verifyPassword(password, u.passwordHash, u.salt);
    }
    if (!ok) return false;
    set({ currentUser: u });
    await storage.set(SESSION_KEY, u.id);
    return true;
  },
  logout: () => {
    set({ currentUser: null });
    storage.set(SESSION_KEY, null);
  },
  deleteUser: async (id) => {
    set(s => ({ users: s.users.filter(u => u.id !== id) }));
    await get().saveUsers();
    if (get().currentUser?.id === id) get().logout();
  },
  updateUser: async (id, patch) => {
    const users = [...get().users];
    const idx = users.findIndex(u => u.id === id);
    if (idx < 0) return;
    if (patch.password) {
      const { hash, salt } = await window.api.crypto.hashPassword(patch.password);
      users[idx].passwordHash = hash;
      users[idx].salt = salt;
    }
    const { password, ...rest } = patch;
    users[idx] = { ...users[idx], ...rest };
    set({ users });
    await get().saveUsers();
    if (get().currentUser?.id === id) set({ currentUser: users[idx] });
  },
  isAdmin: () => get().currentUser?.role === 'admin',
  remoteLogin: async (email, password) => {
    try {
      const out = await remoteApi.login(email, password);
      setTokens(out.accessToken, out.refreshToken);
      const me = await remoteApi.me();
      await rememberAccount(me.user, out.refreshToken);
      set({ currentUser: { id: me.user.id, username: me.user.email, displayName: me.user.name, role: 'editor', passwordHash: '', salt: '', createdAt: Date.now() } as any, remote: true });
      await get().loadOrgs();
      return true;
    } catch (e) { return false; }
  },
  quickLogin: async (userId) => {
    const acc = (await listAccounts()).find(a => a.userId === userId);
    if (!acc) return 'expired';
    // Candidatos: el sello de la tarjeta y, si es del mismo usuario, el de localStorage
    // (puede estar más nuevo si el sello no llegó a actualizarse tras una rotación).
    const candidates: string[] = [];
    const sealedRt = await openRefreshToken(acc);
    if (sealedRt) candidates.push(sealedRt);
    const localRt = localStorage.getItem('refreshToken');
    if (localRt && !candidates.includes(localRt) && jwtSub(localRt) === userId) candidates.push(localRt);
    if (!candidates.length) { await forgetAccount(userId); return 'expired'; }
    for (const rt of candidates) {
      try {
        const out = await remoteApi.refresh(rt);
        setTokens(out.accessToken, out.refreshToken);
        const me = await remoteApi.me();
        await rememberAccount(me.user, out.refreshToken);
        set({ currentUser: { id: me.user.id, username: me.user.email, displayName: me.user.name, role: 'editor', passwordHash: '', salt: '', createdAt: Date.now() } as any, remote: true });
        await get().loadOrgs();
        return 'ok';
      } catch (e: any) {
        if (e?.status !== 401) return 'error';
      }
    }
    await forgetAccount(userId);
    clearTokens();
    return 'expired';
  },
  remoteRegister: async (email, password, name) => {
    try {
      const out = await remoteApi.register(email, password, name);
      setTokens(out.accessToken, out.refreshToken);
      const me = await remoteApi.me();
      await rememberAccount(me.user, out.refreshToken);
      set({ currentUser: { id: me.user.id, username: me.user.email, displayName: me.user.name, role: 'editor', passwordHash: '', salt: '', createdAt: Date.now() } as any, remote: true });
      await get().loadOrgs();
      return true;
    } catch (e) { return false; }
  },
  loadOrgs: async () => {
    try {
      const orgs = await remoteApi.listOrgs();
      set({ organizations: orgs });
      if (orgs.length && !get().currentOrgId) set({ currentOrgId: orgs[0].id, currentOrgRole: orgs[0].role || null });
      if (get().currentOrgId) {
        const cur = orgs.find((o: any) => o.id === get().currentOrgId);
        if (cur) set({ currentOrgRole: cur.role || null });
        await get().loadWorkspaces(get().currentOrgId!);
      }
    } catch (e) {}
  },
  loadWorkspaces: async (orgId) => {
    try {
      const ws = await remoteApi.listWorkspaces(orgId);
      set({ workspaces: ws });
      if (ws.length && !get().currentWorkspaceId) set({ currentWorkspaceId: ws[0].id, currentWorkspaceRole: ws[0].role || null });
      const cur = ws.find((w: any) => w.id === get().currentWorkspaceId);
      if (cur) set({ currentWorkspaceRole: cur.role || null });
    } catch (e) {}
  },
  setOrg: (id) => {
    const org = get().organizations.find((o: any) => o.id === id);
    set({ currentOrgId: id, currentWorkspaceId: null, currentWorkspaceRole: null, workspaces: [], currentOrgRole: org?.role || null });
    if (id) get().loadWorkspaces(id);
  },
  setWorkspace: (id) => {
    const ws = get().workspaces.find((w: any) => w.id === id);
    set({ currentWorkspaceId: id, currentWorkspaceRole: ws?.role || null });
  },
  isViewer: () => get().currentWorkspaceRole === 'viewer' || get().currentOrgRole === 'viewer',
  remoteLogout: () => { clearTokens(); set({ currentUser: null, remote: false, organizations: [], workspaces: [], currentOrgId: null, currentWorkspaceId: null, currentOrgRole: null, currentWorkspaceRole: null }); },
}));