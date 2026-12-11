import { useState, useRef } from 'react';
import { Modal, Input, Button, Space, Tag } from 'antd';
import { Send } from 'lucide-react';

export default function WebSocketClient({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [url, setUrl] = useState('wss://echo.websocket.events');
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<{ dir: string; text: string; time: string }[]>([]);
  const [input, setInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  const connect = () => {
    try {
      const ws = new WebSocket(url);
      ws.onopen = () => { setConnected(true); setMessages(m => [...m, { dir: 'system', text: 'Connected', time: new Date().toLocaleTimeString() }]); };
      ws.onmessage = (ev) => { setMessages(m => [...m, { dir: 'in', text: String(ev.data), time: new Date().toLocaleTimeString() }]); };
      ws.onclose = () => { setConnected(false); setMessages(m => [...m, { dir: 'system', text: 'Disconnected', time: new Date().toLocaleTimeString() }]); };
      ws.onerror = () => { setMessages(m => [...m, { dir: 'system', text: 'Error', time: new Date().toLocaleTimeString() }]); };
      wsRef.current = ws;
    } catch (e: any) { setMessages(m => [...m, { dir: 'system', text: e.message, time: new Date().toLocaleTimeString() }]); }
  };
  const disconnect = () => { wsRef.current?.close(); wsRef.current = null; };
  const send = () => {
    if (!wsRef.current || wsRef.current.readyState !== 1) return;
    wsRef.current.send(input);
    setMessages(m => [...m, { dir: 'out', text: input, time: new Date().toLocaleTimeString() }]);
    setInput('');
  };

  return (
    <Modal title="Cliente WebSocket" open={open} onCancel={() => { disconnect(); onClose(); }} width={700} footer={null}>
      <Space style={{ marginBottom: 8, width: '100%' }}>
        <Input value={url} onChange={e => setUrl(e.target.value)} style={{ flex: 1 }} />
        {!connected ? <Button type="primary" onClick={connect}>Connect</Button> : <Button danger onClick={disconnect}>Disconnect</Button>}
      </Space>
      <div style={{ height: 300, overflow: 'auto', border: '1px solid #303030', padding: 8, marginBottom: 8 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ fontSize: 12, marginBottom: 2 }}>
            <Tag color={m.dir === 'in' ? 'green' : m.dir === 'out' ? 'blue' : 'default'}>{m.dir}</Tag>
            <span style={{ color: 'var(--rb-text-muted)', marginRight: 8 }}>{m.time}</span>
            {m.text}
          </div>
        ))}
      </div>
      <Space style={{ width: '100%' }}>
        <Input value={input} onChange={e => setInput(e.target.value)} onPressEnter={send} style={{ flex: 1 }} disabled={!connected} />
        <Button icon={<Send size={14} />} onClick={send} disabled={!connected}>Send</Button>
      </Space>
    </Modal>
  );
}