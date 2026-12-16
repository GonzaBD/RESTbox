import { useEffect, useRef, useState } from 'react';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import { Tabs, Modal, Dropdown, message } from 'antd';
import { X, Box, Pencil, Copy, Trash2 } from 'lucide-react';
import { useTabs } from '../stores/tabs';
import { useCollections } from '../stores/collections';
import { uid } from '../utils/id';
import RequestEditor from './RequestEditor';
import ResponseViewer from './ResponseViewer';

const methodColor = (m: string) => {
  const u = (m || '').toUpperCase();
  if (u === 'GET') return '#059669';
  if (u === 'POST') return '#D97706';
  if (u === 'PUT') return '#2563EB';
  if (u === 'PATCH') return '#7C5CD6';
  if (u === 'DELETE') return '#DC2626';
  return '#8c8c8c';
};

export default function MainPane() {
  const tabs = useTabs(s => s.tabs);
  const activeId = useTabs(s => s.activeId);
  const setActive = useTabs(s => s.setActive);
  const requestClose = useTabs(s => s.requestClose);
  const pendingCloseId = useTabs(s => s.pendingCloseId);
  const confirmClose = useTabs(s => s.confirmClose);
  const cancelClose = useTabs(s => s.cancelClose);
  const updateTab = useTabs(s => s.updateTab);
  const [editingId, setEditingId] = useState<string | null>(null);
  const renameRef = useRef<HTMLInputElement | null>(null);
  const renameCancelRef = useRef(false);
  const renameStartedRef = useRef(0);
  const [respCollapsed, setRespCollapsed] = useState(() => {
    try { return localStorage.getItem('restbox:responseCollapsed') === '1'; } catch { return false; }
  });
  const respPanelRef = useRef<any>(null);
  useEffect(() => {
    try { localStorage.setItem('restbox:responseCollapsed', respCollapsed ? '1' : '0'); } catch {}
    const panel = respPanelRef.current;
    if (panel) { if (respCollapsed) panel.collapse(); else panel.expand(); }
  }, [respCollapsed]);

  const pendingTab = tabs.find(t => t.id === pendingCloseId);

  const startRename = (tabId: string) => {
    renameCancelRef.current = false;
    renameStartedRef.current = Date.now();
    setEditingId(tabId);
  };

  const commitRename = (tabId: string) => {
    const t = tabs.find(x => x.id === tabId);
    const name = (renameRef.current?.value ?? '').trim();
    setEditingId(null);
    if (renameCancelRef.current) return;
    if (!t || !name || name === t.request.name) return;
    if (t.requestId) {
      useCollections.getState().updateRequest(t.requestId, { name }).catch(() => {});
      updateTab(tabId, { request: { ...t.request, name } });
    } else {
      updateTab(tabId, { request: { ...t.request, name }, dirty: true });
    }
  };

  const duplicateTab = async (t: any) => {
    if (t.requestId) {
      const c = await useCollections.getState().duplicateRequest(t.requestId);
      if (c) { message.success('Duplicada'); useTabs.getState().openSaved(c.id, c); }
    } else {
      const copy = { ...JSON.parse(JSON.stringify(t.request)), id: uid(), name: t.request.name + ' copia' };
      useTabs.getState().openNew(copy);
    }
  };

  const deleteSavedTab = async (t: any) => {
    if (!t.requestId) return;
    await useCollections.getState().deleteRequest(t.requestId);
    useTabs.getState().close(t.id);
    message.success('Eliminada');
  };

  const tabMenuItems = (t: any) => {
    const items: any[] = [
      { key: 'rename', icon: <Pencil size={13} />, label: 'Renombrar', onClick: () => startRename(t.id) },
      { key: 'duplicate', icon: <Copy size={13} />, label: 'Duplicar', onClick: () => duplicateTab(t) },
      { type: 'divider' },
      { key: 'close', icon: <X size={13} />, label: 'Cerrar pestaña', onClick: () => requestClose(t.id) },
    ];
    if (t.requestId) items.push({ key: 'delete', icon: <Trash2 size={13} />, label: 'Eliminar petición', danger: true, onClick: () => deleteSavedTab(t) });
    return items;
  };

  const tabItems = tabs.map(t => ({
    key: t.id,
    label: (
      <Dropdown menu={{ items: tabMenuItems(t) }} trigger={['contextMenu']}>
      <span
        style={{ display: 'flex', alignItems: 'center', gap: 7 }}
        title="Doble clic para renombrar"
        onDoubleClick={e => { e.stopPropagation(); startRename(t.id); }}
      >
        <span style={{ color: methodColor(t.request.method), background: methodColor(t.request.method) + '22', border: `1px solid ${methodColor(t.request.method)}44`, fontWeight: 700, fontSize: 10, padding: '1px 6px', borderRadius: 6, letterSpacing: 0.3, lineHeight: '14px' }}>{t.request.method}</span>
        {editingId === t.id ? (
          <input
            ref={renameRef}
            defaultValue={t.request.name}
            autoFocus
            onFocus={e => e.currentTarget.select()}
            onClick={e => e.stopPropagation()}
            onMouseDown={e => e.stopPropagation()}
            onDoubleClick={e => e.stopPropagation()}
            onBlur={() => {
              if (Date.now() - renameStartedRef.current < 150) { renameRef.current?.focus(); return; }
              commitRename(t.id);
            }}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
              if (e.key === 'Escape') { renameCancelRef.current = true; (e.target as HTMLInputElement).blur(); }
            }}
            style={{ width: 150, fontSize: 12, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--rb-primary)', outline: 'none', background: 'transparent', color: 'inherit' }}
          />
        ) : (
          <span className="restbox-tab-name">{t.request.name}</span>
        )}
        {t.dirty && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--rb-warning)', display: 'inline-block', flexShrink: 0 }} />}
        <span
          style={{ display: 'inline-flex', alignItems: 'center', marginLeft: 2, opacity: 0.55, cursor: 'pointer' }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '0.55'; }}
          onClick={(e) => { e.stopPropagation(); requestClose(t.id); }}
        >
          <X size={12} />
        </span>
      </span>
      </Dropdown>
    ),
  }));

  const activeTab = tabs.find(t => t.id === activeId);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ borderBottom: '1px solid rgba(128,128,128,0.25)', padding: '4px 6px 0' }}>
        <Tabs
          className="restbox-tabs"
          activeKey={activeId || undefined}
          onChange={setActive}
          items={tabItems}
          type="card"
          size="small"
        />
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {activeTab ? (
          <PanelGroup orientation="vertical" style={{ height: '100%' }}>
            <Panel defaultSize="55%" minSize="20%">
              <div style={{ height: '100%', overflow: 'auto', padding: 8 }}>
                <RequestEditor tabId={activeTab.id} respCollapsed={respCollapsed} onToggleResponse={() => setRespCollapsed(v => !v)} />
              </div>
            </Panel>
            <PanelResizeHandle className="resp-handle" style={{ height: 4, background: 'rgba(128,128,128,0.35)', cursor: 'row-resize' }} />
            <Panel panelRef={respPanelRef} collapsible collapsedSize={0} defaultSize="45%" minSize="15%"
              style={{ overflow: 'hidden', visibility: respCollapsed ? 'hidden' : 'visible' }}>
              <div style={{ height: '100%', overflow: 'auto', padding: 8 }}>
                <ResponseViewer tabId={activeTab.id} />
              </div>
            </Panel>
          </PanelGroup>
        ) : (
          <div style={{ height: '100%', color: 'var(--rb-text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
            <Box size={120} strokeWidth={1} style={{ opacity: 0.2 }} />
            <span>No hay ninguna pestaña abierta. Hacé clic en + para crear una.</span>
          </div>
        )}
      </div>
      <Modal
        title="Cambios sin guardar"
        open={!!pendingTab}
        onOk={confirmClose}
        onCancel={cancelClose}
        okText="Cerrar sin guardar"
        okButtonProps={{ danger: true }}
        cancelText="Cancelar"
      >
        <p>La petición <strong>{pendingTab?.request.name}</strong> tiene cambios sin guardar. ¿Cerrar de todas formas?</p>
      </Modal>
    </div>
  );
}
