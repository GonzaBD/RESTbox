import { create } from 'zustand';
import { uid } from '../utils/id';
import type { Collection, Folder, ApiRequest } from '../types/models';
import { storage } from '../services/storage';
import { remoteApi } from '../services/remoteApi';

interface State {
  collections: Collection[];
  folders: Folder[];
  requests: ApiRequest[]; // saved requests
  loaded: boolean;
  load: () => Promise<void>;
  save: () => Promise<void>;
  loadRemote: (workspaceId: string) => Promise<void>;
  addCollection: (name: string) => Promise<Collection>;
  renameCollection: (id: string, name: string) => Promise<void>;
  updateCollection: (id: string, patch: Partial<Collection>) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  duplicateCollection: (id: string) => Promise<Collection | undefined>;
  addFolder: (collectionId: string, name: string, parentId?: string) => Promise<Folder>;
  deleteFolder: (id: string) => Promise<void>;
  addRequest: (req: Partial<ApiRequest> & { collectionId?: string; folderId?: string }) => Promise<ApiRequest>;
  updateRequest: (id: string, patch: Partial<ApiRequest>) => Promise<void>;
  deleteRequest: (id: string) => Promise<void>;
  duplicateRequest: (id: string) => Promise<ApiRequest | undefined>;
  moveRequest: (id: string, collectionId?: string, folderId?: string) => Promise<void>;
  importCollection: (coll: any, folders: any[], requests: any[]) => Promise<void>;
}

