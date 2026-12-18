import { create } from 'zustand';
import { uid } from '../utils/id';
import type { Collection, Folder, ApiRequest } from '../types/models';
import { storage } from '../services/storage';
import { remoteApi } from '../services/remoteApi';
import { message } from 'antd';

// Calcula el "order" para insertar en sibs[idx] sin renumerar a todos los hermanos.
// Si no hay hueco entero entre vecinos, pide renumeración.
function computeOrder(sibs: { order?: number }[], idx: number): { order: number; renumber: boolean } {
  const prev = sibs[idx - 1];
  const next = sibs[idx + 1];
  const po = prev?.order ?? 0;
  const no = next?.order ?? 0;
  if (!prev && !next) return { order: 10, renumber: false };
  if (!prev) return { order: no - 10, renumber: false };
  if (!next) return { order: po + 10, renumber: false };
  if (no - po >= 2) return { order: Math.floor((po + no) / 2), renumber: false };
  return { order: 0, renumber: true };
}

interface State {
  collections: Collection[];
  folders: Folder[];
  requests: ApiRequest[]; // saved requests
  loaded: boolean;
  syncing: boolean;
  syncError: boolean;
  loadedWorkspaceId: string | null;
  revealKey: string | null;
  revealTs: number;
  setReveal: (key: string | null) => void;
  importing: { label: string; done: number; total: number } | null;
  activeCollectionId: string | null;
  setActiveCollection: (id: string | null) => void;
  activeFolderId: string | null;
  setActiveFolder: (id: string | null) => void;
  load: () => Promise<void>;
  save: () => Promise<void>;
  loadRemote: (workspaceId: string) => Promise<void>;
  addCollection: (name: string, parentId?: string) => Promise<Collection>;
  moveCollection: (id: string, parentId: string | undefined) => Promise<void>;
  renameCollection: (id: string, name: string) => Promise<void>;
  updateCollection: (id: string, patch: Partial<Collection>) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  duplicateCollection: (id: string) => Promise<Collection | undefined>;
  addFolder: (collectionId: string, name: string, parentId?: string) => Promise<Folder>;
  deleteFolder: (id: string) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  moveFolder: (id: string, parentId: string | undefined, collectionId: string, beforeId?: string) => Promise<boolean>;
  addRequest: (req: Partial<ApiRequest> & { collectionId?: string; folderId?: string }) => Promise<ApiRequest>;
  updateRequest: (id: string, patch: Partial<ApiRequest>) => Promise<void>;
  deleteRequest: (id: string) => Promise<void>;
  duplicateRequest: (id: string) => Promise<ApiRequest | undefined>;
  moveRequest: (id: string, collectionId?: string, folderId?: string, beforeId?: string) => Promise<boolean>;
  importCollection: (coll: any, folders: any[], requests: any[]) => Promise<void>;
}

