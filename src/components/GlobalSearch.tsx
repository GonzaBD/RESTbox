import { useMemo, useState, type CSSProperties } from 'react';
import { Input, theme } from 'antd';
import { Search, FolderOpen, Folder as FolderIcon, File, Variable, Library } from 'lucide-react';
import { useCollections } from '../stores/collections';
import { useEnvironments } from '../stores/environments';
import { useTabs } from '../stores/tabs';

type Result =
  | { kind: 'coll'; id: string; label: string; detail: string; run: () => void }
  | { kind: 'folder'; id: string; label: string; detail: string; run: () => void }
  | { kind: 'req'; id: string; label: string; detail: string; method: string; run: () => void }
  | { kind: 'env'; id: string; label: string; detail: string; run: () => void };

const GROUPS: { kind: Result['kind']; title: string }[] = [
  { kind: 'coll', title: 'Colecciones' },
  { kind: 'folder', title: 'Carpetas' },
  { kind: 'req', title: 'Peticiones' },
  { kind: 'env', title: 'Entornos' },
];

const LIMIT = 8;

export default function GlobalSearch({ style }: { style?: CSSProperties }) {
  const { token } = theme.useToken();
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const collections = useCollections(s => s.collections);
  const folders = useCollections(s => s.folders);
  const requests = useCollections(s => s.requests);
  const environments = useEnvironments(s => s.environments);
  const openSaved = useTabs(s => s.openSaved);

  const results = useMemo<Result[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const has = (...xs: (string | undefined)[]) => xs.some(x => (x || '').toLowerCase().includes(s));
    const collName = (id?: string) => collections.find(c => c.id === id)?.name || '';
    const out: Result[] = [];
    collections.filter(c => has(c.name)).forEach(c => out.push({
      kind: 'coll', id: c.id, label: c.name, detail: '',
      run: () => { const st = useCollections.getState(); st.setActiveCollection(c.id); st.setReveal('coll:' + c.id); },
    }));
    folders.filter(f => has(f.name)).forEach(f => out.push({
      kind: 'folder', id: f.id, label: f.name, detail: collName(f.collectionId),
      run: () => { const st = useCollections.getState(); st.setActiveCollection(f.collectionId); st.setReveal('folder:' + f.id); },
    }));
    requests.filter(r => has(r.name, r.url)).forEach(r => out.push({
      kind: 'req', id: r.id, label: r.name, detail: [collName(r.collectionId), r.url].filter(Boolean).join(' · '), method: r.method,
      run: () => { const st = useCollections.getState(); if (r.collectionId) st.setActiveCollection(r.collectionId); st.setReveal('req:' + r.id); openSaved(r.id, r); },
    }));
    environments.filter(e => has(e.name)).forEach(e => out.push({
      kind: 'env', id: e.id, label: e.name, detail: `${e.variables?.length || 0} variable(s)`,
      run: () => useEnvironments.getState().setActive(e.id),
    }));
    return out;
  }, [q, collections, folders, requests, environments, openSaved]);

  const open = focused && q.trim().length > 0;
  const pick = (r: Result) => { r.run(); setQ(''); };
  const icon = (k: Result['kind']) => k === 'coll' ? <Library size={13} /> : k === 'folder' ? <FolderIcon size={13} /> : k === 'req' ? <File size={13} /> : <Variable size={13} />;

  return (
    <div style={{ position: 'relative', width: 260, ...style }}>
      <Input
        style={{ height: 36 }}
        styles={{ input: { fontSize: 14 } }}
        prefix={<Search size={15} />}
        placeholder="Buscar colecciones, peticiones, entornos..."
        allowClear
        value={q}
        onChange={e => setQ(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressEnter={() => { if (results[0]) pick(results[0]); }}
        onKeyDown={e => { if (e.key === 'Escape') setQ(''); }}
      />
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1100, marginTop: 4, padding: 4,
          background: token.colorBgElevated, border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadius, boxShadow: token.boxShadowSecondary, maxHeight: 420, overflowY: 'auto',
        }}>
          {results.length === 0 && (
            <div style={{ padding: '8px 10px', fontSize: 12, color: token.colorTextSecondary }}>Sin coincidencias</div>
          )}
          {GROUPS.map(g => {
            const items = results.filter(r => r.kind === g.kind);
            if (!items.length) return null;
            return (
              <div key={g.kind}>
                <div style={{ padding: '4px 8px', fontSize: 11, color: token.colorTextTertiary, textTransform: 'uppercase' }}>{g.title} ({items.length})</div>
                {items.slice(0, LIMIT).map(r => (
                  <div
                    key={r.kind + r.id}
                    onMouseDown={e => { e.preventDefault(); pick(r); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderRadius: token.borderRadiusSM, cursor: 'pointer', fontSize: 12, color: token.colorText, minWidth: 0 }}
                    onMouseEnter={e => { e.currentTarget.style.background = token.controlItemBgActive; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <span style={{ color: token.colorTextSecondary, display: 'flex' }}>{r.kind === 'folder' ? <FolderOpen size={13} /> : icon(r.kind)}</span>
                    {r.kind === 'req' && <span style={{ fontWeight: 600, fontSize: 11, color: token.colorPrimary, minWidth: 40 }}>{r.method}</span>}
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
                    {r.detail && <span style={{ marginLeft: 'auto', paddingLeft: 8, color: token.colorTextTertiary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 180 }}>{r.detail}</span>}
                  </div>
                ))}
                {items.length > LIMIT && (
                  <div style={{ padding: '2px 8px', fontSize: 11, color: token.colorTextTertiary }}>+{items.length - LIMIT} más, escribí más para acotar</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
