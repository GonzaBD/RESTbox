import { uid } from '../utils/id';
import type { Collection, Folder, ApiRequest, KV } from '../types/models';

function headersFromPostman(h: any[]): KV[] {
  if (!Array.isArray(h)) return [];
  return h.map(x => ({ id: uid(), key: x.key, value: x.value, enabled: x.disabled !== true }));
}

function paramsFromPostman(q: any[]): KV[] {
  if (!Array.isArray(q)) return [];
  return q.map(x => ({ id: uid(), key: x.key, value: x.value, enabled: x.disabled !== true }));
}

export function importPostmanCollection(json: any): { collection: Collection; folders: Folder[]; requests: ApiRequest[] } {
  const info = json.info || {};
  const coll: Collection = { id: uid(), name: info.name || 'Colección importada', description: info.description, createdAt: Date.now(), updatedAt: Date.now(), variables: [] };
  const folders: Folder[] = [];
  const requests: ApiRequest[] = [];

  // collection variables
  if (Array.isArray(json.variable)) {
    coll.variables = json.variable.map((v: any) => ({ id: uid(), key: v.key, value: v.value, enabled: true }));
  } else {
    coll.variables = [];
  }

  function processItems(items: any[], parentId?: string) {
    for (const item of items || []) {
      if (item.item) {
        // folder
        const f: Folder = { id: uid(), name: item.name, collectionId: coll.id, parentId, order: 0 };
        folders.push(f);
        processItems(item.item, f.id);
      } else if (item.request) {
        const req = item.request;
        const method = (req.method || 'GET').toUpperCase();
        // url
        let url = '';
        if (typeof req.url === 'string') url = req.url;
        else if (req.url) {
          url = req.url.raw || '';
        }
        const params = req.url && Array.isArray(req.url.query) ? paramsFromPostman(req.url.query) : [];
        const headers = headersFromPostman(req.header);
        // body
        let body: any = { type: 'none' };
        if (req.body) {
          const mode = req.body.mode;
          if (mode === 'raw') {
            const raw = req.body.raw || '';
            let type: any = 'raw';
            if (/json/i.test(req.body.options?.raw?.language || '')) type = 'json';
            else if (/xml/i.test(req.body.options?.raw?.language || '')) type = 'xml';
            else if (/html/i.test(req.body.options?.raw?.language || '')) type = 'html';
            else if (/javascript/i.test(req.body.options?.raw?.language || '')) type = 'js';
            body = { type, raw };
          } else if (mode === 'urlencoded') {
            body = { type: 'form', form: Array.isArray(req.body.urlencoded) ? req.body.urlencoded.map((x: any) => ({ id: uid(), key: x.key, value: x.value, enabled: x.disabled !== true })) : [] };
          } else if (mode === 'formdata') {
            body = { type: 'multipart', multipart: Array.isArray(req.body.formdata) ? req.body.formdata.map((x: any) => ({ id: uid(), key: x.key, value: x.value, enabled: x.disabled !== true, type: x.type === 'file' ? 'file' : 'text' })) : [] };
          } else if (mode === 'file') {
            body = { type: 'binary', binary: {} };
          }
        }
        // auth
        let auth: any = { type: 'none' };
        if (req.auth) {
          const t = req.auth.type;
          if (t === 'basic') {
            const u = req.auth.basic?.find((x: any) => x.key === 'username')?.value;
            const p = req.auth.basic?.find((x: any) => x.key === 'password')?.value;
            auth = { type: 'basic', username: u, password: p };
          } else if (t === 'bearer') {
            auth = { type: 'bearer', token: req.auth.bearer?.[0]?.value };
          } else if (t === 'apikey') {
            auth = { type: 'apikey', key: req.auth.apikey?.find((x:any)=>x.key==='key')?.value, value: req.auth.apikey?.find((x:any)=>x.key==='value')?.value, in: req.auth.apikey?.find((x:any)=>x.key==='in')?.value || 'header' };
          }
        }
        const r: ApiRequest = {
          id: uid(),
          name: item.name || 'Request',
          method,
          url,
          params,
          headers,
          auth,
          body,
          config: { timeout: 30000, followRedirects: true },
          collectionId: coll.id,
          folderId: parentId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        requests.push(r);
      }
    }
  }

  processItems(Array.isArray(json.item) ? json.item : (json.item ? [json.item] : []));
  return { collection: coll, folders, requests };
}

export function exportPostmanCollection(collection: Collection, folders: Folder[], requests: ApiRequest[]): any {
  const collFolders = folders.filter(f => f.collectionId === collection.id);
  const collReqs = requests.filter(r => r.collectionId === collection.id);

  function buildItems(parentId?: string): any[] {
    const items: any[] = [];
    // folders first
    collFolders.filter(f => f.parentId === parentId).forEach(f => {
      items.push({ name: f.name, item: buildItems(f.id) });
    });
    collReqs.filter(r => r.folderId === parentId).forEach(r => {
      items.push(requestToPostman(r));
    });
    return items;
  }

  return {
    info: {
      name: collection.name,
      description: collection.description,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: buildItems(undefined),
    variable: (collection.variables || []).map(v => ({ key: v.key, value: v.value, type: 'string' })),
  };
}

function requestToPostman(r: ApiRequest): any {
  const urlObj: any = { raw: r.url };
  // params
  if (r.params && r.params.length) urlObj.query = r.params.map(p => ({ key: p.key, value: p.value, disabled: !p.enabled }));
  const header = (r.headers || []).map(h => ({ key: h.key, value: h.value, disabled: !h.enabled }));
  let body: any = undefined;
  if (r.body && r.body.type && r.body.type !== 'none') {
    if (r.body.type === 'json' || r.body.type === 'raw' || r.body.type === 'xml' || r.body.type === 'text' || r.body.type === 'html' || r.body.type === 'js') {
      body = { mode: 'raw', raw: r.body.raw, options: { raw: { language: r.body.type === 'json' ? 'json' : r.body.type } } };
    } else if (r.body.type === 'form') {
      body = { mode: 'urlencoded', urlencoded: (r.body.form || []).map(f => ({ key: f.key, value: f.value, disabled: !f.enabled })) };
    } else if (r.body.type === 'multipart') {
      body = { mode: 'formdata', formdata: (r.body.multipart || []).map(f => ({ key: f.key, value: f.value, type: f.type || 'text', disabled: !f.enabled })) };
    }
  }
  let auth: any = undefined;
  if (r.auth && r.auth.type && r.auth.type !== 'none') {
    if (r.auth.type === 'basic') auth = { type: 'basic', basic: [{ key: 'username', value: r.auth.username }, { key: 'password', value: r.auth.password }] };
    else if (r.auth.type === 'bearer' || r.auth.type === 'jwt') auth = { type: 'bearer', bearer: [{ key: 'token', value: r.auth.token }] };
    else if (r.auth.type === 'apikey') auth = { type: 'apikey', apikey: [{ key: 'key', value: r.auth.key }, { key: 'value', value: r.auth.value }, { key: 'in', value: r.auth.in || 'header' }] };
  }
  return {
    name: r.name,
    request: {
      method: r.method,
      header,
      body,
      url: urlObj,
      auth,
    },
  };
}

export function requestToCurl(r: ApiRequest): string {
  const parts: string[] = ['curl'];
  const q = (s: any) => `'${String(s ?? '').replace(/'/g, "'\\''")}'`;
  const query: string[] = (r.params || []).filter(p => p.enabled !== false && p.key).map(p => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value ?? '')}`);
  if (r.method && r.method !== 'GET') parts.push(`-X ${r.method}`);
  if (r.config?.followRedirects) parts.push('-L');
  (r.headers || []).filter(h => h.enabled !== false && h.key).forEach(h => {
    parts.push(`-H ${q(`${h.key}: ${h.value ?? ''}`)}`);
  });
  if (r.auth?.type === 'basic') parts.push(`-u ${q(`${r.auth.username ?? ''}:${r.auth.password ?? ''}`)}`);
  if (r.auth?.type === 'bearer' || r.auth?.type === 'jwt') parts.push(`-H ${q(`Authorization: Bearer ${r.auth.token ?? ''}`)}`);
  if (r.auth?.type === 'apikey') {
    if (r.auth.in === 'query') query.push(`${encodeURIComponent(r.auth.key ?? '')}=${encodeURIComponent(r.auth.value ?? '')}`);
    else parts.push(`-H ${q(`${r.auth.key ?? ''}: ${r.auth.value ?? ''}`)}`);
  }
  const bt = r.body?.type;
  if (bt && bt !== 'none') {
    if (bt === 'form') {
      (r.body.form || []).filter(f => f.enabled !== false && f.key).forEach(f => parts.push(`--data-urlencode ${q(`${f.key}=${f.value ?? ''}`)}`));
    } else if (bt === 'multipart') {
      (r.body.multipart || []).filter(f => f.enabled !== false && f.key).forEach(f => parts.push(`-F ${q(f.type === 'file' ? `${f.key}=@${f.value ?? ''}` : `${f.key}=${f.value ?? ''}`)}`));
    } else if (bt === 'json' || bt === 'raw' || bt === 'xml' || bt === 'text' || bt === 'html' || bt === 'js') {
      parts.push(`--data-raw ${q(bt === 'json' ? stripJsonComments(r.body.raw || '') : (r.body.raw || ''))}`);
    }
  }
  const url = query.length ? `${r.url || ''}${(r.url || '').includes('?') ? '&' : '?'}${query.join('&')}` : (r.url || '');
  parts.push(q(url));
  return parts.join(' \\\n  ');
}

// ---------- Environments (Postman) ----------
export function importPostmanEnvironment(json: any): { type: 'environment' | 'globals'; env: any } {
  const isGlobals = json?._postman_variable_scope === 'globals';
  const env = {
    id: uid(),
    name: json?.name || (isGlobals ? 'Globales' : 'Entorno importado'),
    variables: (() => {
      let src: any = [];
      if (Array.isArray(json?.values)) src = json.values;
      else if (Array.isArray(json?.variables)) src = json.variables;
      else if (json?.variables && typeof json.variables === 'object') {
        src = Object.keys(json.variables).map(k => ({ key: k, value: json.variables[k] }));
      } else if (json?.data && Array.isArray(json.data)) src = json.data;
      return src.map((v: any) => ({
        id: uid(),
        key: v.key ?? v.name ?? v.variable ?? '',
        value: v.currentValue || v.initialValue || v.value || v.default || v.content || (typeof v === 'string' ? v : ''),
        enabled: v.enabled !== false && v.disabled !== true,
      }));
    })(),
    active: false,
  };
  return { type: isGlobals ? 'globals' : 'environment', env };
}

export function exportPostmanEnvironment(env: any, isGlobals = false): any {
  return {
    id: env.id,
    name: env.name,
    values: (env.variables || []).map((v: any) => ({ key: v.key, value: v.value, enabled: v.enabled !== false, type: 'default' })),
    _postman_variable_scope: isGlobals ? 'globals' : 'environment',
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: 'API Client',
  };
}

function shellSplit(input: string): string[] {
  const s = input.replace(/`\r?\n/g, ' ').replace(/\^\r?\n/g, ' ').replace(/\\\r?\n/g, ' ');
  const out: string[] = [];
  let cur = '';
  let has = false;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      const end = j === -1 ? s.length : j;
      cur += s.slice(i + 1, end);
      i = end + 1;
      has = true;
    } else if (c === '"') {
      i++;
      while (i < s.length && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < s.length) i++;
        cur += s[i];
        i++;
      }
      i++;
      has = true;
    } else if (/\s/.test(c)) {
      if (has) { out.push(cur); cur = ''; has = false; }
      i++;
    } else if (c === '\\' && i + 1 < s.length) {
      cur += s[i + 1];
      i += 2;
      has = true;
    } else {
      cur += c;
      i++;
      has = true;
    }
  }
  if (has) out.push(cur);
  return out;
}

