import { useState } from 'react';
import { Modal, Form, Input, InputNumber, Button, Select, Space, message, Divider, Switch, Tabs } from 'antd';
import { useSettings } from '../stores/settings';
import { useAuth } from '../stores/auth';
import UserManagement from './UserManagement';
import OrgManagement from './OrgManagement';

export default function Settings({ open, onClose, onCheckUpdates }: { open: boolean; onClose: () => void; onCheckUpdates?: () => void }) {
  const settings = useSettings();
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [theme, setTheme] = useState(settings.theme);
  const [verifySSL, setVerifySSL] = useState(settings.verifySSL !== false);
  const [timeoutSec, setTimeoutSec] = useState<number>(Math.round((settings.requestTimeout || 30000) / 1000));
  const [tab, setTab] = useState('general');
  const remote = useAuth(s => s.remote);
  const currentOrgRole = useAuth(s => s.currentOrgRole);
  const currentWorkspaceRole = useAuth(s => s.currentWorkspaceRole);
  const canManageUsers = !remote || currentOrgRole === 'admin' || currentOrgRole === 'owner' || currentWorkspaceRole === 'admin' || currentWorkspaceRole === 'owner';

  const save = async () => {
    await settings.setServerUrl(serverUrl);
    settings.setTheme(theme as any);
    settings.setVerifySSL(verifySSL);
    settings.setRequestTimeout(Math.round((timeoutSec && timeoutSec > 0 ? timeoutSec : 30) * 1000));
    message.success('Configuración guardada');
    onClose();
  };

  const onTabChange = async (key: string) => {
    setTab(key);
    if (key === 'orgs' && !useAuth.getState().remote) {
      let ok = await useAuth.getState().remoteLogin('admin', 'admin');
      if (!ok) {
        await useAuth.getState().remoteRegister('admin', 'admin', 'Admin');
        ok = await useAuth.getState().remoteLogin('admin', 'admin');
      }
      if (!ok) message.warning('Iniciá sesión en el servidor para gestionar organizaciones');
    }
  };

  const general = (
    <>
      <Divider titlePlacement="start" plain>Apariencia</Divider>
      <Form layout="vertical">
        <Form.Item label="Tema" style={{ marginBottom: 0 }}>
          <Select value={theme} onChange={setTheme} options={[{ value: 'dark', label: 'Oscuro' }, { value: 'light', label: 'Claro' }]} />
        </Form.Item>
      </Form>
      <Divider titlePlacement="start" plain>Servidor</Divider>
      <Form layout="vertical">
        <Form.Item label="URL del servidor (backend)" style={{ marginBottom: 8 }}>
          <Input value={serverUrl} onChange={e => setServerUrl(e.target.value)} placeholder="http://localhost:3000" />
        </Form.Item>
      </Form>
      <Button onClick={() => { settings.setServerUrl(serverUrl); message.success('URL del servidor guardada'); }}>Guardar URL</Button>
      <Divider titlePlacement="start" plain>Peticiones</Divider>
      <Form layout="vertical">
        <Form.Item
          label="Timeout de peticiones (segundos)"
          style={{ marginBottom: 4 }}
          extra="Tiempo máximo de espera por petición. Por defecto 30 s. Se aplica a todas las peticiones."
        >
          <InputNumber min={1} max={600} value={timeoutSec} onChange={v => setTimeoutSec(typeof v === 'number' ? v : 30)} style={{ width: 160 }} />
        </Form.Item>
      </Form>
      <Divider titlePlacement="start" plain>Seguridad</Divider>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span>Verificar certificados SSL</span>
        <Switch checked={verifySSL} onChange={setVerifySSL} />
      </div>
      <div style={{ fontSize: 12, color: 'var(--rb-text-muted)', marginBottom: 8 }}>
        Activo por defecto. Desactivalo solo para peticiones a localhost o entornos de desarrollo con certificados autofirmados.
      </div>
      <Divider titlePlacement="start" plain>Actualizaciones</Divider>
      <Space>
        <Button onClick={() => {
          if (onCheckUpdates) { onCheckUpdates(); return; }
          const api = (window as any)?.api?.updater;
          if (api?.checkForUpdates) {
            api.checkForUpdates();
            message.info('Buscando actualizaciones...');
          } else {
            message.warning('Actualizador no disponible en modo desarrollo');
          }
        }}>Buscar actualización</Button>
      </Space>
      <div style={{ marginTop: 12, fontSize: 11, color: 'var(--rb-text-muted)', textAlign: 'center' }}>Restbox v0.0.37</div>
    </>
  );

  const items = [
    { key: 'general', label: 'General', children: general },
    ...(canManageUsers ? [{ key: 'users', label: 'Usuarios', children: <UserManagement embedded open={open} onClose={onClose} /> }] : []),
    { key: 'orgs', label: 'Organizaciones', children: <OrgManagement embedded open={open} onClose={onClose} /> },
  ];

  return (
    <Modal
      title="Configuración"
      open={open}
      onCancel={onClose}
      width={880}
      onOk={tab === 'general' ? save : undefined}
      okText="Guardar"
      footer={tab === 'general' ? undefined : (
        <div style={{ textAlign: 'right' }}>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      )}
    >
      <Tabs activeKey={tab} onChange={onTabChange} items={items} />
    </Modal>
  );
}
