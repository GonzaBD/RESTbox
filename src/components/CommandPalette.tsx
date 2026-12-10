import { useState, useEffect, useMemo } from 'react';
import { Modal, Input, List, Typography } from 'antd';
import { Search } from 'lucide-react';

export interface Command {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

export default function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return commands.filter(c => c.label.toLowerCase().includes(s));
  }, [q, commands]);

  return (
    <Modal open={open} onCancel={onClose} footer={null} title={null} width={520} closable={false}>
      <Input
        autoFocus
        size="large"
        prefix={<Search size={16} />}
        placeholder="Type a command..."
        value={q}
        onChange={e => setQ(e.target.value)}
        onPressEnter={() => { if (filtered[0]) { filtered[0].run(); onClose(); } }}
      />
      <List
        style={{ maxHeight: 320, overflow: 'auto', marginTop: 8 }}
        locale={{ emptyText: 'Sin coincidencias' }}
        dataSource={filtered}
        renderItem={(c) => (
          <List.Item
            style={{ cursor: 'pointer', padding: '6px 8px' }}
            onClick={() => { c.run(); onClose(); }}
          >
            <Typography.Text>{c.label}</Typography.Text>
            {c.shortcut && <Typography.Text type="secondary" style={{ marginLeft: 'auto', fontSize: 11 }}>{c.shortcut}</Typography.Text>}
          </List.Item>
        )}
      />
    </Modal>
  );
}