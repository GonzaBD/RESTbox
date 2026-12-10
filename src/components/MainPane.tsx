import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import { Tabs, Button } from 'antd';
import { Plus, X, Box } from 'lucide-react';
import { useTabs } from '../stores/tabs';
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
  const close = useTabs(s => s.close);
  const openNew = useTabs(s => s.openNew);

  const tabItems = tabs.map(t => ({
    key: t.id,
    label: (
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ color: methodColor(t.request.method), fontWeight: 600, fontSize: 11 }}>{t.request.method}</span>
        <span>{t.request.name}</span>
        {t.dirty && <span style={{ color: '#faad14' }}>•</span>}
        <X size={12} style={{ marginLeft: 4 }} onClick={(e) => { e.stopPropagation(); close(t.id); }} />
      </span>
    ),
  }));

  const activeTab = tabs.find(t => t.id === activeId);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ borderBottom: '1px solid #303030' }}>
        <Tabs
          activeKey={activeId || undefined}
          onChange={setActive}
          items={tabItems}
          type="card"
          size="small"
          tabBarExtraContent={{ left: <Button icon={<Plus size={14} />} size="small" onClick={() => openNew()} style={{ margin: '4px 12px 4px 8px' }}>Nueva petición</Button> }}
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
            <PanelResizeHandle style={{ height: 6, background: '#303030', cursor: 'row-resize' }} />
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
    </div>
  );
}