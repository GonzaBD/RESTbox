import { useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent, type SyntheticEvent } from 'react';
import { Button, Input, message, theme } from 'antd';
import type { InputProps, InputRef } from 'antd';
import { Pencil } from 'lucide-react';
import { useEnvironments } from '../stores/environments';
import { useCollections } from '../stores/collections';
import { uid } from '../utils/id';
import type { KV } from '../types/models';

interface VarOption { name: string; value: string; scope: string }

type Props = Omit<InputProps, 'value' | 'onChange'> & {
  value?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  collectionId?: string | null;
  suggestions?: string[];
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

export default function VarInput({ value = '', onChange, collectionId, suggestions, style, onKeyDown, onBlur, onFocus, onSelect, onKeyUp, onClick, onPressEnter, ...rest }: Props) {
  const { token } = theme.useToken();
  const inputRef = useRef<InputRef>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [start, setStart] = useState(0);
  const [index, setIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const options = useVariableOptions(collectionId);
  const environments = useEnvironments(s => s.environments);
  const activeId = useEnvironments(s => s.activeId);
  const globals = useEnvironments(s => s.globals);
  const collections = useCollections(s => s.collections);
  const activeCollectionId = useCollections(s => s.activeCollectionId);
  const resolvedCollectionId = collectionId ?? activeCollectionId;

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

  const findScope = (name: string): string | null => {
    const envVars = environments.find(e => e.id === activeId)?.variables || [];
    if (envVars.some(v => v.enabled !== false && v.key === name)) return 'Entorno';
    const collVars = collections.find(c => c.id === resolvedCollectionId)?.variables || [];
    if (collVars.some(v => v.enabled !== false && v.key === name)) return 'Colección';
    if (globals.some(v => v.enabled !== false && v.key === name)) return 'Global';
    return null;
  };
  const displayName = editingName ?? varAtCursor;
  const foundScope = displayName ? findScope(displayName) : null;
  const editScope = foundScope ?? (activeId ? 'Entorno' : 'Global');
  const showInfo = !show && (varAtCursor !== null || editingName !== null);
  const staticMatches = suggestions?.length && suggestOpen && !open
    ? suggestions
        .filter(o => o !== value && o.toLowerCase().includes(value.toLowerCase()))
        .sort((a, b) => Number(!a.toLowerCase().startsWith(value.toLowerCase())) - Number(!b.toLowerCase().startsWith(value.toLowerCase())))
        .slice(0, 8)
    : [];
  const showStatic = staticMatches.length > 0 && !show && !showInfo && editingName === null;

  const upsertVar = (vars: KV[], name: string, val: string): KV[] => {
    const idx = vars.findIndex(v => v.enabled !== false && v.key === name);
    if (idx >= 0) {
      const next = [...vars];
      next[idx] = { ...next[idx], value: val };
      return next;
    }
    return [...vars, { id: uid(), key: name, value: val, enabled: true }];
  };

  const refocusOuter = () => {
    const el = inputRef.current?.input;
    if (!el) return;
    const pos = cursor ?? el.value.length;
    requestAnimationFrame(() => {
      el.focus();
      try { el.setSelectionRange(pos, pos); } catch { /* noop */ }
      setCursor(pos);
    });
  };

  const startEdit = (name: string, val: string) => {
    if (!name.trim()) return;
    setEditingName(name);
    setDraft(val);
    setOpen(false);
  };

  const cancelEdit = () => {
    setEditingName(null);
    refocusOuter();
  };

  const saveEdit = async () => {
    if (!editingName?.trim()) return;
    const name = editingName.trim();
    const scope = findScope(name) ?? (activeId ? 'Entorno' : 'Global');
    try {
      if (scope === 'Entorno' && activeId) {
        const env = environments.find(e => e.id === activeId);
        await useEnvironments.getState().updateVars(activeId, upsertVar(env?.variables || [], name, draft));
      } else if (scope === 'Colección' && resolvedCollectionId) {
        const coll = collections.find(c => c.id === resolvedCollectionId);
        await useCollections.getState().updateCollection(resolvedCollectionId, { variables: upsertVar(coll?.variables || [], name, draft) });
      } else {
        await useEnvironments.getState().setGlobals(upsertVar(globals, name, draft));
      }
      message.success(`{{${name}}} guardada en ${scope}`);
      setEditingName(null);
      refocusOuter();
    } catch (e: any) {
      message.error('No se pudo guardar la variable: ' + (e?.message || 'error'));
    }
  };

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
    setSuggestOpen(true);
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

  const pickSuggestion = (option: string) => {
    onChange?.({ target: { value: option } } as ChangeEvent<HTMLInputElement>);
    setSuggestOpen(false);
    requestAnimationFrame(() => {
      const el = inputRef.current?.input;
      if (!el) return;
      el.focus();
      try { el.setSelectionRange(option.length, option.length); } catch { /* noop */ }
      setCursor(option.length);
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
        onFocus={e => { setFocused(true); setSuggestOpen(true); syncCursor(e); onFocus?.(e); }}
        onPressEnter={e => { if (!show) onPressEnter?.(e); }}
        onBlur={e => { setFocused(false); setOpen(false); setSuggestOpen(false); onBlur?.(e); }}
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
              <button
                type="button"
                title="Editar valor"
                onMouseDown={e => { e.preventDefault(); e.stopPropagation(); startEdit(o.name, o.value); }}
                onClick={e => e.stopPropagation()}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: token.colorTextTertiary, display: 'flex', alignItems: 'center', padding: 2, flexShrink: 0 }}
              >
                <Pencil size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      {showStatic && (
        <div style={popoverStyle}>
          {staticMatches.map(o => (
            <div
              key={o}
              onMouseDown={e => { e.preventDefault(); pickSuggestion(o); }}
              onMouseEnter={e => { e.currentTarget.style.background = token.controlItemBgActive; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              style={{ padding: '4px 8px', borderRadius: token.borderRadiusSM, cursor: 'pointer', fontSize: 12, color: token.colorText, fontFamily: 'monospace' }}
            >{o}</div>
          ))}
        </div>
      )}
      {showInfo && editingName === null && (
        <div style={{ ...popoverStyle, padding: '8px 10px', fontSize: 12, color: token.colorText, maxHeight: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{displayName || '(sin nombre)'}</span>
            {varOption
              ? <span style={{ wordBreak: 'break-all', color: varOption.value ? token.colorText : token.colorTextSecondary, fontStyle: varOption.value ? 'normal' : 'italic' }}>{varOption.value || 'vacío'}</span>
              : <span style={{ color: token.colorWarning, fontStyle: 'italic' }}>No definida</span>}
            {varOption && <span style={{ fontSize: 11, color: token.colorTextTertiary }}>{varOption.scope}</span>}
            <Button
              size="small"
              type="link"
              disabled={!displayName?.trim()}
              icon={<Pencil size={12} />}
              onMouseDown={e => e.preventDefault()}
              onClick={() => startEdit(displayName!, varOption?.value ?? '')}
              style={{ marginLeft: 'auto', padding: '0 4px', height: 22 }}
            >
              {varOption ? 'Editar' : 'Crear'}
            </Button>
          </div>
          {!varOption && displayName?.trim() && (
            <div style={{ marginTop: 4, fontSize: 11, color: token.colorTextTertiary }}>
              Se creará en {editScope} y quedará disponible para todos los que usen {editScope === 'Entorno' ? 'ese entorno' : editScope === 'Colección' ? 'esa colección' : 'el workspace'}.
            </div>
          )}
        </div>
      )}
      {showInfo && editingName !== null && (
        <div
          style={{ ...popoverStyle, padding: 10, maxHeight: 'none', minWidth: 260 }}
          onMouseDown={e => e.stopPropagation()}
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEditingName(null); }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: 12 }}>{`{{${displayName}}}`}</span>
            <span style={{ fontSize: 11, color: token.colorTextTertiary }}>{foundScope ? editScope : `${editScope} · nueva`}</span>
          </div>
          <Input
            autoFocus
            size="small"
            value={draft}
            placeholder={`Valor para ${displayName}`}
            onChange={e => setDraft(e.target.value)}
            onPressEnter={() => { void saveEdit(); }}
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); cancelEdit(); } }}
            style={{ marginTop: 8 }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <Button size="small" type="primary" onMouseDown={e => e.preventDefault()} onClick={() => { void saveEdit(); }}>Guardar</Button>
            <Button size="small" onMouseDown={e => e.preventDefault()} onClick={cancelEdit}>Cancelar</Button>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: token.colorTextTertiary }}>Enter para guardar</span>
          </div>
          <div style={{ marginTop: 6, fontSize: 11, color: token.colorTextTertiary }}>
            Se actualiza la definición compartida: todos los usos de este nombre ven el nuevo valor.
          </div>
        </div>
      )}
    </div>
  );
}
