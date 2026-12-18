import { useState, useEffect, useMemo, useRef } from 'react';
import { Tabs, Button, Input, Tree, List, Modal, Space, message, Dropdown, Progress, Spin } from 'antd';
import { Plus, Send, Folder as FolderIcon, File, Variable, Pencil, Copy, Download, Upload, Trash2, CheckCircle, MoreHorizontal, Search, ArrowUpDown, ArrowUp } from 'lucide-react';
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
  // Reemplaza window.prompt() (no soportado en Electron: devuelve null sin diálogo)
  const [namePrompt, setNamePrompt] = useState<null | { title: string; initial?: string; placeholder?: string; okText?: string; onSubmit: (name: string) => void | Promise<void> }>(null);
  const [namePromptValue, setNamePromptValue] = useState('');
  const openNamePrompt = (opts: { title: string; initial?: string; placeholder?: string; okText?: string; onSubmit: (name: string) => void | Promise<void> }) => {
    setNamePromptValue(opts.initial || '');
    setNamePrompt(opts);
  };
  // Intención de drop capturada en onDragOver: rc-tree exige desplazamiento horizontal
  // para "adentro" en nodos colapsados; nosotros interpretamos el centro vertical del nodo.
  const dragIntentRef = useRef<{ key: string; inside: boolean; startX?: number; relY?: number } | null>(null);
  const dragKeyRef = useRef('');
  const dropMarkerRef = useRef<HTMLElement | null>(null);
  const clearDropMarker = () => {
    if (dropMarkerRef.current) {
      dropMarkerRef.current.classList.remove('rb-drop-before', 'rb-drop-after', 'rb-drop-inside');
      dropMarkerRef.current = null;
    }
  };
  const dragLabelRef = useRef<HTMLDivElement | null>(null);
  const dragLabelTextRef = useRef('');
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverKeyRef = useRef<string | null>(null);
  const clearHoverTimer = () => {
    if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = undefined; }
    hoverKeyRef.current = null;
  };
  const hideDragLabel = () => { if (dragLabelRef.current) dragLabelRef.current.style.display = 'none'; };
  const submitNamePrompt = async () => {
    if (!namePrompt) return;
    const n = namePromptValue.trim();
    if (!n) { message.warning('El nombre no puede estar vacío'); return; }
    const cb = namePrompt.onSubmit;
    setNamePrompt(null);
    await cb(n);
  };
  const [sortDirs, setSortDirs] = useState<Record<string, 'asc' | 'desc'>>(() => {
    try { return JSON.parse(localStorage.getItem('restbox:collectionSort') || '{}'); } catch { return {}; }
  });
  const [folderSortDirs, setFolderSortDirs] = useState<Record<string, 'asc' | 'desc'>>(() => {
    try { return JSON.parse(localStorage.getItem('restbox:folderSort') || '{}'); } catch { return {}; }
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
  const clearSort = (collId: string) => setSortDirs(prev => {
    if (!prev[collId]) return prev;
    const next = { ...prev };
    delete next[collId];
    try { localStorage.setItem('restbox:collectionSort', JSON.stringify(next)); } catch {}
    return next;
  });
  const clearFolderSort = (folderId: string) => setFolderSortDirs(prev => {
    if (!prev[folderId]) return prev;
    const next = { ...prev };
    delete next[folderId];
    try { localStorage.setItem('restbox:folderSort', JSON.stringify(next)); } catch {}
    return next;
  });
  const cycleFolderSort = (folderId: string) => {
    setFolderSortDirs(prev => {
      const next = { ...prev };
      if (!next[folderId]) next[folderId] = 'asc';
      else if (next[folderId] === 'asc') next[folderId] = 'desc';
      else delete next[folderId];
      try { localStorage.setItem('restbox:folderSort', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const renameRequestNode = (r: any) => {
    openNamePrompt({
      title: 'Renombrar petición', initial: r.name, placeholder: 'Nuevo nombre',
      onSubmit: async (n) => {
        if (n === r.name) return;
        await useCollections.getState().updateRequest(r.id, { name: n });
        const ts = useTabs.getState();
        ts.tabs.filter(t => t.requestId === r.id).forEach(t => ts.updateTab(t.id, { request: { ...t.request, name: n } }));
      },
    });
  };
  const renameFolderNode = (f: Folder) => {
    openNamePrompt({
      title: 'Renombrar carpeta', initial: f.name, placeholder: 'Nombre de la carpeta',
      onSubmit: async (n) => { if (n !== f.name) await useCollections.getState().renameFolder(f.id, n); },
    });
  };
  const createFolderNode = (collectionId: string, parentId?: string) => {
    openNamePrompt({
      title: 'Nueva carpeta', placeholder: 'Nombre de la carpeta', okText: 'Crear carpeta',
      onSubmit: async (n) => {
        const nf = await useCollections.getState().addFolder(collectionId, n, parentId);
        useCollections.getState().setReveal('folder:' + nf.id);
      },
    });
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
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, lineHeight: '24px' }}
      ><span style={{ color: methodColor(r.method), fontWeight: 600, fontSize: 11, lineHeight: 1 }}>{r.method}</span>{r.name}</span>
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

  const nameByKey = (key: string): string => {
    if (key.startsWith('folder:')) return folders.find(f => f.id === key.slice(7))?.name || 'carpeta';
    if (key.startsWith('coll:')) return collections.find((c: any) => c.id === key.slice(5))?.name || 'colección';
    if (key.startsWith('req:')) return requests.find(r => r.id === key.slice(4))?.name || 'petición';
    return key;
  };
  const describeDrop = (dragKey: string, hoverKey: string, inside: boolean, relY: number): string => {
    if (!dragKey || !hoverKey) return '';
    const dragName = nameByKey(dragKey);
    if (inside && (hoverKey.startsWith('folder:') || hoverKey.startsWith('coll:'))) return `Soltar “${dragName}” dentro de “${nameByKey(hoverKey)}”`;
    if (hoverKey.startsWith('req:')) {
      const r = requests.find(x => x.id === hoverKey.slice(4));
      if (r) {
        const where = r.folderId ? folders.find(f => f.id === r.folderId)?.name : collections.find((c: any) => c.id === r.collectionId)?.name;
        return `Junto a “${r.name}”${where ? ` · en “${where}”` : ''}`;
      }
    }
    return `${relY < 0.5 ? 'Antes de' : 'Después de'} “${nameByKey(hoverKey)}”`;
  };
  const showDragLabel = (x: number, y: number, text: string) => {
    const el = dragLabelRef.current;
    if (!el || !text) return;
    el.style.display = 'block';
    el.style.transform = `translate(${x + 14}px, ${y + 18}px)`;
    if (dragLabelTextRef.current !== text) { dragLabelTextRef.current = text; el.textContent = text; }
  };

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
    const expandedSet = new Set((expandedKeys || []).map(String));
    const collIds = new Set(collections.map((c: any) => c.id));
    const collsByParent = new Map<string, any[]>();
    const rootColls: any[] = [];
    collections.forEach((c: any) => {
      const pid = c.parentId && collIds.has(c.parentId) ? c.parentId : null;
      if (pid) {
        const arr = collsByParent.get(pid) || [];
        arr.push(c);
        collsByParent.set(pid, arr);
      } else rootColls.push(c);
    });
    const collRank = new Map(manualOrder.map((id: string, i: number) => [id, i]));
    const sortColls = (list: any[]) => globalSort
      ? [...list].sort((a: any, b: any) => globalSort === 'asc' ? String(a.name).localeCompare(String(b.name)) : String(b.name).localeCompare(String(a.name)))
      : manualOrder.length
        ? [...list].sort((a: any, b: any) => (collRank.get(a.id) ?? Infinity) - (collRank.get(b.id) ?? Infinity))
        : list;
    const byOrder = (a: any, b: any) => ((a.order ?? 0) - (b.order ?? 0)) || String(a.name).localeCompare(String(b.name));
    const sortBy = (dir: 'asc' | 'desc' | undefined, list: any[]) =>
      dir === 'asc' ? [...list].sort((a, b) => String(a.name).localeCompare(String(b.name)))
        : dir === 'desc' ? [...list].sort((a, b) => String(b.name).localeCompare(String(a.name)))
          : [...list].sort(byOrder);
    const buildCollection = (c: any): any => {
      const sortDir = sortDirs[c.id];
      const collFolders = sortBy(sortDir, rootFoldersByColl.get(c.id) || []);
      const collRequests = sortBy(sortDir, rootReqsByColl.get(c.id) || []);
      const children: any[] = [];
      const childColls = collsByParent.get(c.id) || [];
      (sortDir ? sortBy(sortDir, childColls) : sortColls(childColls)).forEach((sc: any) => children.push(buildCollection(sc)));
      const buildFolder = (f: Folder): any => {
        const folderSortDir = folderSortDirs[f.id];
        const subFolders = sortBy(folderSortDir, foldersByParent.get(f.id) || []);
        const reqs = sortBy(folderSortDir, reqsByFolder.get(f.id) || []);
        const folderMenuItems = isViewer ? undefined : [
          { key: 'sortContent', icon: <ArrowUpDown size={14} />, label: folderSortDir === 'asc' ? 'Contenido Z→A' : folderSortDir === 'desc' ? 'Quitar orden del contenido' : 'Ordenar contenido A→Z', onClick: () => cycleFolderSort(f.id) },
          { key: 'newSubfolder', icon: <FolderIcon size={14} />, label: 'Nueva subcarpeta', onClick: () => createFolderNode(f.collectionId, f.id) },
          { key: 'newReq', icon: <Plus size={14} />, label: 'Nueva petición', onClick: async () => { const r = await useCollections.getState().addRequest({ collectionId: f.collectionId, folderId: f.id, name: 'Nueva petición' }); useTabs.getState().openSaved(r.id, r); } },
          { key: 'rename', icon: <Pencil size={14} />, label: 'Renombrar', onClick: () => renameFolderNode(f) },
          { type: 'divider' as const },
          { key: 'delete', icon: <Trash2 size={14} />, label: 'Eliminar carpeta', danger: true, onClick: () => {
            Modal.confirm({
              title: 'Eliminar carpeta',
              content: `Se eliminará "${f.name}" y todo su contenido (subcarpetas y peticiones).`,
              okText: 'Eliminar', okButtonProps: { danger: true }, cancelText: 'Cancelar',
              onOk: async () => { await useCollections.getState().deleteFolder(f.id); message.success('Carpeta eliminada'); },
            });
          } },
        ];
        const folderSortPill = (
          <span
            title={folderSortDir === 'asc' ? 'Contenido A→Z · clic para Z→A' : folderSortDir === 'desc' ? 'Contenido Z→A · clic para quitar orden' : 'Ordenar contenido de esta carpeta (subcarpetas y peticiones)'}
            onClick={(e) => { e.stopPropagation(); cycleFolderSort(f.id); }}
            onDoubleClick={(e) => e.stopPropagation()}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: 5, cursor: 'pointer', flexShrink: 0, background: folderSortDir ? 'var(--rb-primary-subtle)' : 'var(--rb-surface-hover)', border: `1px solid ${folderSortDir ? 'var(--rb-primary-border)' : 'var(--rb-border-subtle)'}` }}
          >
            <ArrowUpDown size={13} style={{ color: folderSortDir ? 'var(--rb-primary)' : 'var(--rb-text-secondary)' }} />
          </span>
        );
        return {
          title: isViewer ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, lineHeight: '24px' }}>{f.name}{folderSortPill}</span>
          ) : (
            <Dropdown trigger={['contextMenu']} menu={{ items: folderMenuItems }}>
              <span
                title="Clic derecho: opciones · Doble clic: renombrar"
                onDoubleClick={(e) => { e.stopPropagation(); renameFolderNode(f); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, lineHeight: '24px', cursor: 'pointer' }}
              >{f.name}{folderSortPill}</span>
            </Dropdown>
          ),
          key: 'folder:' + f.id,
          className: expandedSet.has('folder:' + f.id) ? 'rb-tree-open' : undefined,
          icon: <FolderIcon size={14} color={expandedSet.has('folder:' + f.id) ? 'var(--rb-primary)' : 'var(--rb-text-secondary)'} style={{ verticalAlign: 'middle' }} />,
          children: [
            ...subFolders.map(buildFolder),
            ...reqs.map(r => ({ title: reqTitle(r), key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true })),
          ],
        };
      };
      collFolders.forEach(f => children.push(buildFolder(f)));
      collRequests.forEach(r => children.push({ title: reqTitle(r), key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true }));
      const sortMenuItem = { key: 'sortContent', icon: <ArrowUpDown size={14} />, label: sortDir === 'asc' ? 'Contenido Z→A' : sortDir === 'desc' ? 'Quitar orden del contenido' : 'Ordenar contenido A→Z', onClick: () => cycleSort(c.id) };
      const collMenuItems = isViewer ? [
        sortMenuItem,
        { key: 'export', icon: <Download size={14} />, label: 'Export', onClick: async () => {
          const json = exportPostmanCollection(c, folders, requests);
          const fp = await window.api.dialog.saveFile({ defaultPath: c.name + '.postman_collection.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
          if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
        } },
      ] : [
        { key: 'newSubcoll', icon: <FolderIcon size={14} />, label: 'Nueva subcolección', onClick: () => openNamePrompt({
          title: 'Nueva subcolección', placeholder: 'Nombre de la colección', okText: 'Crear colección',
          onSubmit: async (n) => { const nc = await useCollections.getState().addCollection(n, c.id); useCollections.getState().setReveal('coll:' + nc.id); },
        }) },
        ...(c.parentId ? [{ key: 'promote', icon: <ArrowUp size={14} />, label: 'Sacar a la raíz', onClick: async () => {
          saveManualOrder([...manualOrder.filter((id: string) => id !== c.id), c.id]);
          await useCollections.getState().moveCollection(c.id, undefined);
          useCollections.getState().setReveal('coll:' + c.id);
          message.success(`“${c.name}” ahora está en la raíz`);
        } }] : []),
        sortMenuItem,
        { key: 'newReq', icon: <Plus size={14} />, label: 'Nueva petición', onClick: async () => { const r = await useCollections.getState().addRequest({ collectionId: c.id, name: 'Nueva petición' }); useTabs.getState().openSaved(r.id, r); } },
        { key: 'newFolder', icon: <FolderIcon size={14} />, label: 'Nueva carpeta', onClick: () => createFolderNode(c.id) },
        { type: 'divider' as const },
        { key: 'rename', icon: <Pencil size={14} />, label: 'Renombrar', onClick: () => openNamePrompt({
          title: 'Renombrar colección', initial: c.name, placeholder: 'Nuevo nombre',
          onSubmit: async (name) => {
            if (name === c.name) return;
            try { await useCollections.getState().renameCollection(c.id, name); } catch (e: any) {
              if (e?.status === 409) { message.warning('Alguien modificó esta colección antes. Recargando...'); const { useAuth } = await import('../stores/auth'); if (useAuth.getState().remote && useAuth.getState().currentWorkspaceId) await useCollections.getState().loadRemote(useAuth.getState().currentWorkspaceId!); }
              else message.error(e?.message || 'Error');
            }
          },
        }) },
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
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', lineHeight: '24px', cursor: 'pointer', maxWidth: '100%', minWidth: 0 }}>
              <span style={{ display: 'inline-flex', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
              <span title={sortDir === 'asc' ? 'Contenido A→Z · clic para Z→A' : sortDir === 'desc' ? 'Contenido Z→A · clic para quitar orden' : 'Ordenar contenido de esta colección (subcolecciones, carpetas y peticiones)'} onClick={(e) => { e.stopPropagation(); cycleSort(c.id); }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: 5, cursor: 'pointer', flexShrink: 0, background: sortDir ? 'var(--rb-primary-subtle)' : 'var(--rb-surface-hover)', border: `1px solid ${sortDir ? 'var(--rb-primary-border)' : 'var(--rb-border-subtle)'}` }}>
                <ArrowUpDown size={13} style={{ color: sortDir ? 'var(--rb-primary)' : 'var(--rb-text-secondary)' }} />
              </span>
              <Dropdown menu={{ items: collMenuItems }} trigger={['click']}>
                <MoreHorizontal size={14} onClick={(e) => e.stopPropagation()} style={{ color: 'var(--rb-text-muted)', flexShrink: 0 }} />
              </Dropdown>
            </span>
          </Dropdown>
        ),
        key: 'coll:' + c.id,
        className: expandedSet.has('coll:' + c.id) ? 'rb-tree-open' : undefined,
        icon: <FolderIcon size={14} color={expandedSet.has('coll:' + c.id) ? 'var(--rb-primary)' : 'var(--rb-text-secondary)'} style={{ verticalAlign: 'middle' }} />,
        children,
      };
    };
    return sortColls(rootColls).map(buildCollection);
  }, [collections, folders, requests, sortDirs, folderSortDirs, isViewer, globalSort, manualOrder, expandedKeys]);

  const handleTreeDrop = async (info: any) => {
    const dragKey = String(info.dragNode?.key ?? '');
    const dropKey = String(info.node?.key ?? '');
    const dragKind = dragKey.slice(0, dragKey.indexOf(':'));
    const dropKind = dropKey.slice(0, dropKey.indexOf(':'));
    const dropId = dropKey.slice(dropKey.indexOf(':') + 1);
    // antd v6/rc-tree: info.dropPosition = relativo(-1/0/1) + índice del nodo destino
    // (ej. adentro de la 3ª carpeta raíz llega como 2, no 0). Normalizamos con pos/dropToGap.
    const targetPosArr = String(info.node?.pos ?? '').split('-');
    const targetIndex = Number(targetPosArr[targetPosArr.length - 1]) || 0;
    const relPos = info.dropToGap === false ? 0 : (typeof info.dropPosition === 'number' ? info.dropPosition - targetIndex : 1);
    const dragIntent = dragIntentRef.current;
    dragIntentRef.current = null;
    // Ancla SIEMPRE la fila bajo el mouse (no el nodo abstracto de rc-tree, que en los
    // huecos es el anterior y corría la posición un lugar).
    const hoverKey = String(dragIntent?.key ?? '');
    const hoverSep = hoverKey.indexOf(':');
    const hoverKind = hoverSep >= 0 ? hoverKey.slice(0, hoverSep) : '';
    const hoverId = hoverSep >= 0 ? hoverKey.slice(hoverSep + 1) : '';
    // Fallback si no hubo dragOver: usar lo que reportó rc-tree.
    const anchorKind = hoverKind || dropKind;
    const anchorId = hoverKind ? hoverId : dropId;
    const pos: 'before' | 'after' | 'inside' = hoverKind
      ? (dragIntent?.inside ? 'inside' : (dragIntent?.relY ?? 0.5) < 0.5 ? 'before' : 'after')
      : (relPos === 0 ? 'inside' : relPos < 0 ? 'before' : 'after');
    clearHoverTimer();
    hideDragLabel();
    clearDropMarker();
    if (dragKind === 'req') {
      const dragId = dragKey.slice(4);
      let targetCollId: string | undefined;
      let targetFolderId: string | undefined;
      let beforeId: string | undefined;
      const reqSibs = (collId: string, folderId?: string) => requests
        .filter(x => x.collectionId === collId && (x.folderId || undefined) === (folderId || undefined))
        .sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || a.name.localeCompare(b.name));
      if (anchorKind === 'folder') {
        const f = folders.find(x => x.id === anchorId);
        if (!f) return;
        targetCollId = f.collectionId;
        targetFolderId = f.id;
        if (pos === 'before') beforeId = reqSibs(f.collectionId, f.id)[0]?.id;
      } else if (anchorKind === 'coll') {
        targetCollId = anchorId;
        if (pos === 'before') beforeId = reqSibs(anchorId)[0]?.id;
      } else if (anchorKind === 'req') {
        const tr = requests.find(x => x.id === anchorId);
        if (!tr) return;
        targetCollId = tr.collectionId;
        targetFolderId = tr.folderId;
        const sibs = targetCollId ? reqSibs(targetCollId, targetFolderId) : [];
        const at = sibs.findIndex(x => x.id === tr.id);
        // Entre requests solo se ordena: sin zona "adentro", la mitad decide antes/después.
        if ((dragIntent?.relY ?? 0.5) < 0.5) beforeId = tr.id;
        else if (at >= 0) beforeId = sibs[at + 1]?.id;
      } else return;
      const cur = requests.find(x => x.id === dragId);
      if (!cur || !targetCollId) return;
      // Un orden automático activo taparía el orden manual: se desactiva al soltar.
      if (sortDirs[targetCollId]) clearSort(targetCollId);
      if (targetFolderId && folderSortDirs[targetFolderId]) clearFolderSort(targetFolderId);
      const fromLabel = cur.folderId ? (folders.find(f => f.id === cur.folderId)?.name || 'carpeta') : (collections.find((c: any) => c.id === cur.collectionId)?.name || 'raíz');
      const toLabel = targetFolderId ? (folders.find(f => f.id === targetFolderId)?.name || 'carpeta') : (collections.find((c: any) => c.id === targetCollId)?.name || 'raíz');
      const ok = await useCollections.getState().moveRequest(dragId, targetCollId, targetFolderId, beforeId);
      if (ok) message.success(`“${cur.name}” movida de ${fromLabel} → ${toLabel}`, 4);
      const expand: string[] = ['coll:' + targetCollId];
      if (targetFolderId) expand.push('folder:' + targetFolderId);
      setExpandedKeys(prev => Array.from(new Set([...(prev || []), ...expand])));
      return;
    }
    if (dragKind === 'folder') {
      const dragId = dragKey.slice(7);
      const dragFolder = folders.find(f => f.id === dragId);
      if (!dragFolder) return;
      const descIds = new Set<string>();
      const queue = [dragId];
      while (queue.length) {
        const cur = queue.shift() as string;
        folders.filter(x => x.parentId === cur).forEach(x => { if (!descIds.has(x.id)) { descIds.add(x.id); queue.push(x.id); } });
      }
      let targetCollId: string | undefined;
      let targetParentId: string | undefined;
      let beforeId: string | undefined;
      const sibsOf = (collId: string, parentId?: string) => folders
        .filter(x => x.id !== dragId && x.collectionId === collId && (x.parentId || undefined) === (parentId || undefined))
        .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
      if (anchorKind === 'folder') {
        const tf = folders.find(x => x.id === anchorId);
        if (!tf) return;
        targetCollId = tf.collectionId;
        if (pos === 'inside') {
          targetParentId = tf.id;
        } else {
          targetParentId = tf.parentId;
          if (pos === 'before') {
            beforeId = tf.id;
          } else {
            const sibs = sibsOf(tf.collectionId, tf.parentId);
            const at = sibs.findIndex(x => x.id === tf.id);
            beforeId = at >= 0 ? sibs[at + 1]?.id : undefined;
          }
        }
      } else if (anchorKind === 'coll') {
        targetCollId = anchorId;
        if (pos === 'before') {
          const first = sibsOf(anchorId)[0];
          if (first) beforeId = first.id;
        }
      } else if (anchorKind === 'req') {
        const tr = requests.find(x => x.id === anchorId);
        if (!tr) return;
        targetCollId = tr.collectionId;
        targetParentId = tr.folderId;
      } else return;
      if (!targetCollId) return;
      if (targetParentId && (targetParentId === dragId || descIds.has(targetParentId))) {
        message.warning('Una carpeta no puede moverse dentro de sí misma');
        return;
      }
      if (beforeId === dragId) return;
      // Un orden automático activo taparía el orden manual: se desactiva al soltar.
      if (sortDirs[targetCollId]) clearSort(targetCollId);
      if (targetParentId && folderSortDirs[targetParentId]) clearFolderSort(targetParentId);
      const folderFrom = dragFolder.parentId ? (folders.find(f => f.id === dragFolder.parentId)?.name || 'carpeta') : (collections.find((c: any) => c.id === dragFolder.collectionId)?.name || 'raíz');
      const folderTo = targetParentId ? (folders.find(f => f.id === targetParentId)?.name || 'carpeta') : (collections.find((c: any) => c.id === targetCollId)?.name || 'raíz');
      const ok = await useCollections.getState().moveFolder(dragId, targetParentId, targetCollId, beforeId);
      if (ok) message.success(`“${dragFolder.name}” movida de ${folderFrom} → ${folderTo}`, 4);
      const expand: string[] = ['coll:' + targetCollId];
      if (targetParentId) expand.push('folder:' + targetParentId);
      setExpandedKeys(prev => Array.from(new Set([...(prev || []), ...expand])));
      return;
    }
    if (dragKind !== 'coll') return;
    const dragId = dragKey.slice(5);
    const dragColl = collections.find((c: any) => c.id === dragId);
    if (!dragColl) return;
    const descIds = new Set<string>();
    const collQueue = [dragId];
    while (collQueue.length) {
      const cur = collQueue.shift() as string;
      collections.filter((c: any) => c.parentId === cur).forEach((c: any) => { if (!descIds.has(c.id)) { descIds.add(c.id); collQueue.push(c.id); } });
    }
    let newParentId: string | undefined;
    let insertMode: 'append' | 'before' | 'after' = 'append';
    let anchorCollId: string | undefined;
    if (anchorKind === 'coll') {
      const tc = collections.find((c: any) => c.id === anchorId);
      if (!tc) return;
      if (pos === 'inside') {
        newParentId = tc.id;
      } else {
        newParentId = tc.parentId || undefined;
        anchorCollId = tc.id;
        insertMode = pos === 'before' ? 'before' : 'after';
      }
    } else return;
    if (newParentId === dragId) return;
    if (newParentId && descIds.has(newParentId)) { message.warning('Una colección no puede anidarse dentro de sí misma'); return; }
    if (anchorCollId === dragId) return;

    const rank = new Map(manualOrder.map((id, i) => [id, i]));
    const current = [...collections].sort((a: any, b: any) => {
      if (globalSort === 'asc') return String(a.name).localeCompare(String(b.name));
      if (globalSort === 'desc') return String(b.name).localeCompare(String(a.name));
      if (manualOrder.length) return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity);
      return 0;
    }).map((c: any) => c.id);
    const from = current.indexOf(dragId);
    if (from < 0) return;
    const prevOrder = current.join('|');
    current.splice(from, 1);
    let insertAt = current.length;
    if (insertMode !== 'append' && anchorCollId) {
      const ai = current.indexOf(anchorCollId);
      if (ai >= 0) insertAt = insertMode === 'before' ? ai : ai + 1;
    }
    current.splice(insertAt, 0, dragId);
    const reordered = prevOrder !== current.join('|');
    saveManualOrder(current);
    if (globalSort) {
      setGlobalSort(null);
      try { localStorage.removeItem('restbox:globalSort'); } catch {}
    }
    const oldParentId = dragColl.parentId || undefined;
    if (oldParentId !== newParentId) {
      useCollections.getState().moveCollection(dragId, newParentId);
      const collFrom = oldParentId ? (collections.find((c: any) => c.id === oldParentId)?.name || 'colección') : 'raíz';
      const collTo = newParentId ? (collections.find((c: any) => c.id === newParentId)?.name || 'colección') : 'raíz';
      message.success(`“${dragColl.name}” movida de ${collFrom} → ${collTo}`, 4);
    } else if (reordered) {
      message.success(`“${dragColl.name}” reordenada`, 4);
    }
    const expand: string[] = ['coll:' + dragId];
    let curP: string | undefined = newParentId;
    while (curP) {
      expand.push('coll:' + curP);
      curP = collections.find((c: any) => c.id === curP)?.parentId;
    }
    setExpandedKeys(prev => Array.from(new Set([...(prev || []), ...expand])));
  };

  const onSelect = (keys: any[]) => {
    const nextKeys = keys.map(String);
    const prevKey = selectedKeys[0];
    const k = nextKeys[0];
    // Click sobre colección/carpeta = abrir/cerrar (el ">" ya no existe).
    // Si estaba seleccionada, rc-tree devuelve [] (deselección): togglear la previa y mantener selección.
    const toggleKey = (k && (String(k).startsWith('coll:') || String(k).startsWith('folder:')))
      ? String(k)
      : (!nextKeys.length && prevKey && (prevKey.startsWith('coll:') || prevKey.startsWith('folder:')) ? prevKey : null);
    if (toggleKey) setExpandedKeys(prev => prev.includes(toggleKey) ? prev.filter(x => x !== toggleKey) : [...prev, toggleKey]);
    setSelectedKeys(!nextKeys.length && toggleKey ? [toggleKey] : nextKeys);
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
    const walkColls = (cid?: string) => {
      let cur = cid;
      while (cur) {
        chain.push('coll:' + cur);
        cur = collections.find((c: any) => c.id === cur)?.parentId;
      }
    };
    if (kind === 'req') {
      const r = requests.find(x => x.id === id);
      if (!r) return;
      collId = r.collectionId;
      walkFolders(r.folderId);
      walkColls(r.collectionId);
    } else if (kind === 'folder') {
      const f = folders.find(x => x.id === id);
      if (!f) return;
      collId = f.collectionId;
      walkFolders(f.id);
      walkColls(f.collectionId);
    } else if (kind === 'coll') {
      collId = id;
      walkColls(id);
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
      <div ref={dragLabelRef} style={{ position: 'fixed', left: 0, top: 0, zIndex: 2000, display: 'none', pointerEvents: 'none', background: 'var(--rb-primary)', color: 'var(--rb-primary-text)', fontSize: 12, fontWeight: 600, padding: '4px 8px', borderRadius: 6, boxShadow: '0 4px 14px rgba(0,0,0,0.25)', whiteSpace: 'nowrap' }} />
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
                      title={globalSort === 'asc' ? 'Colecciones A→Z en todos los niveles (solo colecciones, no su contenido) · clic para Z→A' : globalSort === 'desc' ? 'Colecciones Z→A en todos los niveles · clic para quitar' : 'Ordenar solo las colecciones A→Z en todos los niveles (el contenido se ordena con la flechita de cada colección)'}
                      onClick={cycleGlobalSort}
                      style={globalSort ? { color: 'var(--rb-primary)' } : undefined}
                    >{globalSort === 'asc' ? 'A→Z' : globalSort === 'desc' ? 'Z→A' : 'Ordenar colecciones'}</Button>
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
                        className="rb-tree"
                        draggable
                        onDragStart={(info: any) => {
                          dragIntentRef.current = { key: '', inside: false, startX: info.event?.clientX };
                          dragKeyRef.current = String(info.node?.key ?? info.node?.eventKey ?? '');
                          clearHoverTimer();
                        }}
                        onDragOver={(info: any) => {
                          const key = String(info.node?.key ?? info.node?.eventKey ?? '');
                          const ev = info.event;
                          const startX = dragIntentRef.current?.startX;
                          let inside = false;
                          let relY = 0.5;
                          try {
                            const el = ev?.target?.closest?.('.ant-tree-treenode') || ev?.target;
                            const r = el?.getBoundingClientRect?.();
                            if (r && r.height > 0) {
                              relY = (ev.clientY - r.top) / r.height;
                              const movedRight = typeof startX === 'number' && ev.clientX - startX >= 16;
                              const isFolderDrag = dragKeyRef.current.startsWith('folder:');
                              // Carpetas: anidar solo con gesto horizontal explícito (el resto reordena por mitad).
                              // Requests: centro de la fila = adentro.
                              inside = isFolderDrag
                                ? movedRight
                                : (relY >= 0.3 && relY <= 0.7) || (movedRight && relY >= 0.3);
                            }
                          } catch { /* noop */ }
                          dragIntentRef.current = { key, inside, startX, relY };
                          // Marcador propio: línea arriba / abajo o caja "adentro" según lo que va a pasar.
                          const rowEl = (ev?.target?.closest?.('.ant-tree-treenode') || null) as HTMLElement | null;
                          if (dropMarkerRef.current && dropMarkerRef.current !== rowEl) clearDropMarker();
                          if (rowEl) {
                            dropMarkerRef.current = rowEl;
                            rowEl.classList.remove('rb-drop-before', 'rb-drop-after', 'rb-drop-inside');
                            // Sobre una request nunca hay "adentro": solo antes/después por mitad.
                            const markerInside = inside && !key.startsWith('req:');
                            rowEl.classList.add(markerInside ? 'rb-drop-inside' : relY < 0.5 ? 'rb-drop-before' : 'rb-drop-after');
                          }
                          if (key && dragKeyRef.current) showDragLabel(ev.clientX, ev.clientY, describeDrop(dragKeyRef.current, key, inside, relY));
                          if ((key.startsWith('folder:') || key.startsWith('coll:')) && !expandedKeys.includes(key)) {
                            if (hoverKeyRef.current !== key) {
                              if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
                              hoverKeyRef.current = key;
                              hoverTimerRef.current = setTimeout(() => {
                                setExpandedKeys(prev => prev.includes(key) ? prev : [...prev, key]);
                                hoverTimerRef.current = undefined;
                              }, 600);
                            }
                          } else if (hoverKeyRef.current !== key) {
                            clearHoverTimer();
                          }
                        }}
                        onDragLeave={() => { clearHoverTimer(); hideDragLabel(); clearDropMarker(); }}
                        onDragEnd={() => {
                          dragIntentRef.current = null;
                          dragKeyRef.current = '';
                          clearHoverTimer();
                          hideDragLabel();
                          clearDropMarker();
                          dragLabelTextRef.current = '';
                        }}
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
                    {!isViewer && <Button type="primary" icon={<Plus size={15} />} onClick={() => openNamePrompt({ title: 'Nuevo entorno', placeholder: 'Nombre del entorno', okText: 'Crear entorno', onSubmit: async (n) => { await addEnv(n); } })} style={{ flex: 1, height: 36, fontWeight: 600 }}>Nuevo entorno</Button>}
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
                        { key: 'rename', icon: <Pencil size={14} />, label: 'Renombrar', onClick: () => openNamePrompt({ title: 'Renombrar entorno', initial: e.name, placeholder: 'Nuevo nombre', onSubmit: async (n) => { if (n !== e.name) await renameEnv(e.id, n); } }) },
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
              <Button onClick={() => openNamePrompt({ title: 'Renombrar entorno', initial: env.name, placeholder: 'Nuevo nombre', onSubmit: async (n) => { if (n !== env.name) await renameEnv(env.id, n); } })}>Renombrar</Button>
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
                addLabel="Agregar variable"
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
        <KVEditor rows={globals} addLabel="Agregar variable" onChange={setGlobals} />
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
      <Modal
        title={namePrompt?.title || ''}
        open={!!namePrompt}
        okText={namePrompt?.okText || 'Guardar'}
        cancelText="Cancelar"
        onCancel={() => setNamePrompt(null)}
        onOk={() => { void submitNamePrompt(); }}
      >
        <Input
          autoFocus
          value={namePromptValue}
          placeholder={namePrompt?.placeholder}
          onChange={e => setNamePromptValue(e.target.value)}
          onPressEnter={() => { void submitNamePrompt(); }}
        />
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