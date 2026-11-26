import { create } from 'zustand';
import { uid } from '../utils/id';
import type { Environment, KV } from '../types/models';
import { storage } from '../services/storage';
import { remoteApi } from '../services/remoteApi';

interface State {
  environments: Environment[];
  activeId: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  save: () => Promise<void>;
  loadRemote: (workspaceId: string) => Promise<void>;
  add: (name: string) => Environment;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => Environment | undefined;
  updateVars: (id: string, vars: KV[]) => void;
  setActive: (id: string | null) => void;
  active: () => Environment | undefined;
  globals: KV[];
  setGlobals: (vars: KV[]) => void;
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
      const mapped = envs.map((e: any) => ({ id: e.id, name: e.name, variables: e.variables || [], active: false }));
      set(s => {
        const activeId = s.activeId && mapped.some((m: any) => m.id === s.activeId) ? s.activeId : (mapped[0]?.id || null);
        return { environments: mapped.map((e: any) => ({ ...e, active: e.id === activeId })), activeId, loaded: true };
      });
    } catch (e) { console.error('loadRemote envs failed', e); }
  },
  add: (name) => {
    const e: Environment = { id: uid(), name, variables: [], active: false };
    set(s => ({ environments: [...s.environments, e] }));
    get().save();
    return e;
  },
  rename: (id, name) => {
    set(s => ({ environments: s.environments.map(e => e.id === id ? { ...e, name } : e) }));
    get().save();
  },
  remove: (id) => {
    set(s => ({ environments: s.environments.filter(e => e.id !== id), activeId: s.activeId === id ? null : s.activeId }));
    get().save();
  },
  duplicate: (id) => {
    const e = get().environments.find(x => x.id === id);
    if (!e) return undefined;
    const copy: Environment = { ...e, id: uid(), name: e.name + ' Copy', active: false, variables: e.variables.map(v => ({ ...v, id: uid() })) };
    set(s => ({ environments: [...s.environments, copy] }));
    get().save();
    return copy;
  },
  updateVars: (id, vars) => {
    set(s => ({ environments: s.environments.map(e => e.id === id ? { ...e, variables: vars } : e) }));
    get().save();
  },
  setActive: (id) => {
    set(s => ({ activeId: id, environments: s.environments.map(e => ({ ...e, active: e.id === id })) }));
    get().save();
  },
  active: () => get().environments.find(e => e.id === get().activeId),
  setGlobals: (vars) => { set({ globals: vars }); get().save(); },
}));