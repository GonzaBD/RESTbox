import { useState } from 'react';
import { Modal, Form, Input, Button, Select, Space, message } from 'antd';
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
      <Form layout="vertical">
        <Form.Item label="Tema">
          <Select value={theme} onChange={setTheme} options={[{ value: 'dark', label: 'Oscuro' }, { value: 'light', label: 'Claro' }]} />
        </Form.Item>
        <Form.Item label="URL del servidor (backend)">
          <Input value={serverUrl} onChange={e => setServerUrl(e.target.value)} placeholder="http://localhost:3000" />
        </Form.Item>
      </Form>
      <Space>
        <Button onClick={() => { settings.setServerUrl(serverUrl); message.success('URL del servidor guardada'); }}>Guardar URL</Button>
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
      <div style={{ marginTop: 12, fontSize: 11, color: '#888', textAlign: 'center' }}>Restbox v0.0.13</div>
    </Modal>
  );
}