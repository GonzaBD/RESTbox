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
  addCollection: (name: string) => Collection;
  renameCollection: (id: string, name: string) => void;
  updateCollection: (id: string, patch: Partial<Collection>) => void;
  deleteCollection: (id: string) => void;
  duplicateCollection: (id: string) => Collection | undefined;
  addFolder: (collectionId: string, name: string, parentId?: string) => Folder;
  deleteFolder: (id: string) => void;
  addRequest: (req: Partial<ApiRequest> & { collectionId?: string; folderId?: string }) => ApiRequest;
  updateRequest: (id: string, patch: Partial<ApiRequest>) => void;
  deleteRequest: (id: string) => void;
  duplicateRequest: (id: string) => ApiRequest | undefined;
  moveRequest: (id: string, collectionId?: string, folderId?: string) => void;
  importCollection: (coll: any, folders: any[], requests: any[]) => void;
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
        mappedCollections.push({ id: c.id, name: c.name, description: c.description, variables: c.variables || [], createdAt: new Date(c.created_at).getTime(), updatedAt: new Date(c.updated_at).getTime() });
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
  addCollection: (name) => {
    const c: Collection = { id: uid(), name, createdAt: Date.now(), updatedAt: Date.now(), variables: [] };
    set(s => ({ collections: [...s.collections, c] }));
    get().save();
    return c;
  },
  renameCollection: (id, name) => {
    set(s => ({ collections: s.collections.map(c => c.id === id ? { ...c, name, updatedAt: Date.now() } : c) }));
    get().save();
  },
  updateCollection: (id, patch) => {
    set(s => ({ collections: s.collections.map(c => c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c) }));
    get().save();
  },
  deleteCollection: (id) => {
    set(s => ({
      collections: s.collections.filter(c => c.id !== id),
      folders: s.folders.filter(f => f.collectionId !== id),
      requests: s.requests.filter(r => r.collectionId !== id),
    }));
    get().save();
  },
  duplicateCollection: (id) => {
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
  addFolder: (collectionId, name, parentId) => {
    const f: Folder = { id: uid(), name, collectionId, parentId, order: 0 };
    set(s => ({ folders: [...s.folders, f] }));
    get().save();
    return f;
  },
  deleteFolder: (id) => {
    // delete folder and its requests; move? simpler delete
    set(s => ({
      folders: s.folders.filter(f => f.id !== id && f.parentId !== id),
      requests: s.requests.filter(r => r.folderId !== id),
    }));
    get().save();
  },
  addRequest: (req) => {
    const r: ApiRequest = {
      id: uid(),
      name: req.name || 'Petición sin título',
      method: req.method || 'GET',
      url: req.url || '',
      params: req.params || [],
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
  updateRequest: (id, patch) => {
    set(s => ({ requests: s.requests.map(r => r.id === id ? { ...r, ...patch, updatedAt: Date.now() } : r) }));
    get().save();
  },
  deleteRequest: (id) => {
    set(s => ({ requests: s.requests.filter(r => r.id !== id) }));
    get().save();
  },
  duplicateRequest: (id) => {
    const r = get().requests.find(x => x.id === id);
    if (!r) return undefined;
    const copy = { ...r, id: uid(), name: r.name + ' (copy)', createdAt: Date.now(), updatedAt: Date.now() };
    set(s => ({ requests: [...s.requests, copy] }));
    get().save();
    return copy;
  },
  moveRequest: (id, collectionId, folderId) => {
    set(s => ({ requests: s.requests.map(r => r.id === id ? { ...r, collectionId, folderId } : r) }));
    get().save();
  },
  importCollection: (coll, folders, requests) => {
    set(s => ({
      collections: [...s.collections, coll],
      folders: [...s.folders, ...folders],
      requests: [...s.requests, ...requests],
    }));
    get().save();
  },
}));