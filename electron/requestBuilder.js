const { randomUUID } = require('crypto');
const https = require('https');

function toArray(v) { return Array.isArray(v) ? v : []; }

function resolvePathParams(url, pathParams) {
  let out = url || '';
  toArray(pathParams).filter(p => p && p.enabled !== false && p.key).forEach(p => {
    const val = encodeURIComponent(p.value ?? '');
    // replace :key or {key}
    out = out.replace(new RegExp(':' + p.key + '(?![A-Za-z0-9_])', 'g'), val);
    out = out.replace(new RegExp('\\{' + p.key + '\\}', 'g'), val);
  });
  return out;
}

function buildUserHeaders(headers) {
  const h = {};
  const list = [];
  toArray(headers).filter(x => x && x.enabled !== false && x.key).forEach(x => {
    h[x.key] = x.value;
    list.push({ key: x.key, value: x.value, source: 'user' });
  });
  return { map: h, list };
}

function deriveContentType(bodyType) {
  switch (bodyType) {
    case 'json': return 'application/json';
    case 'xml': return 'application/xml';
    case 'html': return 'text/html';
    case 'text': return 'text/plain';
    case 'js': return 'application/javascript';
    case 'form': return 'application/x-www-form-urlencoded';
    // multipart sets its own with boundary
    default: return null;
  }
}

function autoHeaders(req, userHeaderKeys) {
  const set = new Set(userHeaderKeys.map(k => k.toLowerCase()));
  const auto = [];
  const ensure = (key, value, source = 'auto') => {
    if (!set.has(key.toLowerCase())) {
      auto.push({ key, value, source });
      set.add(key.toLowerCase());
    }
  };
  // Content-Type
  if (req.body && req.body.type && req.body.type !== 'none' && req.body.type !== 'binary' && req.body.type !== 'multipart') {
    const ct = deriveContentType(req.body.type);
    if (ct) ensure('Content-Type', ct, 'auto');
  }
  ensure('Accept', '*/*', 'auto');
  ensure('User-Agent', 'APIClient/1.0', 'auto');
  // Postman compatibility token
  ensure('Postman-Token', randomUUID(), 'auto');
  // transport-managed informational
  const transport = [
    { key: 'Host', value: '(transport)', source: 'transport' },
    { key: 'Content-Length', value: '(transport)', source: 'transport' },
    { key: 'Accept-Encoding', value: 'gzip, deflate, br', source: 'transport' },
    { key: 'Connection', value: 'keep-alive', source: 'transport' },
  ];
  return { auto, transport };
}

function stripJsonComments(src) {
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

function buildBody(req, h) {
  const bt = req.bodyType || (req.body && req.body.type) || 'none';
  const body = req.body || {};
  if (bt === 'none' || !bt) return { data: undefined };
  if (bt === 'json' || bt === 'raw' || bt === 'xml' || bt === 'text' || bt === 'html' || bt === 'js') {
    let raw = body.raw ?? body;
    if (!h['Content-Type'] && !h['content-type']) {
      const ct = deriveContentType(bt);
      if (ct) h['Content-Type'] = ct;
    }
    const ctHeader = (h['Content-Type'] || h['content-type'] || '').toLowerCase();
    if (typeof raw === 'string' && (bt === 'json' || ctHeader.includes('json'))) raw = stripJsonComments(raw);
    return { data: raw };
  }
  if (bt === 'form') {
    const params = new URLSearchParams();
    (body.form || []).filter(b => b.enabled !== false && b.key).forEach(b => params.append(b.key, b.value));
    if (!h['Content-Type'] && !h['content-type']) h['Content-Type'] = 'application/x-www-form-urlencoded';
    return { data: params.toString() };
  }
  if (bt === 'multipart') {
    // handled in main with form-data; signal
    return { data: body, multipart: true };
  }
  if (bt === 'binary') {
    return { data: body, binary: true };
  }
  return { data: body.raw };
}

function buildRequest(req) {
  const r = req || {};
  const method = (r.method || 'GET').toUpperCase();
  // resolve path params in url
  let url = resolvePathParams(r.url || '', r.pathParams);

  const { map: h, list: userList } = buildUserHeaders(r.headers);

  // query params
  const params = {};
  const paramList = [];
  const qp = (r.params || []).filter(p => p && p.enabled !== false && p.key !== '');
  // support duplicates: use array if duplicate keys
  const keyCounts = {};
  qp.forEach(p => { keyCounts[p.key] = (keyCounts[p.key] || 0) + 1; });
  const hasDup = Object.values(keyCounts).some(c => c > 1);
  if (hasDup) {
    // build array of [key,value] not possible in plain object; use URLSearchParams string later
    // store as array marker
    params.__dup__ = qp.map(p => [p.key, p.value]);
  } else {
    qp.forEach(p => { params[p.key] = p.value; });
  }

  // auth
  const auth = r.auth || { type: 'none' };
  if (auth.type && auth.type !== 'none') {
    applyAuth(method, auth, h, params);
  }

  const bodyType = r.bodyType || (r.body && r.body.type) || 'none';

  // auto headers
  const userKeys = Object.keys(h);
  const { auto, transport } = autoHeaders({ ...r, bodyType }, userKeys);
  auto.forEach(a => { if (!(a.key in h)) h[a.key] = a.value; });

  const bodyInfo = buildBody({ ...r, bodyType }, h);

  const config = {
    method: method.toLowerCase(),
    url,
    headers: h,
    params: hasDup ? undefined : (Object.keys(params).length ? params : undefined),
    timeout: r.config?.timeout || r.timeout || 30000,
    maxRedirects: r.config?.followRedirects === false ? 0 : 5,
    validateStatus: () => true,
    responseType: 'arraybuffer',
  };
  if (r.config?.verifySSL === false || r.verifySSL === false) {
    config.httpsAgent = new https.Agent({ rejectUnauthorized: false });
  }

  // if duplicate params, append to url manually
  if (hasDup) {
    const qs = qp.map(p => encodeURIComponent(p.key) + '=' + encodeURIComponent(p.value ?? '')).join('&');
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
      config.url = url;
    }
  }

  // proxy
  if (r.config?.proxy?.enabled) {
    config.proxy = {
      protocol: r.config.proxy.protocol || 'http',
      host: r.config.proxy.host,
      port: r.config.proxy.port,
    };
    if (r.config.proxy.auth) config.proxy.auth = { username: r.config.proxy.auth.username, password: r.config.proxy.auth.password };
  } else {
    config.proxy = false;
  }

  return {
    config,
    bodyType,
    body: bodyInfo,
    autoHeaders: auto,
    transportHeaders: transport,
    userList,
    effectiveHeaders: h,
    finalUrl: url,
  };
}

function applyAuth(method, auth, h, params) {
  switch (auth.type) {
    case 'basic':
      // encode manually for header
      h['Authorization'] = 'Basic ' + Buffer.from((auth.username || '') + ':' + (auth.password || '')).toString('base64');
      break;
    case 'bearer':
    case 'jwt':
      h['Authorization'] = 'Bearer ' + (auth.token || '');
      break;
    case 'apikey':
      if (auth.in === 'query') {
        params[auth.key || 'api_key'] = auth.value || '';
      } else {
        h[auth.key || 'X-API-Key'] = auth.value || '';
      }
      break;
    case 'oauth2':
      if (auth.accessToken) h['Authorization'] = 'Bearer ' + auth.accessToken;
      break;
    default:
      if (auth.header) h['Authorization'] = auth.header;
      break;
  }
}

module.exports = { buildRequest, autoHeaders, deriveContentType, resolvePathParams };