export const useCollections = create<State>((set, get) => ({
  collections: [],
  folders: [],
  requests: [],
  loaded: false,
  load: async () => {
    const data = await storage.get<any>('collections');
    if (data) {
      set({ collections: data.collections || [], folders: data.folders || [], requests: data.requests || [], loaded: true });
    } else {
      set({ loaded: true });
    }
  },
  save: async () => {
    const { collections, folders, requests } = get();
    await storage.set('collections', { collections, folders, requests });
  },
  loadRemote: async (workspaceId: string) => {
    try {
      const colls = await remoteApi.listCollections(workspaceId);
      const mappedCollections: Collection[] = [];
      const mappedFolders: Folder[] = [];
      const mappedRequests: ApiRequest[] = [];
      for (const c of colls) {
        const detail = await remoteApi.getCollection(c.id);
        mappedCollections.push({ id: c.id, name: c.name, description: c.description, variables: c.variables || [], createdBy: c.created_by, createdByName: c.created_by_name, createdAt: new Date(c.created_at).getTime(), updatedAt: new Date(c.updated_at).getTime() });
        for (const f of (detail.folders || [])) {
          mappedFolders.push({ id: f.id, name: f.name, collectionId: c.id, parentId: f.parent_id || undefined, order: f.order || 0 });
        }
        for (const r of (detail.requests || [])) {
          mappedRequests.push({
            id: r.id, name: r.name, method: r.method, url: r.url || '',
            params: r.params || [], pathParams: r.path_params || [], headers: r.headers || [],
            auth: r.auth || { type: 'none' }, body: r.body || { type: 'none' }, config: r.config || {},
            preScript: r.pre_script, postScript: r.post_script, tests: r.tests,
            collectionId: c.id, folderId: r.folder_id || undefined,
            createdAt: new Date(r.created_at).getTime(), updatedAt: new Date(r.updated_at).getTime(),
          });
        }
      }
      set({ collections: mappedCollections, folders: mappedFolders, requests: mappedRequests, loaded: true });
    } catch (e) { console.error('loadRemote collections failed', e); }
  },
  addCollection: async (name) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote && auth.currentWorkspaceId) {
      try {
        const remote = await remoteApi.createCollection({ workspaceId: auth.currentWorkspaceId, name });
        const c: Collection = { id: remote.id, name: remote.name, description: remote.description, variables: remote.variables || [], createdAt: new Date(remote.created_at).getTime(), updatedAt: new Date(remote.updated_at).getTime() };
        set(s => ({ collections: [...s.collections, c] }));
        get().save();
        return c;
      } catch (e) { console.error('remote addCollection failed', e); }
    }
    const c: Collection = { id: uid(), name, createdAt: Date.now(), updatedAt: Date.now(), variables: [] };
    set(s => ({ collections: [...s.collections, c] }));
    get().save();
    return c;
  },
  renameCollection: async (id, name) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateCollection(id, { name }); } catch (e: any) {
        if (e?.status === 409) throw e;
        console.error('remote renameCollection failed', e);
      }
    }
    set(s => ({ collections: s.collections.map(c => c.id === id ? { ...c, name, updatedAt: Date.now() } : c) }));
    get().save();
  },
  updateCollection: async (id, patch) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateCollection(id, patch); } catch (e: any) {
        if (e?.status === 409) throw e;
        console.error('remote updateCollection failed', e);
      }
    }
    set(s => ({ collections: s.collections.map(c => c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c) }));
    get().save();
  },
  deleteCollection: async (id) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.deleteCollection(id); } catch (e) { console.error('remote deleteCollection failed', e); }
    }
    set(s => ({
      collections: s.collections.filter(c => c.id !== id),
      folders: s.folders.filter(f => f.collectionId !== id),
      requests: s.requests.filter(r => r.collectionId !== id),
    }));
    get().save();
  },
  duplicateCollection: async (id) => {
    const c = get().collections.find(x => x.id === id);
    if (!c) return undefined;
    const newId = uid();
    const copy: Collection = { ...c, id: newId, name: c.name + ' Copy', createdAt: Date.now(), updatedAt: Date.now() };
    const folders = get().folders.filter(f => f.collectionId === id).map(f => ({ ...f, id: uid(), collectionId: newId }));
    const folderMap: Record<string, string> = {};
    get().folders.filter(f => f.collectionId === id).forEach((f, i) => { folderMap[f.id] = folders[i].id; });
    const requests = get().requests.filter(r => r.collectionId === id).map(r => ({ ...r, id: uid(), collectionId: newId, folderId: r.folderId ? folderMap[r.folderId] : undefined, createdAt: Date.now(), updatedAt: Date.now() }));
    set(s => ({
      collections: [...s.collections, copy],
      folders: [...s.folders, ...folders],
      requests: [...s.requests, ...requests],
    }));
    get().save();
    return copy;
  },
  addFolder: async (collectionId, name, parentId) => {
    const f: Folder = { id: uid(), name, collectionId, parentId, order: 0 };
    set(s => ({ folders: [...s.folders, f] }));
    get().save();
    return f;
  },
  deleteFolder: async (id) => {
    set(s => ({
      folders: s.folders.filter(f => f.id !== id && f.parentId !== id),
      requests: s.requests.filter(r => r.folderId !== id),
    }));
    get().save();
  },
  addRequest: async (req) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    let id = uid();
    if (auth.remote && req.collectionId) {
      try {
        const remote = await remoteApi.createRequest(req.collectionId, {
          name: req.name || 'Petición sin título',
          method: req.method || 'GET',
          url: req.url || '',
          params: req.params || [],
          pathParams: req.pathParams || [],
          headers: req.headers || [],
          auth: req.auth || { type: 'none' },
          body: req.body || { type: 'none' },
          config: req.config || {},
          folderId: req.folderId,
          preScript: req.preScript,
          postScript: req.postScript,
          tests: req.tests,
        });
        id = remote.id;
      } catch (e) { console.error('remote addRequest failed', e); }
    }
    const r: ApiRequest = {
      id,
      name: req.name || 'Petición sin título',
      method: req.method || 'GET',
      url: req.url || '',
      params: req.params || [],
      pathParams: req.pathParams,
      headers: req.headers || [],
      auth: req.auth || { type: 'none' },
      body: req.body || { type: 'none' },
      config: req.config || { timeout: 30000, followRedirects: true },
      collectionId: req.collectionId,
      folderId: req.folderId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      preScript: req.preScript,
      postScript: req.postScript,
      tests: req.tests,
    };
    set(s => ({ requests: [...s.requests, r] }));
    get().save();
    return r;
  },
  updateRequest: async (id, patch) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateRequest(id, patch); } catch (e: any) {
        if (e?.status === 409) throw e;
        console.error('remote updateRequest failed', e);
      }
    }
    set(s => ({ requests: s.requests.map(r => r.id === id ? { ...r, ...patch, updatedAt: Date.now() } : r) }));
    get().save();
  },
  deleteRequest: async (id) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.deleteRequest(id); } catch (e) { console.error('remote deleteRequest failed', e); }
    }
    set(s => ({ requests: s.requests.filter(r => r.id !== id) }));
    get().save();
  },
  duplicateRequest: async (id) => {
    const r = get().requests.find(x => x.id === id);
    if (!r) return undefined;
    const copy = { ...r, id: uid(), name: r.name + ' (copy)', createdAt: Date.now(), updatedAt: Date.now() };
    set(s => ({ requests: [...s.requests, copy] }));
    get().save();
    return copy;
  },
  moveRequest: async (id, collectionId, folderId) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateRequest(id, { collectionId, folderId }); } catch (e) { console.error('remote moveRequest failed', e); }
    }
    set(s => ({ requests: s.requests.map(r => r.id === id ? { ...r, collectionId, folderId } : r) }));
    get().save();
  },
  importCollection: async (coll, folders, requests) => {
    set(s => ({
      collections: [...s.collections, coll],
      folders: [...s.folders, ...folders],
      requests: [...s.requests, ...requests],
    }));
    get().save();
  },
}));