export function stripJsonComments(src: string): string {
  let out = '';
  let i = 0;
  let inStr = false;
  while (i < src.length) {
    const c = src[i];
    if (inStr) {
      out += c;
      if (c === '\\') { out += src[i + 1] ?? ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const end = src.indexOf('*/', i + 2); i = end === -1 ? src.length : end + 2; continue; }
    out += c;
    i++;
  }
  return out;
}

export function parseCurl(curl: string): Partial<ApiRequest> {
  const t = shellSplit(curl.trim());
  if (t[0] === 'curl' || t[0] === 'curl.exe' || t[0] === '$') t.shift();
  const r: any = { method: '', url: '', params: [], headers: [], auth: { type: 'none' }, body: { type: 'none' }, config: { timeout: 30000, followRedirects: false } };
  const datas: string[] = [];
  const forms: string[] = [];
  const multi: string[] = [];
  const addHeader = (h: string) => {
    const idx = h.indexOf(':');
    if (idx === -1) {
      if (h.trim()) r.headers.push({ id: uid(), key: h.trim(), value: '', enabled: true });
      return;
    }
    const key = h.slice(0, idx).trim();
    const value = h.slice(idx + 1).trim();
    if (!key) return;
    if (key.toLowerCase() === 'authorization' && /^bearer\s+/i.test(value)) r.auth = { type: 'bearer', token: value.replace(/^bearer\s+/i, '').trim() };
    else if (key.toLowerCase() === 'authorization' && /^basic\s+/i.test(value)) {
      try {
        const dec = atob(value.replace(/^basic\s+/i, '').trim());
        const [u, ...rest] = dec.split(':');
        r.auth = { type: 'basic', username: u, password: rest.join(':') };
      } catch { r.headers.push({ id: uid(), key, value, enabled: true }); }
    }
    else r.headers.push({ id: uid(), key, value, enabled: true });
  };
  const addUser = (v: string) => {
    const [u, ...rest] = v.split(':');
    r.auth = { type: 'basic', username: u, password: rest.join(':') };
  };
  for (let i = 0; i < t.length; i++) {
    const a = t[i];
    const next = () => t[++i] ?? '';
    const eq = a.startsWith('--') ? a.indexOf('=') : -1;
    const flag = eq > 0 ? a.slice(0, eq) : a;
    const inline = eq > 0 ? a.slice(eq + 1) : null;
    const val = () => inline ?? next();
    if (flag === '-X' || flag === '--request') r.method = val().toUpperCase();
    else if (flag === '-H' || flag === '--header') addHeader(val());
    else if (['-d', '--data', '--data-raw', '--data-binary', '--data-ascii', '--json'].includes(flag)) datas.push(val());
    else if (flag === '--data-urlencode') forms.push(val());
    else if (flag === '-F' || flag === '--form' || flag === '--form-string') multi.push(val());
    else if (flag === '-u' || flag === '--user') addUser(val());
    else if (flag === '-L' || flag === '--location') r.config.followRedirects = true;
    else if (flag === '--url') r.url = val();
    else if (a.length > 2 && a[0] === '-' && !a.startsWith('--')) {
      const rest = a.slice(2).replace(/^=/, '');
      if (a[1] === 'H') addHeader(rest);
      else if (a[1] === 'd') datas.push(rest);
      else if (a[1] === 'X') r.method = rest.toUpperCase();
      else if (a[1] === 'F') multi.push(rest);
      else if (a[1] === 'u') addUser(rest);
    }
    else if (!r.url && a.includes('://')) r.url = a;
  }
  // query string -> params tab
  if (r.url && r.url.includes('?')) {
    const qIdx = r.url.indexOf('?');
    const qs = r.url.slice(qIdx + 1).split('#')[0];
    const dec = (x: string) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch { return x; } };
    r.params = qs.split('&').filter(Boolean).map((pair: string) => {
      const e = pair.indexOf('=');
      return { id: uid(), key: dec(e >= 0 ? pair.slice(0, e) : pair), value: e >= 0 ? dec(pair.slice(e + 1)) : '', enabled: true };
    });
    r.url = r.url.slice(0, qIdx);
  }
  const ct = (r.headers.find((h: any) => h.key.toLowerCase() === 'content-type')?.value || '').toLowerCase();
  if (multi.length) {
    r.body = { type: 'multipart', multipart: multi.map(x => {
      const eq = x.indexOf('=');
      const v = eq >= 0 ? x.slice(eq + 1) : '';
      const isFile = v.startsWith('@');
      return { id: uid(), key: eq >= 0 ? x.slice(0, eq) : x, value: isFile ? v.slice(1) : v, enabled: true, type: isFile ? 'file' : 'text' };
    }) };
  } else if (forms.length || ct.includes('x-www-form-urlencoded')) {
    const pairs = [...forms, ...datas.flatMap(d => d.split('&'))].filter(Boolean);
    r.body = { type: 'form', form: pairs.map(p => {
      const eq = p.indexOf('=');
      const dec = (x: string) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch { return x; } };
      return { id: uid(), key: dec(eq >= 0 ? p.slice(0, eq) : p), value: eq >= 0 ? dec(p.slice(eq + 1)) : '', enabled: true };
    }) };
  } else if (datas.length) {
    const raw = datas.join('&');
    const isJson = ct.includes('json') || /^\s*[\[{]/.test(raw);
    r.body = { type: isJson ? 'json' : 'raw', raw };
  }
  if (!r.method) r.method = (datas.length || forms.length || multi.length) ? 'POST' : 'GET';
  return r;
}
// ---------- Hoppscotch (formato nativo de colecciones personales) ----------
export function isHoppscotchCollection(j: any): boolean {
  return !!j && typeof j === 'object' && !j.info && Array.isArray(j.requests) && Array.isArray(j.folders);
}

const hopVar = (s: any): string => String(s ?? '').replace(/<<\s*([^>]+?)\s*>>/g, '{{$1}}');

function hopKV(rows: any[]): KV[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(x => x && x.key).map(x => ({ id: uid(), key: hopVar(x.key), value: hopVar(x.value), enabled: x.active !== false }));
}

function hopAuth(a: any): any {
  if (!a || a.authType === 'inherit' || a.authType === 'none') return { type: 'none' };
  if (a.authType === 'bearer') return { type: 'bearer', token: hopVar(a.token) };
  if (a.authType === 'basic') return { type: 'basic', username: hopVar(a.username), password: hopVar(a.password) };
  if (a.authType === 'api-key') return { type: 'apikey', key: hopVar(a.key), value: hopVar(a.value), in: a.addTo === 'QUERY_PARAMS' ? 'query' : 'header' };
  return { type: 'none' };
}

function hopBody(b: any): any {
  if (!b || !b.contentType) return { type: 'none' };
  const raw = hopVar(b.body);
  if (b.contentType === 'application/json') return { type: 'json', raw };
  if (b.contentType === 'application/x-www-form-urlencoded') {
    const form: KV[] = raw.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const i = l.indexOf(':');
      return { id: uid(), key: i > 0 ? l.slice(0, i).trim() : l, value: i > 0 ? l.slice(i + 1).trim() : '', enabled: true };
    });
    return { type: 'form', form };
  }
  return { type: 'raw', raw };
}

