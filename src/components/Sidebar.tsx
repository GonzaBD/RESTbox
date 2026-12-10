import { useState } from 'react';
import { Tabs, Button, Input, Tree, List, Tag, Modal, Space, message, Dropdown, Progress } from 'antd';
import { Plus, Send, Folder as FolderIcon, File, Variable, Pencil, Copy, Download, Trash2, CheckCircle, MoreHorizontal, Search } from 'lucide-react';
import { useCollections } from '../stores/collections';
import { importPostmanCollection, importHoppscotchCollection, isHoppscotchCollection, exportPostmanCollection, importPostmanEnvironment, exportPostmanEnvironment } from '../services/importExport';
import { useEnvironments } from '../stores/environments';
import { useHistory } from '../stores/history';
import { useTabs } from '../stores/tabs';
import { useAuth } from '../stores/auth';
import type { Folder } from '../types/models';

const methodColor = (m: string) => {
  const u = (m || '').toUpperCase();
  if (u === 'GET') return '#52c41a';
  if (u === 'POST') return '#faad14';
  if (u === 'PUT') return '#1890ff';
  if (u === 'PATCH') return '#722ed1';
  if (u === 'DELETE') return '#ff4d4f';
  return '#8c8c8c';
};
import KVEditor from './KVEditor';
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

  // Build tree data for collections
  const treeData = collections.map(c => {
    const collFolders = folders.filter(f => f.collectionId === c.id && !f.parentId);
    const collRequests = requests.filter(r => r.collectionId === c.id && !r.folderId);
    const children: any[] = [];
    // folders
    const buildFolder = (f: Folder): any => {
      const subFolders = folders.filter(x => x.parentId === f.id);
      const reqs = requests.filter(r => r.folderId === f.id);
      return {
        title: f.name,
        key: 'folder:' + f.id,
        icon: <FolderIcon size={14} color="#d4a017" style={{ verticalAlign: 'middle' }} />,
        children: [
          ...subFolders.map(buildFolder),
          ...reqs.map(r => ({ title: <span><span style={{ color: methodColor(r.method), fontWeight: 600, marginRight: 6, fontSize: 11 }}>{r.method}</span>{r.name}</span>, key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true })),
        ],
      };
    };
    collFolders.forEach(f => children.push(buildFolder(f)));
    collRequests.forEach(r => children.push({ title: <span><span style={{ color: methodColor(r.method), fontWeight: 600, marginRight: 6, fontSize: 11 }}>{r.method}</span>{r.name}</span>, key: 'req:' + r.id, icon: <File size={14} style={{ verticalAlign: 'middle' }} />, isLeaf: true }));
    const collMenuItems = isViewer ? [
      { key: 'export', icon: <Download size={14} />, label: 'Export', onClick: async () => {
        const json = exportPostmanCollection(c, allFolders, allRequests);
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
        const json = exportPostmanCollection(c, allFolders, allRequests);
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
            <span style={{ display: 'inline' }}>{c.name}{c.createdByName ? <span style={{ color: '#888', fontSize: 11, marginLeft: 6 }}>({c.createdByName})</span> : null}</span>
            <Dropdown menu={{ items: collMenuItems }} trigger={['click']}>
              <MoreHorizontal size={14} onClick={(e) => e.stopPropagation()} style={{ color: '#888' }} />
            </Dropdown>
          </span>
        </Dropdown>
      ),
      key: 'coll:' + c.id,
      icon: <FolderIcon size={14} color="#d4a017" style={{ verticalAlign: 'middle' }} />,
      children,
    };
  });

  const onSelect = (keys: any[]) => {
    const k = keys[0];
    if (!k) return;
    if (String(k).startsWith('req:')) {
      const id = String(k).slice(4);
      const r = requests.find(x => x.id === id);
      if (r) openSaved(id, r);
    } else if (String(k).startsWith('coll:')) {
      useCollections.getState().setActiveCollection(String(k).slice(5));
    }
  };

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
                  <Space style={{ marginBottom: 8 }} wrap>
                    {!isViewer && <Button size="small" icon={<Plus size={14} />} onClick={() => setCollModal(true)}>Nueva colección</Button>}
                    <Button size="small" onClick={async () => {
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
                    }}><Send size={12} color="#ff6c37" style={{ verticalAlign: 'middle', marginRight: 4 }} />Importar colección</Button>
                    <Button size="small" onClick={() => setRunnerState(true)}>Runner</Button>
                    <Button size="small" onClick={() => setWsState(true)}>WebSocket</Button>
                    <Button size="small" onClick={async () => {
                      const coll = allCollections[0];
                      if (!coll) { message.warning('No collection'); return; }
                      const json = exportPostmanCollection(coll, allFolders, allRequests);
                      const fp = await window.api.dialog.saveFile({ defaultPath: coll.name + '.postman_collection.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
                      if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exportado'); }
                    }}>Export</Button>
                  </Space>
                  <Tree
                    showIcon
                    defaultExpandAll
                    treeData={treeData}
                    onSelect={onSelect}
                    style={{ background: 'transparent', padding: 4 }}
                  />
                  {collections.length === 0 && <EmptyState title="Sin colecciones" />}
                </div>
              ),
            },
            {
              key: 'environments',
              label: 'Entornos',
              children: (
                <div>
                  <Space style={{ marginBottom: 8 }} wrap>
                    {!isViewer && <Button size="small" icon={<Plus size={14} />} onClick={() => { const n = prompt('Nombre del entorno'); if (n) addEnv(n); }}>Nuevo</Button>}
                    <Button size="small" onClick={() => setGlobalsOpen(true)}>Globales</Button>
                    <Button size="small" onClick={async () => {
                      const json = exportPostmanEnvironment({ id: 'globals', name: 'Globales', variables: globals }, true);
                      const fp = await window.api.dialog.saveFile({ defaultPath: 'globals.postman_globals.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
                      if (fp) { await window.api.file.write(fp, JSON.stringify(json, null, 2)); message.success('Exported globals'); }
                    }}>Exportar globales</Button>
                    <Button size="small" onClick={async () => {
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
                              console.log('Imported', env.name, env.variables.length, 'vars', env.variables);
                            }
                            count++;
                          }
                          if (firstEnvId) setEditingEnv(firstEnvId);
                          message.success(`Imported ${count} environment(s)`);
                        } catch (e: any) { console.error(e); message.error('Import failed: ' + e.message); }
                      }
                    }}>Import</Button>
                  </Space>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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
                          <div onDoubleClick={() => setEditingEnv(e.id)} style={{
                            display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6,
                            background: isActive ? 'rgba(255,108,55,0.12)' : 'transparent',
                            border: `1px solid ${isActive ? 'rgba(255,108,55,0.4)' : 'transparent'}`,
                            cursor: 'context-menu',
                          }}>
                            <Variable size={14} style={{ color: isActive ? '#ff6c37' : '#8c8c8c' }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.name}</div>
                              <div style={{ fontSize: 10, color: '#888' }}>{(e.variables || []).length} variables{isActive ? ' · Active' : ''}</div>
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
                  {history.length > 0 && <Button size="small" danger onClick={() => clearHistory()} style={{ marginBottom: 8 }}>Limpiar</Button>}
                  <List
                    size="small"
                    locale={{ emptyText: 'Sin historial todavía' }}
                    dataSource={history}
                    renderItem={(h) => (
                      <List.Item onClick={() => useTabs.getState().openNew(h.request)} style={{ cursor: 'pointer' }}>
                        <div style={{ fontSize: 12 }}>
                          <Tag color={h.status >= 200 && h.status < 300 ? 'green' : 'red'}>{h.method}</Tag>
                          <div style={{ wordBreak: 'break-all' }}>{h.url}</div>
                          <div style={{ color: '#888' }}>{h.status} · {h.duration}ms</div>
                        </div>
                      </List.Item>
                    )}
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
              <Input allowClear prefix={<Search size={14} style={{ color: '#888' }} />} placeholder="Buscar variable por nombre, valor o descripción" value={envSearch} onChange={e => setEnvSearch(e.target.value)} style={{ marginBottom: 8 }} />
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
              <p style={{ color: '#888', fontSize: 12 }}>Esto eliminará permanentemente este entorno y sus {(env?.variables || []).length} variable(s).</p>
              {deleteEnvId === activeEnvId && <p style={{ color: '#faad14', fontSize: 12 }}>Este entorno está activo actualmente.</p>}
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
              <p style={{ color: '#888', fontSize: 12 }}>Esto eliminará permanentemente {folderCount} carpeta(s) y {reqCount} petición(es).</p>
            </div>
          );
        })()}
      </Modal>
      </div>
      {importing && (
        <div style={{ padding: '6px 8px', borderTop: '1px solid #303030', fontSize: 11, color: '#888', flexShrink: 0 }}>
          Sincronizando {importing.label}… {importing.done}/{importing.total}
          <Progress percent={Math.round((importing.done / Math.max(importing.total, 1)) * 100)} size="small" showInfo={false} strokeColor="#3b82f6" />
        </div>
      )}
      <CollectionRunner open={runnerState} onClose={() => setRunnerState(false)} />
      <WebSocketClient open={wsState} onClose={() => setWsState(false)} />
    </div>
  );
}