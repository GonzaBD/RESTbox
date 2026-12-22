import { useState, useEffect } from 'react';
import { Input, Select, Button, Tabs, Space, message, Modal, Dropdown, Tooltip } from 'antd';
import VarInput from './VarInput';
import { Send, Save, Terminal, CodeXml, PanelBottomClose, PanelBottomOpen } from 'lucide-react';
import Editor from '@monaco-editor/react';
import { useTabs } from '../stores/tabs';
import { useCollections } from '../stores/collections';
import { useEnvironments } from '../stores/environments';
import { resolveRequest } from '../utils/variables';
import { parseCurl, requestToCurl } from '../services/importExport';
import { runScript } from '../services/scripting';
import { useSettings } from '../stores/settings';
import { defineLagoonThemes } from '../theme/monaco';
import { genCode } from '../services/codegen';
import KVEditor from './KVEditor';
import type { ApiRequest } from '../types/models';

const METHODS = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];
const methodColor = (m: string) => {
  const u = (m || '').toUpperCase();
  if (u === 'GET') return '#059669';
  if (u === 'POST') return '#D97706';
  if (u === 'PUT') return '#2563EB';
  if (u === 'PATCH') return '#7C5CD6';
  if (u === 'DELETE') return '#DC2626';
  return '#8c8c8c';
};

