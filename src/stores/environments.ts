import { create } from 'zustand';
import { uid } from '../utils/id';
import type { Environment, KV } from '../types/models';
import { storage } from '../services/storage';
import { remoteApi } from '../services/remoteApi';
import { message } from 'antd';

interface State {
  environments: Environment[];
  activeId: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  save: () => Promise<void>;
  loadRemote: (workspaceId: string) => Promise<void>;
  add: (name: string) => Promise<Environment>;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  duplicate: (id: string) => Promise<Environment | undefined>;
  updateVars: (id: string, vars: KV[]) => Promise<void>;
  setActive: (id: string | null) => Promise<void>;
  active: () => Environment | undefined;
  globals: KV[];
  setGlobals: (vars: KV[]) => Promise<void>;
}

export const useEnvironments = create<State>((set, get) => ({
  environments: [],
  activeId: null,
  loaded: false,
  globals: [],
  load: async () => {
    const data = await storage.get<any>('environments');
    if (data) {
      set({ environments: data.environments || [], activeId: data.activeId || null, globals: data.globals || [], loaded: true });
    } else {
      set({ loaded: true });
    }
  },
  save: async () => {
    const { environments, activeId, globals } = get();
    await storage.set('environments', { environments, activeId, globals });
  },
  loadRemote: async (workspaceId: string) => {
    try {
      const envs = await remoteApi.listEnvironments(workspaceId);
      const mapped = envs.map((e: any) => ({ id: e.id, name: e.name, variables: e.variables || [], active: false, createdBy: e.created_by, createdByName: e.created_by_name }));
      set(s => {
        const activeId = s.activeId && mapped.some((m: any) => m.id === s.activeId) ? s.activeId : (mapped[0]?.id || null);
        return { environments: mapped.map((e: any) => ({ ...e, active: e.id === activeId })), activeId, loaded: true };
      });
      const globals = await remoteApi.getGlobals(workspaceId);
      set({ globals });
    } catch (e) { console.error('loadRemote envs failed', e); }
  },
  add: async (name) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    let id = uid();
    if (auth.remote && auth.currentWorkspaceId) {
      try {
        const remote = await remoteApi.createEnvironment({ workspaceId: auth.currentWorkspaceId, name, variables: [] });
        id = remote.id;
      } catch (e: any) { console.error('remote add env failed', e); message.error('No se pudo guardar el entorno en el servidor: ' + (e?.message || 'error')); }
    }
    const e: Environment = { id, name, variables: [], active: false };
    set(s => ({ environments: [...s.environments, e] }));
    get().save();
    return e;
  },
  rename: async (id, name) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateEnvironment(id, { name }); } catch (e: any) {
        if (e?.status === 409) throw e;
        console.error('remote rename env failed', e);
      }
    }
    set(s => ({ environments: s.environments.map(e => e.id === id ? { ...e, name } : e) }));
    get().save();
  },
  remove: async (id) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.deleteEnvironment(id); } catch (e) { console.error('remote remove env failed', e); }
    }
    set(s => ({ environments: s.environments.filter(e => e.id !== id), activeId: s.activeId === id ? null : s.activeId }));
    get().save();
  },
  duplicate: async (id) => {
    const e = get().environments.find(x => x.id === id);
    if (!e) return undefined;
    const created = await get().add(e.name + ' Copy');
    await get().updateVars(created.id, e.variables.map(v => ({ ...v, id: uid() })));
    const copy = get().environments.find(x => x.id === created.id) || created;
    return copy;
  },
  updateVars: async (id, vars) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateEnvironment(id, { variables: vars }); } catch (e: any) {
        if (e?.status === 409) throw e;
        console.error('remote updateVars failed', e);
        message.error('No se pudieron guardar las variables en el servidor: ' + (e?.message || 'error'));
      }
    }
    set(s => ({ environments: s.environments.map(e => e.id === id ? { ...e, variables: vars } : e) }));
    get().save();
  },
  setActive: async (id) => {
    set(s => ({ activeId: id, environments: s.environments.map(e => ({ ...e, active: e.id === id })) }));
    get().save();
  },
  active: () => get().environments.find(e => e.id === get().activeId),
  setGlobals: async (vars) => {
    set({ globals: vars });
    get().save();
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote && auth.currentWorkspaceId) {
      try { await remoteApi.setGlobals(auth.currentWorkspaceId, vars); } catch (e) { console.error('remote setGlobals failed', e); }
    }
  },
}));