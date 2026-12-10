import { useState } from 'react';
import { Modal, Form, Input, Button, Select, Space, message, Divider } from 'antd';
import { useSettings } from '../stores/settings';

export default function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useSettings();
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [theme, setTheme] = useState(settings.theme);

  const save = async () => {
    await settings.setServerUrl(serverUrl);
    settings.setTheme(theme as any);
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
      <Divider titlePlacement="start" plain>Actualizaciones</Divider>
      <Space>
        <Button onClick={() => {
          const api = (window as any)?.api?.updater;
          if (api?.checkForUpdates) {
            api.checkForUpdates();
            message.info('Buscando actualizaciones...');
          } else {
            message.warning('Actualizador no disponible en modo desarrollo');
          }
        }}>Buscar actualización</Button>
      </Space>
      <div style={{ marginTop: 12, fontSize: 11, color: '#888', textAlign: 'center' }}>Restbox v0.0.25</div>
    </Modal>
  );
}