export const useCollections = create<State>((set, get) => ({
  collections: [],
  folders: [],
  requests: [],
  loaded: false,
  syncing: false,
  syncError: false,
  loadedWorkspaceId: null,
  revealKey: null,
  revealTs: 0,
  setReveal: (key) => set({ revealKey: key, revealTs: Date.now() }),
  importing: null,
  activeCollectionId: null,
  setActiveCollection: (id) => set({ activeCollectionId: id }),
  activeFolderId: null,
  setActiveFolder: (id) => set({ activeFolderId: id }),
  load: async () => {
    const data = await storage.get<any>('collections');
    if (data) {
      let wsId: string | undefined;
      try { const { useAuth } = await import('./auth'); wsId = useAuth.getState().currentWorkspaceId || undefined; } catch {}
      const stamped = data.workspaceId as string | undefined;
      if (!stamped || !wsId || stamped === wsId) {
        set({ collections: data.collections || [], folders: data.folders || [], requests: data.requests || [], loaded: true });
      } else {
        set({ loaded: true });
      }
    } else {
      set({ loaded: true });
    }
  },
  save: async () => {
    const { collections, folders, requests } = get();
    let workspaceId: string | undefined;
    try { const { useAuth } = await import('./auth'); const a = useAuth.getState(); workspaceId = a.remote ? (a.currentWorkspaceId || undefined) : undefined; } catch {}
    await storage.set('collections', { workspaceId, collections, folders, requests });
  },
  loadRemote: async (workspaceId: string) => {
    set({ syncing: true, syncError: false });
    try {
      const colls = await remoteApi.listCollections(workspaceId);
      const mappedCollections: Collection[] = [];
      const mappedFolders: Folder[] = [];
      const mappedRequests: ApiRequest[] = [];
      for (const c of colls) {
        const detail = await remoteApi.getCollection(c.id);
        mappedCollections.push({ id: c.id, name: c.name, parentId: c.parent_id || undefined, description: c.description, variables: c.variables || [], createdBy: c.created_by, createdByName: c.created_by_name, createdAt: new Date(c.created_at).getTime(), updatedAt: new Date(c.updated_at).getTime() });
        for (const f of (detail.folders || [])) {
          mappedFolders.push({ id: f.id, name: f.name, collectionId: c.id, parentId: f.parent_id || undefined, order: f.order || 0 });
        }
        for (const r of (detail.requests || [])) {
          mappedRequests.push({
            id: r.id, name: r.name, method: r.method, url: r.url || '',
            params: r.params || [], pathParams: r.path_params || [], headers: r.headers || [],
            auth: r.auth || { type: 'none' }, body: r.body || { type: 'none' }, config: r.config || {},
            preScript: r.pre_script, postScript: r.post_script, tests: r.tests,
            collectionId: c.id, folderId: r.folder_id || undefined, order: r.order ?? 0,
            createdAt: new Date(r.created_at).getTime(), updatedAt: new Date(r.updated_at).getTime(),
          });
        }
      }
      set({ collections: mappedCollections, folders: mappedFolders, requests: mappedRequests, loaded: true, syncing: false, syncError: false, loadedWorkspaceId: workspaceId });
      await storage.set('collections', { workspaceId, collections: mappedCollections, folders: mappedFolders, requests: mappedRequests });
    } catch (e) { console.error('loadRemote collections failed', e); set({ syncing: false, syncError: true }); }
  },
  addCollection: async (name, parentId) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote && auth.currentWorkspaceId) {
      try {
        const remote = await remoteApi.createCollection({ workspaceId: auth.currentWorkspaceId, name, parentId: parentId || null });
        const c: Collection = { id: remote.id, name: remote.name, parentId: remote.parent_id || parentId || undefined, description: remote.description, variables: remote.variables || [], createdAt: new Date(remote.created_at).getTime(), updatedAt: new Date(remote.updated_at).getTime() };
        set(s => ({ collections: [...s.collections, c] }));
        get().save();
        return c;
      } catch (e) { console.error('remote addCollection failed', e); message.error('No se pudo crear la colección en el servidor: ' + ((e as any)?.message || 'error')); }
    }
    const c: Collection = { id: uid(), name, parentId: parentId || undefined, createdAt: Date.now(), updatedAt: Date.now(), variables: [] };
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
      collections: s.collections.filter(c => c.id !== id).map(c => c.parentId === id ? { ...c, parentId: undefined } : c),
      folders: s.folders.filter(f => f.collectionId !== id),
      requests: s.requests.filter(r => r.collectionId !== id),
    }));
    get().save();
  },
  moveCollection: async (id, parentId) => {
    const all = get().collections;
    const drag = all.find(c => c.id === id);
    if (!drag) return;
    const newParentId = parentId || undefined;
    if ((drag.parentId || undefined) === newParentId) return;
    if (newParentId) {
      const descendants = new Set<string>();
      const queue = [id];
      while (queue.length) {
        const cur = queue.shift() as string;
        all.filter(c => c.parentId === cur).forEach(c => { if (!descendants.has(c.id)) { descendants.add(c.id); queue.push(c.id); } });
      }
      if (newParentId === id || descendants.has(newParentId)) {
        message.warning('Una colección no puede anidarse dentro de sí misma');
        return;
      }
    }
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateCollection(id, { parentId: newParentId ?? null } as any); } catch (e) { console.error('remote moveCollection failed', e); message.error('No se pudo mover la colección en el servidor'); }
    }
    set(s => ({ collections: s.collections.map(c => c.id === id ? { ...c, parentId: newParentId, updatedAt: Date.now() } : c) }));
    get().save();
  },
  duplicateCollection: async (id) => {
    const c = get().collections.find(x => x.id === id);
    if (!c) return undefined;
    const newId = uid();
    const copy: Collection = { ...c, id: newId, name: c.name + ' Copy', createdAt: Date.now(), updatedAt: Date.now() };
    const origFolders = get().folders.filter(f => f.collectionId === id);
    const folderMap: Record<string, string> = {};
    origFolders.forEach(f => { folderMap[f.id] = uid(); });
    const folders = origFolders.map(f => ({ ...f, id: folderMap[f.id], collectionId: newId, parentId: f.parentId ? folderMap[f.parentId] : undefined }));
    const requests = get().requests.filter(r => r.collectionId === id).map(r => ({ ...r, id: uid(), collectionId: newId, folderId: r.folderId ? folderMap[r.folderId] : undefined, createdAt: Date.now(), updatedAt: Date.now() }));
    const { useAuth } = await import('./auth');
    if (useAuth.getState().remote) {
      await get().importCollection(copy, folders, requests);
      return copy;
    }
    set(s => ({
      collections: [...s.collections, copy],
      folders: [...s.folders, ...folders],
      requests: [...s.requests, ...requests],
    }));
    get().save();
    return copy;
  },
  addFolder: async (collectionId, name, parentId) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    let id = uid();
    const sibFolders = get().folders.filter(f => f.collectionId === collectionId && (f.parentId || undefined) === (parentId || undefined));
    const order = sibFolders.length ? Math.max(...sibFolders.map(f => f.order || 0)) + 10 : 10;
    if (auth.remote) {
      try { const rf = await remoteApi.createFolder(collectionId, { name, parentId, order }); id = rf.id; } catch (e) { console.error('remote addFolder failed', e); }
    }
    const f: Folder = { id, name, collectionId, parentId, order };
    set(s => ({ folders: [...s.folders, f] }));
    get().save();
    return f;
  },
  deleteFolder: async (id) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    const order = [id];
    for (let i = 0; i < order.length; i++) {
      get().folders.filter(f => f.parentId === order[i]).forEach(f => order.push(f.id));
    }
    const ids = new Set(order);
    const reqIds = get().requests.filter(r => r.folderId && ids.has(r.folderId)).map(r => r.id);
    if (auth.remote) {
      for (const rid of reqIds) {
        try { await remoteApi.deleteRequest(rid); } catch (e) { console.error('remote deleteRequest failed', e); }
      }
      for (const fid of [...order].reverse()) {
        try { await remoteApi.deleteFolder(fid); } catch (e) { console.error('remote deleteFolder failed', e); }
      }
    }
    set(s => ({
      folders: s.folders.filter(f => !ids.has(f.id)),
      requests: s.requests.filter(r => !(r.folderId && ids.has(r.folderId))),
    }));
    get().save();
  },
  renameFolder: async (id, name) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote) {
      try { await remoteApi.updateFolder(id, { name }); } catch (e) { console.error('remote renameFolder failed', e); message.error('No se pudo renombrar la carpeta en el servidor'); }
    }
    set(s => ({ folders: s.folders.map(f => f.id === id ? { ...f, name } : f) }));
    get().save();
  },
  moveFolder: async (id, parentId, collectionId, beforeId) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    const all = get().folders;
    const drag = all.find(f => f.id === id);
    if (!drag) return false;
    const descendants = new Set<string>();
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift() as string;
      all.filter(f => f.parentId === cur).forEach(f => { if (!descendants.has(f.id)) { descendants.add(f.id); queue.push(f.id); } });
    }
    const newParentId = parentId || undefined;
    if (newParentId && (newParentId === id || descendants.has(newParentId))) {
      message.warning('Una carpeta no puede moverse dentro de sí misma');
      return false;
    }
    const subtreeIds = new Set([id, ...descendants]);
    const crossCollection = drag.collectionId !== collectionId;
    const sibs = all
      .filter(f => f.id !== id && (f.parentId || undefined) === newParentId && f.collectionId === collectionId)
      .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
    let idx = beforeId ? sibs.findIndex(f => f.id === beforeId) : sibs.length;
    if (idx < 0) idx = sibs.length;
    sibs.splice(idx, 0, drag);
    // Un solo PATCH para el elemento movido; renumerar solo si no hay hueco.
    const { order: newOrder, renumber } = computeOrder(sibs, idx);
    const orderOf = renumber
      ? new Map(sibs.map((f, i) => [f.id, (i + 1) * 10]))
      : new Map<string, number>([[id, newOrder]]);
    const changed = crossCollection || (drag.parentId || undefined) !== (newParentId || undefined) || (drag.order || 0) !== (orderOf.get(id) ?? drag.order);
    if (!changed) return false;
    if (auth.remote) {
      try {
        await remoteApi.updateFolder(id, { parentId: newParentId ?? null, collectionId, order: orderOf.get(id) });
        if (renumber) {
          for (const s of sibs) {
            if (s.id !== id && s.order !== orderOf.get(s.id)) {
              try { await remoteApi.updateFolder(s.id, { order: orderOf.get(s.id) }); } catch (e) { console.error('remote moveFolder sibling order failed', e); }
            }
          }
        }
        if (crossCollection) {
          for (const did of descendants) {
            try { await remoteApi.updateFolder(did, { collectionId }); } catch (e) { console.error('remote moveFolder descendant failed', e); }
          }
          for (const r of get().requests.filter(r => r.folderId && subtreeIds.has(r.folderId) && r.collectionId !== collectionId)) {
            try { await remoteApi.updateRequest(r.id, { collectionId }); } catch (e) { console.error('remote moveFolder request failed', e); }
          }
        }
      } catch (e) {
        console.error('remote moveFolder failed', e);
        message.error('No se pudo mover la carpeta en el servidor');
      }
    }
    set(s => {
      let folders = s.folders.map(f => {
        if (f.id === id) return { ...f, parentId: newParentId, collectionId, order: orderOf.get(id) ?? f.order };
        if (crossCollection && subtreeIds.has(f.id)) return { ...f, collectionId };
        if ((f.parentId || undefined) === newParentId && f.collectionId === collectionId && orderOf.has(f.id)) return { ...f, order: orderOf.get(f.id) as number };
        return f;
      });
      const dragEntry = folders.find(f => f.id === id) as Folder;
      folders = folders.filter(f => f.id !== id);
      if (beforeId && folders.some(f => f.id === beforeId)) {
        folders.splice(folders.findIndex(f => f.id === beforeId), 0, dragEntry);
      } else if (newParentId && folders.some(f => f.id === newParentId)) {
        const sibPositions = folders.map((f, i) => ({ f, i })).filter(x => (x.f.parentId || undefined) === newParentId && x.f.collectionId === collectionId).map(x => x.i);
        const at = sibPositions.length ? Math.max(...sibPositions) + 1 : folders.findIndex(f => f.id === newParentId) + 1;
        folders.splice(at, 0, dragEntry);
      } else {
        folders.push(dragEntry);
      }
      const requests = crossCollection
        ? s.requests.map(r => (r.folderId && subtreeIds.has(r.folderId) ? { ...r, collectionId } : r))
        : s.requests;
      return { folders, requests };
    });
    get().save();
    return true;
  },
  addRequest: async (req) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    let id = uid();
    const siblings = get().requests.filter(r => r.collectionId === req.collectionId && (r.folderId || undefined) === (req.folderId || undefined));
    const order = req.order ?? (siblings.length ? Math.max(...siblings.map(r => r.order ?? 0)) + 10 : 10);
    if (auth.remote && req.collectionId) {
      try {
        const remote = await remoteApi.createRequest(req.collectionId, {
          name: req.name || 'Nueva petición',
          method: req.method || 'GET',
          url: req.url || '',
          params: req.params || [],
          pathParams: req.pathParams || [],
          headers: req.headers || [],
          auth: req.auth || { type: 'none' },
          body: req.body || { type: 'none' },
          config: req.config || {},
          folderId: req.folderId,
          order,
          preScript: req.preScript,
          postScript: req.postScript,
          tests: req.tests,
        });
        id = remote.id;
      } catch (e) { console.error('remote addRequest failed', e); }
    }
    const r: ApiRequest = {
      id,
      name: req.name || 'Nueva petición',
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
      order,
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
      try {
        const payload: any = { ...patch };
        // folderId presente pero undefined = mover a la raíz (null en el servidor)
        if ('folderId' in payload && payload.folderId === undefined) payload.folderId = null;
        await remoteApi.updateRequest(id, payload);
      } catch (e: any) {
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
    return get().addRequest({
      collectionId: r.collectionId,
      folderId: r.folderId,
      name: r.name + ' (copy)',
      method: r.method,
      url: r.url,
      params: r.params,
      pathParams: r.pathParams,
      headers: r.headers,
      auth: r.auth,
      body: r.body,
      config: r.config,
      preScript: r.preScript,
      postScript: r.postScript,
      tests: r.tests,
    });
  },
  moveRequest: async (id, collectionId, folderId, beforeId) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    const all = get().requests;
    const drag = all.find(r => r.id === id);
    if (!drag) return false;
    const targetCollId = collectionId ?? drag.collectionId;
    const targetFolderId = folderId;
    const sibs = all
      .filter(r => r.id !== id && r.collectionId === targetCollId && (r.folderId || undefined) === (targetFolderId || undefined))
      .sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || a.name.localeCompare(b.name));
    let idx = beforeId ? sibs.findIndex(r => r.id === beforeId) : sibs.length;
    if (idx < 0) idx = sibs.length;
    sibs.splice(idx, 0, drag);
    // Un solo PATCH para la petición movida; renumerar solo si no hay hueco.
    const { order: newOrder, renumber } = computeOrder(sibs, idx);
    const orderOf = renumber
      ? new Map(sibs.map((r, i) => [r.id, (i + 1) * 10]))
      : new Map<string, number>([[id, newOrder]]);
    const changed = drag.collectionId !== targetCollId
      || (drag.folderId || undefined) !== (targetFolderId || undefined)
      || (drag.order ?? 0) !== orderOf.get(id);
    if (!changed) return false;
    if (auth.remote) {
      try {
        await remoteApi.updateRequest(id, { collectionId: targetCollId, folderId: targetFolderId ?? null, order: orderOf.get(id) });
        if (renumber) {
          for (const s of sibs) {
            if (s.id !== id && (s.order ?? 0) !== orderOf.get(s.id)) {
              try { await remoteApi.updateRequest(s.id, { order: orderOf.get(s.id) }); } catch (e) { console.error('remote request order failed', e); }
            }
          }
        }
      } catch (e) { console.error('remote moveRequest failed', e); message.error('No se pudo mover la petición en el servidor'); }
    }
    set(s => ({
      requests: s.requests.map(r => {
        if (r.id === id) return { ...r, collectionId: targetCollId, folderId: targetFolderId, order: orderOf.get(id) };
        if (orderOf.has(r.id) && (r.order ?? 0) !== orderOf.get(r.id)) return { ...r, order: orderOf.get(r.id) as number };
        return r;
      }),
    }));
    get().save();
    return true;
  },
  importCollection: async (coll, folders, requests) => {
    const { useAuth } = await import('./auth');
    const auth = useAuth.getState();
    if (auth.remote && auth.currentWorkspaceId) {
      set({ importing: { label: coll.name, done: 0, total: folders.length + requests.length } });
      const bump = () => set(s => ({ importing: s.importing ? { ...s.importing, done: s.importing.done + 1 } : null }));
      try {
        const remoteColl = await remoteApi.createCollection({ workspaceId: auth.currentWorkspaceId, name: coll.name, description: coll.description, parentId: coll.parentId || null });
        if (coll.variables?.length) await remoteApi.updateCollection(remoteColl.id, { variables: coll.variables });
        const folderMap: Record<string, string> = {};
        const createFolder = async (f: Folder): Promise<string> => {
          if (folderMap[f.id]) return folderMap[f.id];
          const parent = f.parentId ? folders.find(x => x.id === f.parentId) : undefined;
          const parentRemoteId = parent ? await createFolder(parent) : undefined;
          const rf = await remoteApi.createFolder(remoteColl.id, { name: f.name, parentId: parentRemoteId });
          folderMap[f.id] = rf.id;
          bump();
          return rf.id;
        };
        for (const f of folders) await createFolder(f);
        for (let i = 0; i < requests.length; i += 8) {
          await Promise.all(requests.slice(i, i + 8).map(async r => {
            await remoteApi.createRequest(remoteColl.id, {
              name: r.name,
              method: r.method,
              url: r.url,
              params: r.params,
              pathParams: r.pathParams || [],
              headers: r.headers,
              auth: r.auth,
              body: r.body,
              config: r.config,
              folderId: r.folderId ? folderMap[r.folderId] : undefined,
              preScript: r.preScript,
              postScript: r.postScript,
              tests: r.tests,
            });
            bump();
          }));
        }
        await get().loadRemote(auth.currentWorkspaceId);
      } finally {
        set({ importing: null });
      }
      return;
    }
    set(s => ({
      collections: [...s.collections, coll],
      folders: [...s.folders, ...folders],
      requests: [...s.requests, ...requests],
    }));
    get().save();
  },
}));