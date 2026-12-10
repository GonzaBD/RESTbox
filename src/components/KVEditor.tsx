import { Table, Input, Checkbox, Button } from 'antd';
import { Plus, Trash2 } from 'lucide-react';
import { uid } from '../utils/id';
import VarInput from './VarInput';

interface Props {
  rows: { id: string; key: string; value: string; enabled: boolean; description?: string; type?: string }[];
  onChange: (rows: any[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  showDescription?: boolean;
  showType?: boolean;
  typeOptions?: { label: string; value: string }[];
}

export default function KVEditor({ rows, onChange, keyPlaceholder='Key', valuePlaceholder='Value', showDescription=false, showType=false, typeOptions }: Props) {
  const update = (id: string, patch: any) => onChange(rows.map(r => r.id === id ? { ...r, ...patch } : r));
  const remove = (id: string) => onChange(rows.filter(r => r.id !== id));
  const add = () => onChange([...rows, { id: uid(), key: '', value: '', enabled: true, description: '', type: 'text' }]);

  const columns: any[] = [
    { title: '', dataIndex: 'enabled', width: 40, render: (_: any, r: any) => <Checkbox checked={r.enabled} onChange={e => update(r.id, { enabled: e.target.checked })} /> },
    { title: 'Key', dataIndex: 'key', render: (_: any, r: any) => <VarInput size="small" value={r.key} placeholder={keyPlaceholder} onChange={e => update(r.id, { key: e.target.value })} /> },
  ];
  if (showType) {
    columns.push({ title: 'Type', dataIndex: 'type', width: 90, render: (_: any, r: any) => (
      <select value={r.type} onChange={e => update(r.id, { type: e.target.value })} style={{ width: '100%' }}>
        {(typeOptions || [{label:'Text',value:'text'},{label:'File',value:'file'}]).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )});
  }
  columns.push({ title: 'Value', dataIndex: 'value', render: (_: any, r: any) => r.type === 'file'
    ? <Input size="small" value={r.value} placeholder="file path" readOnly addonAfter={<Button size="small" onClick={async () => {
        const p = await window.api.dialog.openFile({ properties: ['openFile'] });
        if (p && p[0]) update(r.id, { value: p[0], filePath: p[0] });
      }}>...</Button>} />
    : <VarInput size="small" value={r.value} placeholder={valuePlaceholder} onChange={e => update(r.id, { value: e.target.value })} />
  });
  if (showDescription) {
    columns.push({ title: 'Description', dataIndex: 'description', render: (_: any, r: any) => <Input size="small" value={r.description} onChange={e => update(r.id, { description: e.target.value })} /> });
  }
  columns.push({ title: '', width: 40, render: (_: any, r: any) => <Button size="small" danger icon={<Trash2 size={14} />} onClick={() => remove(r.id)} /> });

  return (
    <div>
      <Table size="small" pagination={false} locale={{ emptyText: 'Sin elementos, usá Agregar para sumar uno' }} dataSource={rows} columns={columns} rowKey="id" />
      <Button size="small" icon={<Plus size={14} />} onClick={add} style={{ marginTop: 8 }}>Agregar</Button>
    </div>
  );
}