export default function RequestEditor({ tabId, respCollapsed, onToggleResponse }: { tabId: string; respCollapsed?: boolean; onToggleResponse?: () => void }) {
  const tab = useTabs(s => s.tabs.find(t => t.id === tabId));
  const updateRequest = useTabs(s => s.updateRequest);
  const setResponse = useTabs(s => s.setResponse);
  const updateTab = useTabs(s => s.updateTab);
  const monacoTheme = useSettings(s => (s.theme === 'dark' ? 'restbox-dark' : 'restbox-light'));
  const collections = useCollections(s => s.collections);
  const allFolders = useCollections(s => s.folders);
  const addRequest = useCollections(s => s.addRequest);
  const updateSaved = useCollections(s => s.updateRequest);
  // Petición viva del store: refleja movimientos hechos en el árbol (DnD, subcolecciones, sync remoto).
  const tabReqId = tab?.requestId;
  const savedLive = useCollections(s => (tabReqId ? s.requests.find(x => x.id === tabReqId) : undefined));

  const [sending, setSending] = useState(false);
  const [bodyType, setBodyType] = useState(tab?.request.body.type || 'none');
  const [authType, setAuthType] = useState(tab?.request.auth.type || 'none');
  const [saveModal, setSaveModal] = useState(false);
  const [curlOpen, setCurlOpen] = useState(false);
  const [curlText, setCurlText] = useState('');
  const [saveCollId, setSaveCollId] = useState<string | undefined>(undefined);
  const [saveFolderId, setSaveFolderId] = useState<string | undefined>(undefined);
  const [saveName, setSaveName] = useState('');
  const [saving, setSaving] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeLang, setCodeLang] = useState('curl');
  const [showAutoHeaders, setShowAutoHeaders] = useState(false);
  const [autoBuilt, setAutoBuilt] = useState<any>(null);

  useEffect(() => {
    if (tab) {
      setBodyType(tab.request.body.type || 'none');
      setAuthType(tab.request.auth.type || 'none');
    }
  }, [tab?.request.id]);

  useEffect(() => {
    if (!showAutoHeaders) { setAutoBuilt(null); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        if (!tab) return;
        const built = await window.api.request.build(tab.request);
        if (!cancelled) setAutoBuilt(built);
      } catch {}
    }, 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [tab, showAutoHeaders]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); handleSend(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (e.shiftKey) handleSaveAs(); else void quickSave(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [tab]);

  if (!tab) return null;
  const r = tab.request;

  const setField = (patch: Partial<ApiRequest>) => updateRequest(tabId, patch);

  const handleSend = async () => {
    setSending(true);
    try {
      const coll = r.collectionId ? useCollections.getState().collections.find(c => c.id === r.collectionId) : undefined;
      const envStore = useEnvironments.getState();
      // auto-activate first environment if none active
      if (!envStore.activeId && envStore.environments.length > 0) {
        envStore.setActive(envStore.environments[0].id);
      }
      const globals = envStore.globals;
      const environment = envStore.active()?.variables || [];
      const collection = coll?.variables || [];
      const workingReq = JSON.parse(JSON.stringify(r));
      const ctx: any = { globals, environment, collection, request: workingReq, tests: [], logs: [] };

      if (r.preScript && r.preScript.trim()) {
        const pre = runScript(r.preScript, ctx);
        if (pre.error) message.warning('Error en el pre-script: ' + pre.error);
      }

      const scope = { globals, environment, collection, local: [], temp: [] };
      const resolved = resolveRequest(workingReq, scope);
      // detect unresolved variables
      const unresolved = (resolved.url || '').match(/\{\{\s*[^}]+\s*\}\}/g);
      if (unresolved) {
        message.warning('Variables sin resolver: ' + unresolved.join(', ') + '. Activá un entorno que las contenga.');
      }
      console.log('Resolved URL:', resolved.url, 'activeEnv:', envStore.active()?.name);
      const cfg = useSettings.getState();
      const sslVerify = (r.config as any)?.verifySSL ?? cfg.verifySSL;
      // Timeout global de Ajustes (manda sobre cualquier timeout propio de la petición).
      const timeout = cfg.requestTimeout || 30000;
      const toSend = { ...resolved, config: { ...((resolved as any).config || {}), verifySSL: sslVerify, timeout } };
      const res = await window.api.http.send(toSend);
      if (res.status === 0 && /certificate/i.test(res.error || '')) {
        message.warning('Error de certificado SSL. Si trabajás contra localhost o un entorno de desarrollo, desactivá «Verificar certificados SSL» en Configuración.', 8);
      }
      ctx.response = res;
      if (r.postScript && r.postScript.trim()) {
        const post = runScript(r.postScript, ctx);
        if (post.error) message.warning('Error en el post-script: ' + post.error);
      }
      res.tests = ctx.tests;
      res.logs = ctx.logs;

      envStore.setGlobals(globals);
      const activeEnv = envStore.active();
      if (activeEnv) await envStore.updateVars(activeEnv.id, environment);
      if (coll) {
        try { await useCollections.getState().updateCollection(coll.id, { variables: collection }); }
        catch (e: any) {
          if (e?.status === 409) { message.warning('Alguien modificó esta colección antes. Recargando...'); const { useAuth } = await import('../stores/auth'); if (useAuth.getState().remote && useAuth.getState().currentWorkspaceId) await useCollections.getState().loadRemote(useAuth.getState().currentWorkspaceId!); }
          else message.error(e?.message || 'Error');
        }
      }

      setResponse(tabId, res);
      // history
      const { useHistory } = await import('../stores/history');
      useHistory.getState().add({
        method: r.method,
        url: r.url,
        status: res.status,
        duration: res.duration,
        size: res.size,
        timestamp: res.timestamp,
        request: JSON.parse(JSON.stringify(r)),
        response: res,
      });
    } catch (e: any) {
      message.error(e?.message || 'Request failed');
    } finally {
      setSending(false);
    }
  };

  // Ubicación actual real: la del store manda sobre la copia de la pestaña.
  const liveCollId = savedLive?.collectionId || r.collectionId;
  const liveFolderId = savedLive ? savedLive.folderId : r.folderId;

  const getDefaultDestination = () => {
    const st = useCollections.getState();
    const active = st.activeCollectionId;
    const currentCollId = liveCollId && collections.some(c => c.id === liveCollId) ? liveCollId : undefined;
    const collId = currentCollId || (active && collections.some(c => c.id === active) ? active : collections[0]?.id);
    let folderId: string | undefined;
    if (currentCollId) {
      // Petición ya guardada: su ruta actual.
      folderId = liveFolderId && allFolders.some(f => f.id === liveFolderId && f.collectionId === collId) ? liveFolderId : undefined;
    } else if (collId === active && active) {
      // Nueva petición "en el aire": default = colección/carpeta activa del árbol.
      const af = st.activeFolderId;
      folderId = af && allFolders.some(f => f.id === af && f.collectionId === collId) ? af : undefined;
    }
    return { collId, folderId };
  };

  const handleSaveAs = () => {
    setSaveName(r.name);
    const dest = getDefaultDestination();
    setSaveCollId(dest.collId);
    setSaveFolderId(dest.folderId);
    setSaveModal(true);
  };

  const handleSaveError = async (e: any) => {
    if (e?.status === 409) {
      message.warning('Alguien modificó esta petición antes. Recargando datos del servidor...');
      const { useAuth } = await import('../stores/auth');
      if (useAuth.getState().remote && useAuth.getState().currentWorkspaceId) {
        const { useCollections } = await import('../stores/collections');
        const { useEnvironments } = await import('../stores/environments');
        await useCollections.getState().loadRemote(useAuth.getState().currentWorkspaceId!);
        await useEnvironments.getState().loadRemote(useAuth.getState().currentWorkspaceId!);
      }
    } else {
      message.error(e?.message || 'Error al guardar');
    }
  };

  const persistExisting = async (name: string, collId?: string, folderId?: string) => {
    if (!collId) { message.warning('Seleccioná una colección'); return false; }
    const moved = liveCollId !== collId || (liveFolderId || undefined) !== (folderId || undefined);
    try {
      await updateSaved(r.id, { ...r, name, collectionId: collId, folderId: folderId || undefined });
      updateTab(tabId, { request: { ...r, name, collectionId: collId, folderId: folderId || undefined }, dirty: false });
      const st2 = useCollections.getState();
      st2.setActiveCollection(collId);
      st2.setActiveFolder(folderId || null);
      if (moved) st2.setReveal('req:' + r.id);
      message.success(moved ? 'Guardado y movido' : 'Guardado');
      return true;
    } catch (e: any) {
      await handleSaveError(e);
      return false;
    }
  };

  const createAsRequest = async (name: string, collId?: string, folderId?: string) => {
    if (!collId) { message.warning('Seleccioná una colección'); return false; }
    const nr = await addRequest({ ...r, name, collectionId: collId, folderId: folderId || undefined });
    setField({ id: nr.id, collectionId: nr.collectionId, folderId: nr.folderId, name: nr.name });
    updateTab(tabId, { requestId: nr.id, dirty: false });
    const st2 = useCollections.getState();
    st2.setActiveCollection(collId);
    st2.setActiveFolder(folderId || null);
    st2.setReveal('req:' + nr.id);
    const collName = collections.find(c => c.id === collId)?.name;
    message.success(collName ? `Guardado en “${collName}”` : 'Guardado en colección');
    return true;
  };

  const quickSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (liveCollId) {
        // Guarda tal cual está AHORA (aunque la hayan movido desde el árbol).
        await persistExisting(r.name, liveCollId, liveFolderId);
      } else {
        const dest = getDefaultDestination();
        if (!dest.collId) { message.warning('Creá primero una colección para guardar la petición'); return; }
        await createAsRequest(r.name, dest.collId, dest.folderId);
      }
    } finally {
      setSaving(false);
    }
  };

  const saveCollectionOptions = () => {
    const ids = new Set(collections.map(c => c.id));
    const byParent = new Map<string, any[]>();
    const roots: any[] = [];
    collections.forEach((c: any) => {
      const pid = c.parentId && ids.has(c.parentId) ? c.parentId : null;
      if (pid) {
        const arr = byParent.get(pid) || [];
        arr.push(c);
        byParent.set(pid, arr);
      } else roots.push(c);
    });
    const out: any[] = [];
    const walk = (c: any, depth: number) => {
      out.push({ value: c.id, label: '\u00a0\u00a0'.repeat(depth) + c.name });
      (byParent.get(c.id) || []).forEach((sc: any) => walk(sc, depth + 1));
    };
    roots.forEach((c: any) => walk(c, 0));
    return out;
  };

  const saveFolderOptions = () => {
    const out: any[] = [{ value: '__root__', label: 'Raíz de la colección' }];
    if (!saveCollId) return out;
    const walk = (parentId: string | null, depth: number) => {
      allFolders
        .filter(f => f.collectionId === saveCollId && (f.parentId || null) === (parentId || null))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .forEach(f => {
          out.push({ value: f.id, label: '\u00a0\u00a0'.repeat(depth) + f.name });
          walk(f.id, depth + 1);
        });
    };
    walk(null, 0);
    return out;
  };

  const doSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = r.collectionId
        ? await persistExisting(saveName, saveCollId, saveFolderId)
        : await createAsRequest(saveName, saveCollId, saveFolderId);
      if (ok) setSaveModal(false);
    } finally {
      setSaving(false);
    }
  };

  const bodyContent = () => {
    const bt = bodyType;
    if (bt === 'none') return <div style={{ color: 'var(--rb-text-muted)', padding: 8 }}>No body</div>;
    if (bt === 'form' || bt === 'multipart') {
      const field = bt === 'form' ? 'form' : 'multipart';
      const rows = (r.body as any)[field] || [];
      return (
        <KVEditor
          rows={rows}
          collectionId={r.collectionId}
          addLabel={bt === 'multipart' ? 'Agregar campo multipart' : 'Agregar campo'}
          onChange={(rows) => setField({ body: { ...r.body, [field]: rows } as any })}
          showType={bt === 'multipart'}
          typeOptions={[{ label: 'Text', value: 'text' }, { label: 'File', value: 'file' }]}
        />
      );
    }
    if (bt === 'binary') {
      return (
        <div>
          <Button onClick={async () => {
            const p = await window.api.dialog.openFile({ properties: ['openFile'] });
            if (p && p[0]) setField({ body: { type: 'binary', binary: { filePath: p[0] } } });
          }}>Select file</Button>
          <div style={{ marginTop: 8, color: 'var(--rb-text-muted)' }}>{r.body.binary?.filePath || 'No file selected'}</div>
        </div>
      );
    }
    // raw editors
    const lang = bt === 'json' ? 'json' : bt === 'xml' ? 'xml' : bt === 'html' ? 'html' : bt === 'js' ? 'javascript' : 'plaintext';
    return (
      <Editor
        height="100%"
        language={lang}
        theme={monacoTheme} beforeMount={defineLagoonThemes}
        value={r.body.raw || ''}
        onChange={(v) => setField({ body: { ...r.body, raw: v || '' } })}
        options={{ minimap: { enabled: false }, fontSize: 13 }}
      />
    );
  };

  const authContent = () => {
    const a = r.auth || { type: 'none' };
    const setAuth = (patch: any) => setField({ auth: { ...a, ...patch } });
    switch (authType) {
      case 'basic':
        return (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Input placeholder="Usuario" value={a.username || ''} onChange={e => setAuth({ username: e.target.value })} />
            <Input.Password placeholder="Contraseña" value={a.password || ''} onChange={e => setAuth({ password: e.target.value })} />
          </Space>
        );
      case 'bearer':
      case 'jwt':
        return <VarInput placeholder="Token" value={a.token || ''} collectionId={r.collectionId} onChange={e => setAuth({ token: e.target.value })} />;
      case 'apikey':
        return (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Input placeholder="Clave" value={a.key || ''} onChange={e => setAuth({ key: e.target.value })} />
            <Input placeholder="Valor" value={a.value || ''} onChange={e => setAuth({ value: e.target.value })} />
            <Select value={a.in || 'header'} onChange={v => setAuth({ in: v })} options={[{value:'header',label:'Cabecera'},{value:'query',label:'Parámetros de consulta'}]} />
          </Space>
        );
      case 'custom':
        return <Input placeholder="Authorization header value" value={a.header || ''} onChange={e => setAuth({ header: e.target.value })} />;
      default:
        return <div style={{ color: 'var(--rb-text-muted)' }}>No auth</div>;
    }
  };

  const tabLabel = (text: string, has: boolean) => (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      {text}
      {has && <span className="rb-tab-dot" />}
    </span>
  );
  const hasParams = (r.params || []).some((p: any) => p.enabled !== false && (p.key || p.value));
  const hasHeaders = (r.headers || []).some((h: any) => h.enabled !== false && (h.key || h.value));
  const hasBody = r.body.type !== 'none';
  const hasScripts = !!(r.preScript?.trim() || r.postScript?.trim());
  const hasAuth = r.auth.type !== 'none';

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8, width: '100%', flexShrink: 0 }}>
        <Select value={r.method} onChange={v => setField({ method: v })} options={METHODS.map(m => ({ value: m, label: <span style={{ color: methodColor(m), fontWeight: 600 }}>{m}</span> }))} style={{ width: 96, height: 36 }} />
        <VarInput
          value={r.url}
          onChange={e => setField({ url: e.target.value })}
          placeholder="https://api.example.com/endpoint"
          collectionId={r.collectionId}
          style={{ flex: 1, minWidth: 200, height: 36 }}
          onPressEnter={handleSend}
        />
        <Button type="primary" size="large" icon={<Send size={16} />} loading={sending} onClick={handleSend} style={{ height: 36, fontWeight: 600, padding: '0 20px' }}>Enviar</Button>
        <Tooltip title="Guardar (Ctrl+S)"><Button size="large" icon={<Save size={15} />} loading={saving} onClick={() => { void quickSave(); }} style={{ height: 36, fontWeight: 600, padding: '0 16px' }}>Guardar</Button></Tooltip>
        <Tooltip title="Guardar como… (Ctrl+Shift+S)"><Button size="large" disabled={saving} onClick={handleSaveAs} style={{ height: 36, fontWeight: 600, padding: '0 16px' }}>Guardar como</Button></Tooltip>
        <div style={{ width: 1, height: 24, background: 'rgba(128,128,128,0.35)', margin: '0 2px' }} />
        <Dropdown
          menu={{ items: [
            { key: 'copy', label: 'Copiar cURL', onClick: () => {
              const es = useEnvironments.getState();
              const cl = r.collectionId ? useCollections.getState().collections.find(c => c.id === r.collectionId) : undefined;
              const resolved = resolveRequest(r, { globals: es.globals, environment: es.active()?.variables || [], collection: cl?.variables || [] });
              navigator.clipboard.writeText(requestToCurl(resolved));
              message.success('cURL copiado');
            } },
            { key: 'import', label: 'Importar cURL', onClick: () => setCurlOpen(true) },
          ] }}
          trigger={['click']}
        >
          <Tooltip title="cURL: copiar o importar">
            <Button size="large" icon={<Terminal size={16} />} style={{ height: 36 }} />
          </Tooltip>
        </Dropdown>
        <Tooltip title="Generar código">
          <Button size="large" icon={<CodeXml size={16} />} onClick={() => setCodeOpen(true)} style={{ height: 36 }} />
        </Tooltip>
        {onToggleResponse && (
          <Tooltip title={respCollapsed ? 'Mostrar panel de respuesta' : 'Ocultar panel de respuesta'}>
            <Button size="large" icon={respCollapsed ? <PanelBottomOpen size={16} /> : <PanelBottomClose size={16} />} onClick={onToggleResponse} style={{ height: 36 }} />
          </Tooltip>
        )}
      </div>

      <Tabs
        className="rb-req-tabs"
        items={[
          {
            key: 'params',
            label: tabLabel('Parámetros', hasParams),
            children: (
              <KVEditor
                rows={r.params || []}
                collectionId={r.collectionId}
                addLabel="Agregar parámetro"
                onChange={(rows) => setField({ params: rows })}
              />
            ),
          },
          {
            key: 'headers',
            label: tabLabel('Cabeceras', hasHeaders),
            children: (
              <div>
                <KVEditor
                  rows={r.headers || []}
                  collectionId={r.collectionId}
                  addLabel="Agregar cabecera"
                  onChange={(rows) => setField({ headers: rows })}
                  keySuggestions={['Content-Type', 'Authorization', 'Accept', 'Accept-Language', 'User-Agent', 'Cache-Control', 'X-Api-Key', 'X-Request-Id', 'Origin', 'Referer', 'Cookie']}
                  footerExtra={(
                    <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={showAutoHeaders} onChange={e => setShowAutoHeaders(e.target.checked)} /> Mostrar cabeceras autogeneradas
                    </label>
                  )}
                />
                {showAutoHeaders && autoBuilt && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11, color: 'var(--rb-text-muted)', marginBottom: 4 }}>Autogeneradas</div>
                    <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse' }}>
                      <tbody>
                        {(autoBuilt.autoHeaders || []).map((a: any, i: number) => (
                          <tr key={'a'+i}><td style={{ padding: '2px 4px', color: 'var(--rb-text-muted)' }}>{a.key}</td><td style={{ padding: '2px 4px' }}>{a.value}</td><td style={{ padding: '2px 4px', color: 'var(--rb-success)' }}>auto</td></tr>
                        ))}
                        {(autoBuilt.transportHeaders || []).map((a: any, i: number) => (
                          <tr key={'t'+i}><td style={{ padding: '2px 4px', color: 'var(--rb-text-muted)' }}>{a.key}</td><td style={{ padding: '2px 4px' }}>{a.value}</td><td style={{ padding: '2px 4px', color: 'var(--rb-info)' }}>transport</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ),
          },
          {
            key: 'body',
            label: tabLabel('Cuerpo', hasBody),
            children: (
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <Select
                  value={bodyType}
                  onChange={(v) => { setBodyType(v); setField({ body: { ...r.body, type: v } }); }}
                  options={[
                    { value: 'none', label: 'Ninguno' },
                    { value: 'raw', label: 'Crudo' },
                    { value: 'json', label: 'JSON' },
                    { value: 'xml', label: 'XML' },
                    { value: 'text', label: 'Texto' },
                    { value: 'html', label: 'HTML' },
                    { value: 'js', label: 'JavaScript' },
                    { value: 'form', label: 'Formulario URL Encoded' },
                    { value: 'multipart', label: 'Formulario Multipart' },
                    { value: 'binary', label: 'Binario' },
                  ]}
                  style={{ marginBottom: 8, width: 220, flexShrink: 0 }}
                />
                <div style={{ flex: 1, minHeight: 160 }}>
                  {bodyContent()}
                </div>
              </div>
            ),
          },
          {
            key: 'scripts',
            label: tabLabel('Scripts', hasScripts),
            children: (
              <div style={{ display: 'flex', gap: 8, height: '100%', minHeight: 0 }}>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                  <div style={{ marginBottom: 4, fontWeight: 600, flexShrink: 0 }}>Pre-request Script</div>
                  <div style={{ flex: 1, minHeight: 160 }}>
                    <Editor height="100%" language="javascript" theme={monacoTheme} beforeMount={defineLagoonThemes} value={r.preScript || ''} onChange={(v) => setField({ preScript: v || '' })} options={{ minimap: { enabled: false }, fontSize: 12 }} />
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                  <div style={{ marginBottom: 4, fontWeight: 600, flexShrink: 0 }}>Post-response Script</div>
                  <div style={{ flex: 1, minHeight: 160 }}>
                    <Editor height="100%" language="javascript" theme={monacoTheme} beforeMount={defineLagoonThemes} value={r.postScript || ''} onChange={(v) => setField({ postScript: v || '' })} options={{ minimap: { enabled: false }, fontSize: 12 }} />
                  </div>
                </div>
              </div>
            ),
          },
          {
            key: 'auth',
            label: tabLabel('Autenticación', hasAuth),
            children: (
              <div>
                <Select
                  value={authType}
                  onChange={(v) => { setAuthType(v); setField({ auth: { ...r.auth, type: v } }); }}
                  options={[
                    { value: 'none', label: 'Sin autenticación' },
                    { value: 'basic', label: 'Autenticación básica' },
                    { value: 'bearer', label: 'Token Bearer' },
                    { value: 'jwt', label: 'JWT' },
                    { value: 'apikey', label: 'API Key' },
                    { value: 'oauth1', label: 'OAuth 1.0' },
                    { value: 'oauth2', label: 'OAuth 2.0' },
                    { value: 'digest', label: 'Autenticación Digest' },
                    { value: 'aws', label: 'Firma AWS' },
                    { value: 'custom', label: 'Personalizada' },
                  ]}
                  style={{ marginBottom: 8, width: 220 }}
                />
                {authContent()}
              </div>
            ),
          },
        ]}
      />

      <Modal title="Generar código" open={codeOpen} onCancel={() => setCodeOpen(false)} footer={null} width={700}>
        <Select value={codeLang} onChange={setCodeLang} style={{ marginBottom: 8, width: 200 }} options={[
          { value: 'curl', label: 'cURL' },
          { value: 'axios', label: 'Axios' },
          { value: 'python', label: 'Python' },
          { value: 'csharp', label: 'C# (HttpClient)' },
          { value: 'java', label: 'Java' },
        ]} />
        <Editor height="320px" language="plaintext" theme={monacoTheme} beforeMount={defineLagoonThemes} value={genCode(codeLang, r)} options={{ readOnly: true, minimap: { enabled: false } }} />
      </Modal>
      <Modal title="Importar cURL" open={curlOpen} onCancel={() => setCurlOpen(false)} okText="Importar" cancelText="Cancelar" onOk={() => {
        if (!curlText.trim()) return;
        const parsed = parseCurl(curlText);
        setField(parsed);
        if (parsed.body?.type) setBodyType(parsed.body.type);
        if (parsed.auth?.type) setAuthType(parsed.auth.type);
        setCurlOpen(false);
        setCurlText('');
        message.success('cURL importado');
      }}>
        <Input.TextArea rows={8} autoFocus value={curlText} onChange={e => setCurlText(e.target.value)} placeholder={"curl 'https://api.ejemplo.com/endpoint' -H 'Content-Type: application/json' -d '{...}'"} style={{ fontFamily: 'monospace', fontSize: 12 }} />
      </Modal>
      <Modal title={r.collectionId ? 'Guardar como' : 'Guardar petición'} open={saveModal} onOk={doSave} onCancel={() => setSaveModal(false)} okText={r.collectionId ? 'Guardar como' : 'Guardar'} cancelText="Cancelar" confirmLoading={saving}>
        <Input value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="Nombre" style={{ marginBottom: 8 }} />
        <div style={{ fontSize: 12, color: 'var(--rb-text-muted)', marginBottom: 4 }}>Colección{r.collectionId ? ' (actual editable)' : ''}</div>
        <Select
          placeholder="Seleccionar colección"
          style={{ width: '100%' }}
          value={saveCollId}
          onChange={v => { setSaveCollId(v); setSaveFolderId(undefined); }}
          options={saveCollectionOptions()}
        />
        <div style={{ fontSize: 12, color: 'var(--rb-text-muted)', margin: '10px 0 4px' }}>Carpeta{r.collectionId ? ' (actual editable)' : ''}</div>
        <Select
          placeholder="Carpeta (opcional)"
          style={{ width: '100%' }}
          value={saveFolderId || '__root__'}
          onChange={v => setSaveFolderId(v === '__root__' ? undefined : v)}
          options={saveFolderOptions()}
        />
      </Modal>
    </div>
  );
}