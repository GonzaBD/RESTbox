import { useState, useEffect, useMemo } from 'react';
import { Tabs, Button, Input, Tree, List, Modal, Space, message, Dropdown, Progress, Spin } from 'antd';
import { Plus, Send, Folder as FolderIcon, File, Variable, Pencil, Copy, Download, Upload, Trash2, CheckCircle, MoreHorizontal, Search, ArrowUpDown } from 'lucide-react';
import { useCollections } from '../stores/collections';
import { importPostmanCollection, importHoppscotchCollection, isHoppscotchCollection, exportPostmanCollection, importPostmanEnvironment, exportPostmanEnvironment } from '../services/importExport';
import { useEnvironments } from '../stores/environments';
import { useHistory } from '../stores/history';
import { useTabs } from '../stores/tabs';
import { useAuth } from '../stores/auth';
import type { Folder } from '../types/models';

const methodColor = (m: string) => {
  const u = (m || '').toUpperCase();
  if (u === 'GET') return '#059669';
  if (u === 'POST') return '#D97706';
  if (u === 'PUT') return '#2563EB';
  if (u === 'PATCH') return '#7C5CD6';
  if (u === 'DELETE') return '#DC2626';
  return '#8c8c8c';
};
import KVEditor from './KVEditor';
import GlobalSearch from './GlobalSearch';
import CollectionRunner from './CollectionRunner';
import WebSocketClient from './WebSocketClient';
import EmptyState from './EmptyState';