export function importHoppscotchCollection(json: any): { collection: Collection; folders: Folder[]; requests: ApiRequest[] } {
  const coll: Collection = {
    id: uid(),
    name: json.name || 'Colección importada',
    description: json.description || undefined,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    variables: (Array.isArray(json.variables) ? json.variables : []).map((v: any) => ({ id: uid(), key: v.key, value: hopVar(v.currentValue || v.initialValue), enabled: true })),
  };
  const folders: Folder[] = [];
  const requests: ApiRequest[] = [];

  const walk = (node: any, parentId?: string) => {
    for (const r of node.requests || []) {
      requests.push({
        id: uid(),
        name: r.name || 'Request',
        method: String(r.method || 'GET').toUpperCase(),
        url: hopVar(r.endpoint),
        params: hopKV(r.params),
        headers: hopKV(r.headers),
        auth: hopAuth(r.auth),
        body: hopBody(r.body),
        config: { timeout: 30000, followRedirects: true },
        collectionId: coll.id,
        folderId: parentId,
        preScript: r.preRequestScript || undefined,
        postScript: r.testScript || undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
    for (const f of node.folders || []) {
      const folder: Folder = { id: uid(), name: f.name || 'Carpeta', collectionId: coll.id, parentId, order: 0 };
      folders.push(folder);
      walk(f, folder.id);
    }
  };
  walk(json);
  return { collection: coll, folders, requests };
}
