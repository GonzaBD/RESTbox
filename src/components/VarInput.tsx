import { useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent, type SyntheticEvent } from 'react';
import { Input, theme } from 'antd';
import type { InputProps, InputRef } from 'antd';
import { useEnvironments } from '../stores/environments';
import { useCollections } from '../stores/collections';

interface VarOption { name: string; value: string; scope: string }

type Props = Omit<InputProps, 'value' | 'onChange'> & {
  value?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  collectionId?: string | null;
  style?: CSSProperties;
};

function useVariableOptions(collectionId?: string | null): VarOption[] {
  const environments = useEnvironments(s => s.environments);
  const activeId = useEnvironments(s => s.activeId);
  const globals = useEnvironments(s => s.globals);
  const collections = useCollections(s => s.collections);
  const activeCollectionId = useCollections(s => s.activeCollectionId);
  return useMemo(() => {
    const cid = collectionId ?? activeCollectionId;
    const env = environments.find(e => e.id === activeId)?.variables || [];
    const coll = collections.find(c => c.id === cid)?.variables || [];
    const seen = new Set<string>();
    const out: VarOption[] = [];
    const add = (list: any[], scope: string) => list.forEach(v => {
      if (!v?.key || v.enabled === false || seen.has(v.key)) return;
      seen.add(v.key);
      out.push({ name: v.key, value: String(v.value ?? ''), scope });
    });
    add(env, 'Entorno');
    add(coll, 'Colección');
    add(globals, 'Global');
    return out;
  }, [environments, activeId, globals, collections, activeCollectionId, collectionId]);
}

export default function VarInput({ value = '', onChange, collectionId, style, onKeyDown, onBlur, onFocus, onSelect, onKeyUp, onClick, onPressEnter, ...rest }: Props) {
  const { token } = theme.useToken();
  const inputRef = useRef<InputRef>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [start, setStart] = useState(0);
  const [index, setIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const options = useVariableOptions(collectionId);

  const q = query.toLowerCase();
  const matches = open
    ? options
        .filter(o => o.name.toLowerCase().includes(q))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
        .slice(0, 8)
    : [];
  const show = matches.length > 0;

  const varAtCursor = (() => {
    if (!focused || cursor === null || show) return null;
    const re = /\{\{\s*([^{}]*?)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(value))) {
      const s = m.index;
      const e = s + m[0].length;
      if (cursor >= s && cursor <= e) return m[1];
    }
    return null;
  })();
  const varOption = varAtCursor !== null ? options.find(o => o.name === varAtCursor) : undefined;

  const detect = (text: string, pos: number) => {
    const m = text.slice(0, pos).match(/\{\{([A-Za-z0-9_.\-]*)$/);
    if (m && !text.slice(pos).startsWith('}}')) {
      setOpen(true);
      setQuery(m[1]);
      setStart(pos - m[1].length);
      setIndex(0);
    } else {
      setOpen(false);
    }
  };

  const syncCursor = (e: SyntheticEvent<HTMLInputElement>) => {
    setCursor(e.currentTarget.selectionStart);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange?.(e);
    const pos = e.target.selectionStart ?? e.target.value.length;
    setCursor(pos);
    detect(e.target.value, pos);
  };

  const pick = (name: string) => {
    const el = inputRef.current?.input;
    if (!el) return;
    const pos0 = el.selectionStart ?? value.length;
    const after = value.slice(pos0);
    const tail = after.startsWith('}}') ? after.slice(2) : after;
    const before = value.slice(0, start);
    const next = before + name + '}}' + tail;
    const pos = before.length + name.length + 2;
    onChange?.({ target: { value: next } } as ChangeEvent<HTMLInputElement>);
    setOpen(false);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (show) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => (i + 1) % matches.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => (i - 1 + matches.length) % matches.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[index].name); return; }
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
    }
    onKeyDown?.(e);
  };

  const popoverStyle: CSSProperties = {
    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1100, marginTop: 2, padding: 4,
    background: token.colorBgElevated, border: `1px solid ${token.colorBorderSecondary}`,
    borderRadius: token.borderRadius, boxShadow: token.boxShadowSecondary, maxHeight: 240, overflowY: 'auto',
  };

  return (
    <div style={{ position: 'relative', ...style }}>
      <Input
        {...rest}
        ref={inputRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onKeyUp={e => { syncCursor(e); onKeyUp?.(e); }}
        onClick={e => { syncCursor(e); onClick?.(e); }}
        onSelect={e => { syncCursor(e); onSelect?.(e); }}
        onFocus={e => { setFocused(true); syncCursor(e); onFocus?.(e); }}
        onPressEnter={e => { if (!show) onPressEnter?.(e); }}
        onBlur={e => { setFocused(false); setOpen(false); onBlur?.(e); }}
        style={{ width: '100%', height: '100%' }}
      />
      {show && (
        <div style={popoverStyle}>
          {matches.map((o, i) => (
            <div
              key={o.name}
              onMouseDown={e => { e.preventDefault(); pick(o.name); }}
              onMouseEnter={() => setIndex(i)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderRadius: token.borderRadiusSM,
                cursor: 'pointer', fontSize: 12, color: token.colorText,
                background: i === index ? token.controlItemBgActive : 'transparent',
              }}
            >
              <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{o.name}</span>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: token.colorTextSecondary }}>{o.value}</span>
              <span style={{ fontSize: 11, color: token.colorTextTertiary }}>{o.scope}</span>
            </div>
          ))}
        </div>
      )}
      {!show && varAtCursor !== null && (
        <div style={{ ...popoverStyle, padding: '6px 10px', fontSize: 12, color: token.colorText, maxHeight: 'none' }}>
          <span style={{ fontFamily: 'monospace', fontWeight: 600, marginRight: 8 }}>{varAtCursor || '(sin nombre)'}</span>
          {varOption
            ? <span style={{ wordBreak: 'break-all', color: varOption.value ? token.colorText : token.colorTextSecondary, fontStyle: varOption.value ? 'normal' : 'italic' }}>{varOption.value || 'vacío'}</span>
            : <span style={{ color: token.colorWarning, fontStyle: 'italic' }}>No definida</span>}
          {varOption && <span style={{ marginLeft: 8, fontSize: 11, color: token.colorTextTertiary }}>{varOption.scope}</span>}
        </div>
      )}
    </div>
  );
}
