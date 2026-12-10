import * as chai from 'chai';
const expect = chai.expect;

export interface ScriptContext {
  globals: any[];
  environment: any[];
  collection: any[];
  request: any;
  response?: any;
  // outputs
  tests: { name: string; passed: boolean; error?: string }[];
  logs: string[];
}

function findVar(arr: any[], key: string) {
  return arr.find(v => v.key === key);
}
function setVar(arr: any[], key: string, value: any) {
  const v = findVar(arr, key);
  if (v) v.value = String(value);
  else arr.push({ id: Math.random().toString(36).slice(2), key, value: String(value), enabled: true });
}
function getVar(arr: any[], key: string) {
  return findVar(arr, key)?.value;
}
function unsetVar(arr: any[], key: string) {
  const i = arr.findIndex(v => v.key === key);
  if (i >= 0) arr.splice(i, 1);
}

export function createPm(ctx: ScriptContext) {
  const pm: any = {};
  const makeScope = (arr: any[]) => ({
    get: (k: string) => getVar(arr, k),
    set: (k: string, v: any) => setVar(arr, k, v),
    unset: (k: string) => unsetVar(arr, k),
    toObject: () => Object.fromEntries(arr.filter(v => v.enabled !== false).map(v => [v.key, v.value])),
  });
  pm.globals = makeScope(ctx.globals);
  pm.environment = makeScope(ctx.environment);
  pm.collectionVariables = makeScope(ctx.collection);
  pm.variables = {
    get: (k: string) => {
      // priority local? just env/coll/globals
      return getVar(ctx.environment, k) ?? getVar(ctx.collection, k) ?? getVar(ctx.globals, k);
    },
    set: (k: string, v: any) => setVar(ctx.environment, k, v),
  };
  pm.request = {
    url: ctx.request.url,
    method: ctx.request.method,
    headers: {
      add: (h: { key: string; value: string }) => { ctx.request.headers = ctx.request.headers || []; ctx.request.headers.push({ id: Math.random().toString(36).slice(2), key: h.key, value: h.value, enabled: true }); },
      upsert: (h: { key: string; value: string }) => {
        ctx.request.headers = ctx.request.headers || [];
        const i = ctx.request.headers.findIndex((x: any) => x.key === h.key);
        if (i >= 0) ctx.request.headers[i].value = h.value;
        else ctx.request.headers.push({ id: Math.random().toString(36).slice(2), key: h.key, value: h.value, enabled: true });
      },
      remove: (key: string) => { ctx.request.headers = (ctx.request.headers || []).filter((x: any) => x.key !== key); },
      get: (key: string) => (ctx.request.headers || []).find((x: any) => x.key === key)?.value,
    },
  };
  if (ctx.response) {
    const res = ctx.response;
    pm.response = {
      code: res.status,
      status: res.statusText,
      responseTime: res.duration,
      text: () => res.bodyText || '',
      json: () => { try { return JSON.parse(res.bodyText || ''); } catch { return null; } },
      headers: { get: (k: string) => (res.headers || []).find((h: any) => h.key.toLowerCase() === k.toLowerCase())?.value },
    };
  }
  pm.test = (name: string, fn: () => void) => {
    try {
      fn();
      ctx.tests.push({ name, passed: true });
    } catch (e: any) {
      ctx.tests.push({ name, passed: false, error: e?.message || String(e) });
    }
  };
  pm.expect = expect;
  pm.info = { eventName: 'test' };
  // console
  const consoleProxy = { log: (...a: any[]) => ctx.logs.push(a.map(String).join(' ')), warn: (...a:any[]) => ctx.logs.push('WARN: '+a.map(String).join(' ')), error: (...a:any[]) => ctx.logs.push('ERR: '+a.map(String).join(' ')) };
  return { pm, consoleProxy };
}

export function runScript(script: string, ctx: ScriptContext, _timeoutMs = 5000): { tests: any[]; logs: string[]; error?: string } {
  if (!script || !script.trim()) return { tests: ctx.tests, logs: ctx.logs };
  const { pm, consoleProxy } = createPm(ctx);
  // Compatibilidad con scripts estilo Postman clásico (postman.setGlobalVariable, responseBody), usados por colecciones de Hoppscotch
  const postman = {
    setGlobalVariable: (k: string, v: any) => pm.globals.set(k, v),
    getGlobalVariable: (k: string) => pm.globals.get(k),
    clearGlobalVariable: (k: string) => pm.globals.unset(k),
    setEnvironmentVariable: (k: string, v: any) => pm.environment.set(k, v),
    getEnvironmentVariable: (k: string) => pm.environment.get(k),
    clearEnvironmentVariable: (k: string) => pm.environment.unset(k),
  };
  const responseBody = ctx.response?.bodyText ?? '';
  const res = ctx.response;
  let parsedBody: any = responseBody;
  try { parsedBody = JSON.parse(responseBody); } catch { /* texto plano */ }
  // Compatibilidad con la API pw de Hoppscotch (pw.env, pw.response, pw.expect, pw.test)
  const pw = {
    env: {
      get: (k: string) => pm.environment.get(k),
      set: (k: string, v: any) => pm.environment.set(k, v),
      unset: (k: string) => pm.environment.unset(k),
      getGlobal: (k: string) => pm.globals.get(k),
      setGlobal: (k: string, v: any) => pm.globals.set(k, v),
      unsetGlobal: (k: string) => pm.globals.unset(k),
    },
    response: {
      status: res?.status,
      body: parsedBody,
      text: () => responseBody,
      json: () => parsedBody,
      getHeader: (k: string) => (res?.headers || []).find((h: any) => h.key.toLowerCase() === k.toLowerCase())?.value,
    },
    test: pm.test,
    expect: expect,
  };
  try {
    // run with timeout via synchronous? Use Function
    const fn = new Function('pm', 'console', 'postman', 'responseBody', 'pw', script);
    // timeout not truly enforced; wrap in promise? synchronous. Use a simple guard.
    fn(pm, consoleProxy, postman, responseBody, pw);
  } catch (e: any) {
    ctx.logs.push('Script error: ' + (e?.message || String(e)));
    return { tests: ctx.tests, logs: ctx.logs, error: e?.message || String(e) };
  }
  return { tests: ctx.tests, logs: ctx.logs };
}