import { useState, type KeyboardEvent } from 'react';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import { Tabs, Button, Modal, Input } from 'antd';
import { Plus, X, Box } from 'lucide-react';
import { useTabs } from '../stores/tabs';
import { useCollections } from '../stores/collections';
import RequestEditor from './RequestEditor';
import ResponseViewer from './ResponseViewer';

const methodColor = (m: string) => {
  const u = (m || '').toUpperCase();
  if (u === 'GET') return '#52c41a';
  if (u === 'POST') return '#faad14';
  if (u === 'PUT') return '#1890ff';
  if (u === 'PATCH') return '#722ed1';
  if (u === 'DELETE') return '#ff4d4f';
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
  const openNew = useTabs(s => s.openNew);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const pendingTab = tabs.find(t => t.id === pendingCloseId);

  const startRename = (tabId: string, name: string) => {
    setEditingId(tabId);
    setDraft(name);
  };

  const commitRename = (tabId: string) => {
    const t = tabs.find(x => x.id === tabId);
    const name = draft.trim();
    setEditingId(null);
    if (!t || !name || name === t.request.name) return;
    if (t.requestId) {
      useCollections.getState().updateRequest(t.requestId, { name }).catch(() => {});
      updateTab(tabId, { request: { ...t.request, name } });
    } else {
      updateTab(tabId, { request: { ...t.request, name }, dirty: true });
    }
  };

  const onDraftKey = (e: KeyboardEvent<HTMLInputElement>, tabId: string) => {
    if (e.key === 'Enter') commitRename(tabId);
    if (e.key === 'Escape') setEditingId(null);
    e.stopPropagation();
  };

  const tabItems = tabs.map(t => ({
    key: t.id,
    label: (
      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        <span style={{ color: methodColor(t.request.method), background: methodColor(t.request.method) + '22', border: `1px solid ${methodColor(t.request.method)}44`, fontWeight: 700, fontSize: 10, padding: '1px 6px', borderRadius: 6, letterSpacing: 0.3, lineHeight: '14px' }}>{t.request.method}</span>
        {editingId === t.id ? (
          <Input
            size="small"
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onClick={e => e.stopPropagation()}
            onBlur={() => commitRename(t.id)}
            onKeyDown={e => onDraftKey(e, t.id)}
            style={{ width: 140 }}
          />
        ) : (
          <span
            className="restbox-tab-name"
            title="Doble clic para renombrar"
            onDoubleClick={e => { e.stopPropagation(); startRename(t.id, t.request.name); }}
          >{t.request.name}</span>
        )}
        {t.dirty && <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#faad14', display: 'inline-block', flexShrink: 0 }} />}
        <span
          style={{ display: 'inline-flex', alignItems: 'center', marginLeft: 2, opacity: 0.55, cursor: 'pointer' }}
          onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '0.55'; }}
          onClick={(e) => { e.stopPropagation(); requestClose(t.id); }}
        >
          <X size={12} />
        </span>
      </span>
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
          tabBarExtraContent={{ right: <Button icon={<Plus size={13} />} size="small" onClick={() => openNew()} style={{ margin: '0 2px 0 10px', padding: '4px 12px', borderRadius: 8, fontWeight: 500, boxShadow: 'none' }}>Nueva petición</Button> }}
        />
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {activeTab ? (
          <PanelGroup orientation="vertical" style={{ height: '100%' }}>
            <Panel defaultSize="55%" minSize="20%">
              <div style={{ height: '100%', overflow: 'auto', padding: 8 }}>
                <RequestEditor tabId={activeTab.id} />
              </div>
            </Panel>
            <PanelResizeHandle className="resp-handle" style={{ height: 4, background: 'rgba(128,128,128,0.35)', cursor: 'row-resize' }} />
            <Panel defaultSize="45%" minSize="15%">
              <div style={{ height: '100%', overflow: 'auto', padding: 8 }}>
                <ResponseViewer tabId={activeTab.id} />
              </div>
            </Panel>
          </PanelGroup>
        ) : (
          <div style={{ height: '100%', color: '#888', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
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