export default function Sidebar({ runnerOpen, setRunnerOpen, wsOpen, setWsOpen }: { runnerOpen?: boolean; setRunnerOpen?: (v: boolean) => void; wsOpen?: boolean; setWsOpen?: (v: boolean) => void; }) {
  const [internalRunner, setInternalRunner] = useState(false);
  const [internalWs, setInternalWs] = useState(false);
  const runnerState = runnerOpen !== undefined ? runnerOpen : internalRunner;
  const setRunnerState = setRunnerOpen || setInternalRunner;
  const wsState = wsOpen !== undefined ? wsOpen : internalWs;
  const setWsState = setWsOpen || setInternalWs;
  const collections = useCollections(s => s.collections);
  const collLoaded = useCollections(s => s.loaded);
  const collSyncing = useCollections(s => s.syncing);
  const collSyncError = useCollections(s => s.syncError);
  const loadedWsId = useCollections(s => s.loadedWorkspaceId);
  const isRemote = useAuth(s => s.remote);
  const currentWsId = useAuth(s => s.currentWorkspaceId);
  const awaitingRemote = !!(isRemote && !collSyncError && (!loadedWsId || loadedWsId !== currentWsId));
  const revealKey = useCollections(s => s.revealKey);
  const revealTs = useCollections(s => s.revealTs);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [sortDirs, setSortDirs] = useState<Record<string, 'asc' | 'desc'>>(() => {
    try { return JSON.parse(localStorage.getItem('restbox:collectionSort') || '{}'); } catch { return {}; }
  });
  const [globalSort, setGlobalSort] = useState<'asc' | 'desc' | null>(() => {
    try { const v = localStorage.getItem('restbox:globalSort'); return v === 'asc' || v === 'desc' ? v : null; } catch { return null; }
  });
  const currentUserId = useAuth(s => s.currentUser?.id);
  const manualOrderKey = `restbox:manualOrder:${currentUserId || 'anon'}:${currentWsId || 'local'}`;
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(manualOrderKey);
      const arr = raw ? JSON.parse(raw) : [];
      setManualOrder(Array.isArray(arr) ? arr.filter(x => typeof x === 'string') : []);
    } catch { setManualOrder([]); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualOrderKey]);
  const saveManualOrder = (order: string[]) => {
    setManualOrder(order);
    try { localStorage.setItem(manualOrderKey, JSON.stringify(order)); } catch {}
  };
  const cycleGlobalSort = () => {
    setGlobalSort(prev => {
      const next = prev === null ? 'asc' : prev === 'asc' ? 'desc' : null;
      try { if (next) localStorage.setItem('restbox:globalSort', next); else localStorage.removeItem('restbox:globalSort'); } catch {}
      return next;
    });
  };
  const cycleSort = (collId: string) => {
    setSortDirs(prev => {
      const next = { ...prev };
      if (!next[collId]) next[collId] = 'asc';
      else if (next[collId] === 'asc') next[collId] = 'desc';
      else delete next[collId];
      try { localStorage.setItem('restbox:collectionSort', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const renameRequestNode = (r: any) => {
    const n = prompt('Nuevo nombre', r.name);
    if (n && n !== r.name) {
      useCollections.getState().updateRequest(r.id, { name: n });
      const ts = useTabs.getState();
      ts.tabs.filter(t => t.requestId === r.id).forEach(t => ts.updateTab(t.id, { request: { ...t.request, name: n } }));
    }
  };
  const reqTitle = (r: any) => (
    <Dropdown
      trigger={['contextMenu']}
      menu={{ items: [
        { key: 'open', icon: <Send size={13} />, label: 'Abrir', onClick: () => openSaved(r.id, r) },
        { key: 'rename', icon: <Pencil size={13} />, label: 'Renombrar', onClick: () => renameRequestNode(r) },
        { key: 'duplicate', icon: <Copy size={13} />, label: 'Duplicar', onClick: async () => { const c = await useCollections.getState().duplicateRequest(r.id); if (c) { message.success('Duplicada'); openSaved(c.id, c); } } },
        { type: 'divider' as const },
        { key: 'delete', icon: <Trash2 size={13} />, label: 'Eliminar', danger: true, onClick: async () => { await useCollections.getState().deleteRequest(r.id); const ts = useTabs.getState(); ts.tabs.filter(t => t.requestId === r.id).forEach(t => ts.close(t.id)); message.success('Eliminada'); } },
      ] }}
    >
      <span
        title="Clic derecho: opciones · Doble clic: renombrar"
        onDoubleClick={(e) => { e.stopPropagation(); renameRequestNode(r); }}
      ><span style={{ color: methodColor(r.method), fontWeight: 600, marginRight: 6, fontSize: 11 }}>{r.method}</span>{r.name}</span>
    </Dropdown>
  );
  const importing = useCollections(s => s.importing);
  const folders = useCollections(s => s.folders);
  const requests = useCollections(s => s.requests);
  const addCollection = useCollections(s => s.addCollection);
  const importCollection = useCollections(s => s.importCollection);
  const allCollections = useCollections(s => s.collections);
  const isViewer = useAuth(s => s.isViewer());
  const allFolders = useCollections(s => s.folders);
  const allRequests = useCollections(s => s.requests);
  // (actions available via store when needed)
  const openSaved = useTabs(s => s.openSaved);

  const environments = useEnvironments(s => s.environments);
  const addEnv = useEnvironments(s => s.add);
  const setActiveEnv = useEnvironments(s => s.setActive);
  const activeEnvId = useEnvironments(s => s.activeId);

  const history = useHistory(s => s.entries);
  const clearHistory = useHistory(s => s.clear);

  const [newCollName, setNewCollName] = useState('');
  const [collModal, setCollModal] = useState(false);
  const [editingEnv, setEditingEnv] = useState<string | null>(null);
  const [envSearch, setEnvSearch] = useState('');
  const updateEnvVars = useEnvironments(s => s.updateVars);
  const renameEnv = useEnvironments(s => s.rename);
  const duplicateEnv = useEnvironments(s => s.duplicate);
  const exportEnv = async (e: any) => {
    const json = exportPostmanEnvironment(e);
    const fp = await window.api.dialog.saveFile({ defaultPath: e.name + '.postman_environment.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
  };
  const setGlobals = useEnvironments(s => s.setGlobals);
  const globals = useEnvironments(s => s.globals);
  const [globalsOpen, setGlobalsOpen] = useState(false);
  const [deleteEnvId, setDeleteEnvId] = useState<string | null>(null);
  const [deleteCollId, setDeleteCollId] = useState<string | null>(null);

  // Build tree data for collections (memoized; indexed lookups instead of filter scans per node)
  const treeData = useMemo(() => {
    const foldersByParent = new Map<string, any[]>();
    const rootFoldersByColl = new Map<string, any[]>();
    folders.forEach((f: any) => {
      if (f.parentId) {
        const arr = foldersByParent.get(f.parentId) || [];
        arr.push(f);
        foldersByParent.set(f.parentId, arr);
      } else {
        const arr = rootFoldersByColl.get(f.collectionId) || [];
        arr.push(f);
        rootFoldersByColl.set(f.collectionId, arr);
      }
    });
    const reqsByFolder = new Map<string, any[]>();
    const rootReqsByColl = new Map<string, any[]>();
    requests.forEach((r: any) => {
      if (r.folderId) {
        const arr = reqsByFolder.get(r.folderId) || [];
        arr.push(r);
        reqsByFolder.set(r.folderId, arr);
      } else if (r.collectionId) {
        const arr = rootReqsByColl.get(r.collectionId) || [];
        arr.push(r);
        rootReqsByColl.set(r.collectionId, arr);
      }
    });
    const orderedCollections = manualOrder.length
      ? [...collections].sort((a: any, b: any) => {
          const rank = new Map(manualOrder.map((id: string, i: number) => [id, i]));
          return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity);
        })
      : globalSort
        ? [...collections].sort((a: any, b: any) => globalSort === 'asc' ? String(a.name).localeCompare(String(b.name)) : String(b.name).localeCompare(String(a.name)))
        : collections;
    return orderedCollections.map(c => {
      const sortDir = globalSort || sortDirs[c.id];
      const byName = (a: any, b: any) => sortDir === 'asc' ? String(a.name).localeCompare(String(b.name)) : sortDir === 'desc' ? String(b.name).localeCompare(String(a.name)) : 0;
      const collFolders = [...(rootFoldersByColl.get(c.id) || [])].sort(byName);
      const collRequests = [...(rootReqsByColl.get(c.id) || [])].sort(byName);
      const children: any[] = [];
      const buildFolder = (f: Folder): any => {
        const subFolders = [...(foldersByParent.get(f.id) || [])].sort(byName);
        const reqs = [...(reqsByFolder.get(f.id) || [])].sort(byName);
        return {
          title: f.name,
          key: 'folder:' + f.id,
          icon: <FolderIcon size={14} color="var(--rb-text-secondary)" style={{ verticalAlign: 'middle' }} />,
          children: [
            ...subFolders.map(buildFolder),
            ...reqs.map(r => ({ title: reqTitle(r), key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true })),
          ],
        };
      };
      collFolders.forEach(f => children.push(buildFolder(f)));
      collRequests.forEach(r => children.push({ title: reqTitle(r), key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true }));
      const collMenuItems = isViewer ? [
        { key: 'export', icon: <Download size={14} />, label: 'Export', onClick: async () => {
          const json = exportPostmanCollection(c, folders, requests);
          const fp = await window.api.dialog.saveFile({ defaultPath: c.name + '.postman_collection.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
          if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
        } },
      ] : [
        { key: 'newReq', icon: <Plus size={14} />, label: 'Nueva petición', onClick: async () => { const r = await useCollections.getState().addRequest({ collectionId: c.id, name: 'Nueva petición' }); useTabs.getState().openSaved(r.id, r); } },
        { key: 'newFolder', icon: <FolderIcon size={14} />, label: 'Nueva carpeta', onClick: () => { const name = prompt('Nombre de carpeta'); if (name) useCollections.getState().addFolder(c.id, name); } },
        { type: 'divider' as const },
        { key: 'rename', icon: <Pencil size={14} />, label: 'Renombrar', onClick: async () => { const name = prompt('Nuevo nombre', c.name); if (name) { try { await useCollections.getState().renameCollection(c.id, name); } catch (e: any) { if (e?.status === 409) { message.warning('Alguien modificó esta colección antes. Recargando...'); const { useAuth } = await import('../stores/auth'); if (useAuth.getState().remote && useAuth.getState().currentWorkspaceId) await useCollections.getState().loadRemote(useAuth.getState().currentWorkspaceId!); } else message.error(e?.message || 'Error'); } } } },
        { key: 'duplicate', icon: <Copy size={14} />, label: 'Duplicar', onClick: async () => { const nc = await useCollections.getState().duplicateCollection(c.id); if (nc) message.success('Duplicado'); } },
        { key: 'export', icon: <Download size={14} />, label: 'Export', onClick: async () => {
          const json = exportPostmanCollection(c, folders, requests);
          const fp = await window.api.dialog.saveFile({ defaultPath: c.name + '.postman_collection.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
          if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
        } },
        { type: 'divider' as const },
        { key: 'delete', icon: <Trash2 size={14} />, label: 'Eliminar colección', danger: true, onClick: () => setDeleteCollId(c.id) },
      ];
      return {
        title: (
          <Dropdown menu={{ items: collMenuItems }} trigger={['contextMenu']}>
            <span style={{ display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle', gap: 4, whiteSpace: 'nowrap' }}>
              <span style={{ display: 'inline' }}>{c.name}{c.createdByName ? <span style={{ color: 'var(--rb-text-muted)', fontSize: 11, marginLeft: 6 }}>({c.createdByName})</span> : null}</span>
              <span title={sortDir === 'asc' ? 'Ordenado A→Z · clic para Z→A' : sortDir === 'desc' ? 'Ordenado Z→A · clic para quitar orden' : 'Ordenar colecciones y peticiones'} onClick={(e) => { e.stopPropagation(); cycleSort(c.id); }} style={{ display: 'inline-flex', cursor: 'pointer' }}>
                <ArrowUpDown size={12} style={{ opacity: sortDir ? 1 : 0.45, color: sortDir ? 'var(--rb-primary)' : 'var(--rb-text-muted)' }} />
              </span>
              <Dropdown menu={{ items: collMenuItems }} trigger={['click']}>
                <MoreHorizontal size={14} onClick={(e) => e.stopPropagation()} style={{ color: 'var(--rb-text-muted)' }} />
              </Dropdown>
            </span>
          </Dropdown>
        ),
        key: 'coll:' + c.id,
        icon: <FolderIcon size={14} color="var(--rb-text-secondary)" style={{ verticalAlign: 'middle' }} />,
        children,
      };
    });
  }, [collections, folders, requests, sortDirs, isViewer, globalSort, manualOrder]);

  const handleTreeDrop = (info: any) => {
    const dragKey = String(info.dragNode?.key ?? '');
    const dropKey = String(info.node?.key ?? '');
    const dragKind = dragKey.slice(0, dragKey.indexOf(':'));
    const dropKind = dropKey.slice(0, dropKey.indexOf(':'));
    const dropId = dropKey.slice(dropKey.indexOf(':') + 1);
    if (dragKind === 'req') {
      const dragId = dragKey.slice(4);
      let targetCollId: string | undefined;
      let targetFolderId: string | undefined;
      if (dropKind === 'coll') {
        targetCollId = dropId;
      } else if (dropKind === 'folder') {
        const f = folders.find(x => x.id === dropId);
        if (!f) return;
        targetCollId = f.collectionId;
        targetFolderId = info.dropPosition === 0 ? f.id : f.parentId;
      } else if (dropKind === 'req') {
        const tr = requests.find(x => x.id === dropId);
        if (!tr) return;
        targetCollId = tr.collectionId;
        targetFolderId = tr.folderId;
      } else return;
      const cur = requests.find(x => x.id === dragId);
      if (!cur || !targetCollId) return;
      if (cur.collectionId === targetCollId && (cur.folderId || undefined) === (targetFolderId || undefined)) return;
      useCollections.getState().moveRequest(dragId, targetCollId, targetFolderId);
      const expand: string[] = ['coll:' + targetCollId];
      if (targetFolderId) expand.push('folder:' + targetFolderId);
      setExpandedKeys(prev => Array.from(new Set([...(prev || []), ...expand])));
      return;
    }
    if (dragKind !== 'coll' || dropKind !== 'coll') return;
    if (info.dropPosition === 0) return;
    const dragId = dragKey.slice(5);
    if (dragId === dropId) return;
    const rank = new Map(manualOrder.map((id, i) => [id, i]));
    const current = [...collections].sort((a: any, b: any) => {
      if (manualOrder.length) return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity);
      if (globalSort === 'asc') return String(a.name).localeCompare(String(b.name));
      if (globalSort === 'desc') return String(b.name).localeCompare(String(a.name));
      return 0;
    }).map((c: any) => c.id);
    const from = current.indexOf(dragId);
    if (from < 0) return;
    current.splice(from, 1);
    let to = current.indexOf(dropId);
    if (to < 0) return;
    if (info.dropPosition === 1) to += 1;
    current.splice(to, 0, dragId);
    saveManualOrder(current);
    if (globalSort) {
      setGlobalSort(null);
      try { localStorage.removeItem('restbox:globalSort'); } catch {}
    }
  };

  const onSelect = (keys: any[]) => {
    setSelectedKeys(keys.map(String));
    const k = keys[0];
    if (!k) return;
    if (String(k).startsWith('req:')) {
      const id = String(k).slice(4);
      const r = requests.find(x => x.id === id);
      if (r) { openSaved(id, r); if (r.collectionId) useCollections.getState().setActiveCollection(r.collectionId); useCollections.getState().setActiveFolder(r.folderId || null); }
    } else if (String(k).startsWith('folder:')) {
      const f = folders.find(x => x.id === String(k).slice(7));
      if (f) { useCollections.getState().setActiveCollection(f.collectionId); useCollections.getState().setActiveFolder(f.id); }
    } else if (String(k).startsWith('coll:')) {
      useCollections.getState().setActiveCollection(String(k).slice(5));
      useCollections.getState().setActiveFolder(null);
    }
  };

  useEffect(() => {
    if (!revealKey) return;
    const sep = revealKey.indexOf(':');
    const kind = revealKey.slice(0, sep);
    const id = revealKey.slice(sep + 1);
    let collId: string | undefined;
    const chain: string[] = [];
    const walkFolders = (fid?: string) => {
      let cur = fid;
      while (cur) {
        chain.push('folder:' + cur);
        cur = folders.find(x => x.id === cur)?.parentId;
      }
    };
    if (kind === 'req') {
      const r = requests.find(x => x.id === id);
      if (!r) return;
      collId = r.collectionId;
      walkFolders(r.folderId);
    } else if (kind === 'folder') {
      const f = folders.find(x => x.id === id);
      if (!f) return;
      collId = f.collectionId;
      walkFolders(f.id);
    } else if (kind === 'coll') {
      collId = id;
    }
    const expand: string[] = [];
    if (collId) expand.push('coll:' + collId);
    expand.push(...chain);
    setExpandedKeys(prev => Array.from(new Set([...(prev || []), ...expand])));
    setSelectedKeys([revealKey]);
    if (collId) useCollections.getState().setActiveCollection(collId);
    const t = setTimeout(() => {
      document.querySelector('.ant-tree-node-selected')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey, revealTs]);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'transparent' }}>
      <div style={{ flex: 1, overflow: 'auto', padding: 8 }}>
      <div style={{ padding: 8 }}>
        <Tabs
          items={[
            {
              key: 'collections',
              label: 'Colecciones',
              children: (
                <div>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    {!isViewer && <Button type="primary" icon={<Plus size={15} />} onClick={() => setCollModal(true)} style={{ flex: 1, height: 36, fontWeight: 600 }}>Nueva colección</Button>}
                    <Button onClick={async () => {
                      const p = await window.api.dialog.openFile({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
                      if (p && p[0]) {
                        try {
                          const text = await window.api.file.read(p[0]);
                          const json = JSON.parse(text || '');
                          const list = Array.isArray(json) ? json : [json];
                          for (const j of list) {
                            const { collection, folders, requests } = isHoppscotchCollection(j) ? importHoppscotchCollection(j) : importPostmanCollection(j);
                            await importCollection(collection, folders, requests);
                          }
                          message.success('Importado');
                        } catch (e: any) { console.error(e); message.error('Import failed: ' + e.message); }
                      }
                    }} style={{ flex: 1, height: 36, fontWeight: 600, color: 'var(--rb-secondary)', borderColor: 'var(--rb-secondary)', background: 'transparent' }}><Send size={13} color="var(--rb-secondary)" style={{ verticalAlign: 'middle', marginRight: 4 }} />Importar colección</Button>
                    <Dropdown
                      menu={{ items: [
                        { key: 'runner', label: 'Runner', onClick: () => setRunnerState(true) },
                        { key: 'websocket', label: 'WebSocket', onClick: () => setWsState(true) },
                        { key: 'export', label: 'Exportar', onClick: async () => {
                          const coll = allCollections[0];
                          if (!coll) { message.warning('No hay colecciones para exportar'); return; }
                          const json = exportPostmanCollection(coll, allFolders, allRequests);
                          const fp = await window.api.dialog.saveFile({ defaultPath: coll.name + '.postman_collection.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
                          if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
                        } },
                      ] }}
                      trigger={['click']}
                    >
                      <Button size="small" icon={<MoreHorizontal size={14} />} title="Más opciones" style={{ height: 36 }} />
                    </Dropdown>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '2px 0 6px' }}>
                    <GlobalSearch style={{ flex: 1, minWidth: 0, width: 'auto' }} />
                    <Button
                      size="small"
                      type="text"
                      icon={<ArrowUpDown size={13} />}
                      title={globalSort === 'asc' ? 'Orden global A→Z (colecciones, carpetas y peticiones) · clic para Z→A' : globalSort === 'desc' ? 'Orden global Z→A · clic para quitar' : 'Ordenar todo A→Z: colecciones, carpetas y peticiones (recursivo)'}
                      onClick={cycleGlobalSort}
                      style={globalSort ? { color: 'var(--rb-primary)' } : undefined}
                    >{globalSort === 'asc' ? 'A→Z' : globalSort === 'desc' ? 'Z→A' : 'Ordenar todo'}</Button>
                  </div>
                  {awaitingRemote ? (
                    <div style={{ height: 340, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--rb-text-muted)', fontSize: 13 }}>
                      <Spin />
                      <span style={{ opacity: 0.85 }}>Cargando colecciones…</span>
                    </div>
                  ) : (
                    <>
                      {collSyncError && isRemote && (
                        <div style={{ color: 'var(--rb-warning)', fontSize: 11, padding: '2px 4px 6px' }}>Sin conexión · mostrando datos locales</div>
                      )}
                      <Tree
                        showIcon
                        draggable
                        onDrop={handleTreeDrop}
                        expandedKeys={expandedKeys}
                        onExpand={(keys) => setExpandedKeys(keys.map(String))}
                        selectedKeys={selectedKeys}
                        treeData={treeData}
                        onSelect={onSelect}
                        style={{ background: 'transparent', padding: 4 }}
                      />
                      {collections.length === 0 && collLoaded && !collSyncing && <EmptyState title="Sin colecciones" />}
                    </>
                  )}
                </div>
              ),
            },
            {
              key: 'environments',
              label: 'Entornos',
              children: (
                <div>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    {!isViewer && <Button type="primary" icon={<Plus size={15} />} onClick={() => { const n = prompt('Nombre del entorno'); if (n) addEnv(n); }} style={{ flex: 1, height: 36, fontWeight: 600 }}>Nuevo entorno</Button>}
                    <Dropdown
                      menu={{ items: [
                        { key: 'globals', icon: <Variable size={14} />, label: 'Globales', onClick: () => setGlobalsOpen(true) },
                        { key: 'exportGlobals', icon: <Download size={14} />, label: 'Exportar globales', onClick: async () => {
                          const json = exportPostmanEnvironment({ id: 'globals', name: 'Globales', variables: globals }, true);
                          const fp = await window.api.dialog.saveFile({ defaultPath: 'globals.postman_globals.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
                          if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
                        } },
                        { type: 'divider' as const },
                        { key: 'import', icon: <Upload size={14} />, label: 'Importar entornos', onClick: async () => {
                          const p = await window.api.dialog.openFile({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
                          if (p && p[0]) {
                            const text = await window.api.file.read(p[0]);
                            try {
                              const json = JSON.parse(text || '');
                              const list = Array.isArray(json) ? json : Array.isArray(json?.environments) ? json.environments : [json];
                              let count = 0;
                              let firstEnvId: string | null = null;
                              for (const j of list) {
                                const { type, env } = importPostmanEnvironment(j);
                                if (type === 'globals') {
                                  await useEnvironments.getState().setGlobals(env.variables);
                                } else {
                                  const created = await addEnv(env.name);
                                  await updateEnvVars(created.id, env.variables);
                                  if (!firstEnvId) firstEnvId = created.id;
                                }
                                count++;
                              }
                              if (firstEnvId) setEditingEnv(firstEnvId);
                              message.success(`Importados ${count} entorno(s)`);
                            } catch (e: any) { console.error(e); message.error('Error al importar: ' + e.message); }
                          }
                        } },
                      ] }}
                      trigger={['click']}
                    >
                      <Button size="small" icon={<MoreHorizontal size={14} />} title="Más opciones" style={{ height: 36 }} />
                    </Dropdown>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {environments.map(e => {
                      const isActive = e.id === activeEnvId;
                      const menuItems = [
                        { key: 'activate', icon: <CheckCircle size={14} />, label: isActive ? 'Activo' : 'Activar', onClick: () => setActiveEnv(e.id) },
                        { key: 'edit', icon: <Pencil size={14} />, label: 'Ver variables', onClick: () => setEditingEnv(e.id) },
                        { key: 'rename', icon: <Pencil size={14} />, label: 'Renombrar', onClick: () => { const n = prompt('Nuevo nombre', e.name); if (n) renameEnv(e.id, n); } },
                        { key: 'duplicate', icon: <Copy size={14} />, label: 'Duplicar', onClick: async () => { const c = await duplicateEnv(e.id); if (c) message.success('Duplicado'); } },
                        { key: 'export', icon: <Download size={14} />, label: 'Exportar', onClick: () => exportEnv(e) },
                        { type: 'divider' as const },
                        { key: 'delete', icon: <Trash2 size={14} />, label: 'Eliminar', danger: true, onClick: () => setDeleteEnvId(e.id) },
                      ];
                      return (
                        <Dropdown key={e.id} menu={{ items: menuItems }} trigger={['contextMenu']}>
                          <div
                            onDoubleClick={() => setEditingEnv(e.id)}
                            onMouseEnter={ev => { if (!isActive) ev.currentTarget.style.background = 'rgba(128,128,128,0.08)'; }}
                            onMouseLeave={ev => { if (!isActive) ev.currentTarget.style.background = 'transparent'; }}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', borderRadius: 8,
                              background: isActive ? 'var(--rb-secondary-subtle)' : 'transparent',
                              border: `1px solid ${isActive ? 'var(--rb-secondary-border)' : 'transparent'}`,
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ width: 28, height: 28, borderRadius: 8, background: isActive ? 'var(--rb-secondary-subtle)' : 'rgba(128,128,128,0.12)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <Variable size={15} style={{ color: isActive ? 'var(--rb-secondary)' : 'var(--rb-text-muted)' }} />
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: isActive ? 600 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.name}</div>
                              <div style={{ fontSize: 12, color: 'var(--rb-text-muted)' }}>{(e.variables || []).length} variables{isActive ? ' · Activo' : ''}</div>
                            </div>
                            <Dropdown menu={{ items: menuItems }} trigger={['click']}>
                              <Button size="small" type="text" icon={<MoreHorizontal size={14} />} />
                            </Dropdown>
                          </div>
                        </Dropdown>
                      );
                    })}
                    {environments.length === 0 && <EmptyState title="Sin entornos" />}
                  </div>
                </div>
              ),
            },
            {
              key: 'history',
              label: 'Historial',
              children: (
                <div>
                  {history.length > 0 && <Button type="primary" danger icon={<Trash2 size={15} />} onClick={() => clearHistory()} style={{ width: '100%', height: 36, padding: '4px 16px', fontWeight: 600, marginBottom: 8 }}>Limpiar</Button>}
                  <List
                    size="small"
                    locale={{ emptyText: 'Sin historial todavía' }}
                    dataSource={history}
                    renderItem={(h) => {
                      const mc = methodColor(h.method);
                      const stColor = h.status >= 200 && h.status < 300 ? 'var(--rb-success)' : h.status === 0 || h.status >= 400 ? 'var(--rb-error)' : h.status < 400 ? 'var(--rb-info)' : 'var(--rb-warning)';
                      const rel = (() => {
                        const diff = Date.now() - new Date(h.timestamp).getTime();
                        const mins = Math.floor(diff / 60000);
                        if (mins < 1) return 'ahora';
                        if (mins < 60) return `hace ${mins} min`;
                        const hrs = Math.floor(mins / 60);
                        if (hrs < 24) return `hace ${hrs} h`;
                        const d = new Date(h.timestamp);
                        return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                      })();
                      const sz = h.size >= 1024 * 1024 ? `${(h.size / 1024 / 1024).toFixed(1)} MB` : h.size >= 1024 ? `${(h.size / 1024).toFixed(1)} KB` : `${h.size || 0} B`;
                      return (
                        <List.Item onClick={() => useTabs.getState().openNew(h.request)} style={{ cursor: 'pointer', border: 'none', padding: 0, marginBottom: 6 }}>
                          <div
                            title={h.url}
                            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--rb-border-subtle)', background: 'transparent', transition: 'background 120ms' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'var(--rb-surface-hover)'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                          >
                            <span style={{ color: mc, background: mc + '22', border: `1px solid ${mc}44`, fontWeight: 700, fontSize: 10, padding: '2px 0', borderRadius: 6, letterSpacing: 0.3, lineHeight: '14px', width: 52, textAlign: 'center', flexShrink: 0 }}>{h.method}</span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.url}</div>
                              <div style={{ fontSize: 11, color: 'var(--rb-text-muted)', marginTop: 1 }}>{rel}</div>
                            </div>
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: stColor }}>{h.status || 'Error'}</div>
                              <div style={{ fontSize: 11, color: 'var(--rb-text-muted)' }}>{h.duration}ms · {sz}</div>
                            </div>
                          </div>
                        </List.Item>
                      );
                    }}
                  />
                </div>
              ),
            },
          ]}
        />
      </div>
      <Modal title="Nueva colección" open={collModal} onOk={async () => { if (newCollName.trim()) { await addCollection(newCollName.trim()); setNewCollName(''); setCollModal(false); } }} onCancel={() => setCollModal(false)}>
        <Input value={newCollName} onChange={e => setNewCollName(e.target.value)} placeholder="Nombre de la colección" />
      </Modal>
      <Modal
        title={`Variables de ${environments.find(e => e.id === editingEnv)?.name || ''}`}
        open={!!editingEnv}
        onCancel={() => { setEditingEnv(null); setEnvSearch(''); }}
        width={700}
        footer={(() => {
          const env = environments.find(e => e.id === editingEnv);
          if (!env) return null;
          return (
            <Space wrap>
              <Button onClick={() => setActiveEnv(env.id)} disabled={env.id === activeEnvId}>{env.id === activeEnvId ? 'Activo' : 'Activar'}</Button>
              <Button onClick={() => { const n = prompt('Nuevo nombre', env.name); if (n) renameEnv(env.id, n); }}>Renombrar</Button>
              <Button onClick={async () => { const c = await duplicateEnv(env.id); if (c) message.success('Duplicado'); }}>Duplicar</Button>
              <Button onClick={() => exportEnv(env)}>Exportar</Button>
              <Button danger onClick={() => { setEditingEnv(null); setDeleteEnvId(env.id); }}>Eliminar</Button>
              <Button type="primary" onClick={() => { setEditingEnv(null); setEnvSearch(''); }}>Cerrar</Button>
            </Space>
          );
        })()}
      >
        {editingEnv && (() => {
          const all = environments.find(e => e.id === editingEnv)?.variables || [];
          const q = envSearch.trim().toLowerCase();
          const visible = q
            ? all.filter(v => [v.key, v.value, v.description].some(x => String(x ?? '').toLowerCase().includes(q)))
            : all;
          return (
            <>
              <Input allowClear prefix={<Search size={14} style={{ color: 'var(--rb-text-muted)' }} />} placeholder="Buscar variable por nombre, valor o descripción" value={envSearch} onChange={e => setEnvSearch(e.target.value)} style={{ marginBottom: 8 }} />
              <KVEditor
                rows={visible}
                onChange={(nv) => {
                  const visibleIds = new Set(visible.map(r => r.id));
                  const nvIds = new Set(nv.map(r => r.id));
                  const allIds = new Set(all.map(r => r.id));
                  const merged = all
                    .filter(r => !visibleIds.has(r.id) || nvIds.has(r.id))
                    .map(r => nv.find(n => n.id === r.id) || r);
                  const added = nv.filter(n => !allIds.has(n.id));
                  updateEnvVars(editingEnv, [...merged, ...added]);
                }}
              />
            </>
          );
        })()}
      </Modal>
      <Modal title="Variables globales" open={globalsOpen} onCancel={() => setGlobalsOpen(false)} onOk={() => setGlobalsOpen(false)} width={700}>
        <KVEditor rows={globals} onChange={setGlobals} />
      </Modal>
      <Modal title="Eliminar entorno" open={!!deleteEnvId} onCancel={() => setDeleteEnvId(null)} onOk={async () => {
        if (deleteEnvId) {
          const isActive = deleteEnvId === activeEnvId;
          const env = environments.find(e => e.id === deleteEnvId);
          await useEnvironments.getState().remove(deleteEnvId);
          if (isActive) {
            const remaining = useEnvironments.getState().environments;
            if (remaining.length) await useEnvironments.getState().setActive(remaining[0].id);
          }
          message.success('Eliminado ' + (env?.name || ''));
        }
        setDeleteEnvId(null);
      }}>
        {(() => {
          const env = environments.find(e => e.id === deleteEnvId);
          return (
            <div>
              <p>¿Seguro que querés eliminar <strong>{env?.name}</strong>?</p>
              <p style={{ color: 'var(--rb-text-muted)', fontSize: 12 }}>Esto eliminará permanentemente este entorno y sus {(env?.variables || []).length} variable(s).</p>
              {deleteEnvId === activeEnvId && <p style={{ color: 'var(--rb-warning)', fontSize: 12 }}>Este entorno está activo actualmente.</p>}
            </div>
          );
        })()}
      </Modal>
      <Modal title="Eliminar colección" open={!!deleteCollId} onCancel={() => setDeleteCollId(null)} onOk={async () => {
        if (deleteCollId) {
          const collReqs = allRequests.filter(r => r.collectionId === deleteCollId).map(r => r.id);
          useTabs.getState().tabs.forEach(t => { if (t.requestId && collReqs.includes(t.requestId)) useTabs.getState().close(t.id); });
          await useCollections.getState().deleteCollection(deleteCollId);
          message.success('Eliminado');
        }
        setDeleteCollId(null);
      }}>
        {(() => {
          const c = allCollections.find(x => x.id === deleteCollId);
          const reqCount = allRequests.filter(r => r.collectionId === deleteCollId).length;
          const folderCount = allFolders.filter(f => f.collectionId === deleteCollId).length;
          return (
            <div>
              <p>¿Seguro que querés eliminar <strong>{c?.name}</strong>?</p>
              <p style={{ color: 'var(--rb-text-muted)', fontSize: 12 }}>Esto eliminará permanentemente {folderCount} carpeta(s) y {reqCount} petición(es).</p>
            </div>
          );
        })()}
      </Modal>
      </div>
      {importing && (
        <div style={{ padding: '6px 8px', borderTop: '1px solid #303030', fontSize: 11, color: 'var(--rb-text-muted)', flexShrink: 0 }}>
          Sincronizando {importing.label}… {importing.done}/{importing.total}
          <Progress percent={Math.round((importing.done / Math.max(importing.total, 1)) * 100)} size="small" showInfo={false} strokeColor="var(--rb-primary)" />
        </div>
      )}
      <CollectionRunner open={runnerState} onClose={() => setRunnerState(false)} />
      <WebSocketClient open={wsState} onClose={() => setWsState(false)} />
    </div>
  );
}