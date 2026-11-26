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
  const coll: Collection = { id: uid(), name: info.name || 'Imported Collection', description: info.description, createdAt: Date.now(), updatedAt: Date.now(), variables: [] };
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
  if (r.method && r.method !== 'GET') parts.push(`-X ${r.method}`);
  // headers
  (r.headers || []).filter(h => h.enabled !== false && h.key).forEach(h => {
    parts.push(`-H '${h.key}: ${h.value}'`);
  });
  // auth
  if (r.auth?.type === 'basic') parts.push(`-u '${r.auth.username}:${r.auth.password}'`);
  if (r.auth?.type === 'bearer' || r.auth?.type === 'jwt') parts.push(`-H 'Authorization: Bearer ${r.auth.token}'`);
  if (r.auth?.type === 'apikey' && r.auth.in !== 'query') parts.push(`-H '${r.auth.key}: ${r.auth.value}'`);
  // body
  if (r.body?.type && r.body.type !== 'none') {
    if (r.body.type === 'json' || r.body.type === 'raw' || r.body.type === 'xml' || r.body.type === 'text' || r.body.type === 'html' || r.body.type === 'js') {
      parts.push(`-d '${(r.body.raw || '').replace(/'/g, "'\\''")}'`);
    } else if (r.body.type === 'form') {
      const data = (r.body.form || []).filter(f => f.enabled !== false).map(f => `${encodeURIComponent(f.key)}=${encodeURIComponent(f.value)}`).join('&');
      parts.push(`-d '${data}'`);
    }
  }
  parts.push(`'${r.url}'`);
  // query params appended? curl url should include; but params separate. Append to url if present
  return parts.join(' \\\n  ');
}

// ---------- Environments (Postman) ----------
export function importPostmanEnvironment(json: any): { type: 'environment' | 'globals'; env: any } {
  const isGlobals = json?._postman_variable_scope === 'globals';
  const env = {
    id: uid(),
    name: json?.name || (isGlobals ? 'Globals' : 'Imported Environment'),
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

export function parseCurl(curl: string): Partial<ApiRequest> {
  const r: any = { method: 'GET', url: '', params: [], headers: [], auth: { type: 'none' }, body: { type: 'none' }, config: { timeout: 30000, followRedirects: true } };
  // method
  const m = curl.match(/-X\s+(\w+)/); if (m) r.method = m[1].toUpperCase();
  // url: last quoted string or after curl
  // headers
  const headerRegex = /-H\s+'([^']+)'|-H\s+"([^"]+)"/g;
  let hm;
  while ((hm = headerRegex.exec(curl)) !== null) {
    const h = hm[1] || hm[2];
    const idx = h.indexOf(':');
    if (idx > 0) r.headers.push({ id: uid(), key: h.slice(0, idx).trim(), value: h.slice(idx + 1).trim(), enabled: true });
  }
  // data
  const dataMatch = curl.match(/-d\s+'([^']*)'|-d\s+"([^"]*)"/);
  if (dataMatch) {
    const d = dataMatch[1] || dataMatch[2];
    r.body = { type: 'raw', raw: d };
    if (!m) r.method = 'POST';
  }
  // url detection: find token not starting with -
  const tokens = curl.match(/'[^']*'|"[^"]*"/g) || [];
  // pick url token: contains :// or starts with http
  for (const t of tokens) {
    const v = t.slice(1, -1);
    if (v.includes('://')) { r.url = v; break; }
  }
  // basic auth
  const u = curl.match(/-u\s+'([^']+)'/);
  if (u) {
    const [user, pass] = u[1].split(':');
    r.auth = { type: 'basic', username: user, password: pass };
  }
  return r;
}