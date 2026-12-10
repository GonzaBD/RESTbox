import { useState } from 'react';
import { Modal, Form, Input, Button, Select, Space, message, Divider, Switch } from 'antd';
import { useSettings } from '../stores/settings';

export default function Settings({ open, onClose, onCheckUpdates }: { open: boolean; onClose: () => void; onCheckUpdates?: () => void }) {
  const settings = useSettings();
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [theme, setTheme] = useState(settings.theme);
  const [verifySSL, setVerifySSL] = useState(settings.verifySSL !== false);

  const save = async () => {
    await settings.setServerUrl(serverUrl);
    settings.setTheme(theme as any);
    settings.setVerifySSL(verifySSL);
    message.success('Configuración guardada');
    onClose();
  };

  return (
    <Modal title="Configuración" open={open} onCancel={onClose} onOk={save} okText="Guardar">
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
      <Divider titlePlacement="start" plain>Seguridad</Divider>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span>Verificar certificados SSL</span>
        <Switch checked={verifySSL} onChange={setVerifySSL} />
      </div>
      <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>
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
      <div style={{ marginTop: 12, fontSize: 11, color: '#888', textAlign: 'center' }}>Restbox v0.0.27</div>
    </Modal>
  );
}