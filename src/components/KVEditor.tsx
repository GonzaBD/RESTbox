import { useState, type ReactNode } from 'react';
import { Table, Input, Checkbox, Button, theme } from 'antd';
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
  keySuggestions?: string[];
  collectionId?: string | null;
  addLabel?: string;
  footerExtra?: ReactNode;
}

function SuggestInput({ value, onChange, options, placeholder, size }: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  size?: 'small' | 'middle' | 'large';
}) {
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const q = (value || '').toLowerCase();
  const matches = (open ? options.filter(o => o !== value && o.toLowerCase().includes(q)) : [])
    .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
    .slice(0, 8);
  return (
    <div style={{ position: 'relative' }}>
      <Input
        size={size}
        value={value}
        placeholder={placeholder}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {matches.length > 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1100, marginTop: 2, padding: 4,
          background: token.colorBgElevated, border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadius, boxShadow: token.boxShadowSecondary, maxHeight: 220, overflowY: 'auto',
        }}>
          {matches.map(o => (
            <div
              key={o}
              onMouseDown={e => { e.preventDefault(); onChange(o); setOpen(false); }}
              style={{ padding: '4px 8px', borderRadius: token.borderRadiusSM, cursor: 'pointer', fontSize: 12, color: token.colorText, fontFamily: 'monospace' }}
              onMouseEnter={e => { e.currentTarget.style.background = token.controlItemBgActive; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
            >{o}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function KVEditor({ rows, onChange, keyPlaceholder='Key', valuePlaceholder='Value', showDescription=false, showType=false, typeOptions, keySuggestions, collectionId, addLabel='Agregar', footerExtra }: Props) {
  const update = (id: string, patch: any) => onChange(rows.map(r => r.id === id ? { ...r, ...patch } : r));
  const remove = (id: string) => onChange(rows.filter(r => r.id !== id));
  const add = () => onChange([...rows, { id: uid(), key: '', value: '', enabled: true, description: '', type: 'text' }]);

  const valueSuggestionsFor = (r: any): string[] | undefined => {
    if (!keySuggestions) return undefined;
    const k = (r.key || '').toLowerCase();
    if (k === 'content-type') return ['application/json', 'application/xml', 'text/plain', 'text/html', 'application/x-www-form-urlencoded', 'multipart/form-data'];
    if (k === 'accept') return ['application/json', 'text/plain', '*/*'];
    if (k === 'authorization') return ['Bearer {{token}}', 'Bearer '];
    return undefined;
  };

  const columns: any[] = [
    { title: '', dataIndex: 'enabled', width: 40, render: (_: any, r: any) => <Checkbox checked={r.enabled} onChange={e => update(r.id, { enabled: e.target.checked })} /> },
    { title: 'Key', dataIndex: 'key', render: (_: any, r: any) => keySuggestions
      ? <SuggestInput size="small" value={r.key} placeholder={keyPlaceholder} options={keySuggestions} onChange={v => update(r.id, { key: v })} />
      : <VarInput size="small" style={{ height: 32 }} value={r.key} placeholder={keyPlaceholder} collectionId={collectionId} onChange={e => update(r.id, { key: e.target.value })} /> },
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
    : <VarInput size="small" style={{ height: 32 }} value={r.value} placeholder={valuePlaceholder} collectionId={collectionId} suggestions={valueSuggestionsFor(r)} onChange={e => update(r.id, { value: e.target.value })} /> });
  if (showDescription) {
    columns.push({ title: 'Description', dataIndex: 'description', render: (_: any, r: any) => <Input size="small" value={r.description} onChange={e => update(r.id, { description: e.target.value })} /> });
  }
  columns.push({ title: '', width: 40, render: (_: any, r: any) => <Button size="small" danger icon={<Trash2 size={14} />} onClick={() => remove(r.id)} /> });

  const addButton = <Button size="small" icon={<Plus size={14} />} onClick={add}>{addLabel}</Button>;

  return (
    <div className="rb-kv-table">
      <Table
        size="small"
        pagination={false}
        locale={{
          emptyText: (
            <div style={{ padding: '10px 0', display: 'flex', justifyContent: 'center' }}>
              {addButton}
            </div>
          ),
        }}
        dataSource={rows}
        columns={columns}
        rowKey="id"
        footer={rows.length ? () => (
          <div style={{ display: 'flex', justifyContent: 'center' }}>{addButton}</div>
        ) : undefined}
      />
      {footerExtra && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginTop: 8 }}>
          {footerExtra}
        </div>
      )}
    </div>
  );
}
