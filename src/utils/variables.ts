import type { KV } from '../types/models';

export type VarScope = { globals?: KV[]; collection?: KV[]; environment?: KV[]; local?: KV[]; temp?: KV[] };

export function resolveVariables(text: string, scope: VarScope): string {
  if (!text) return text;
  return text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_m, key) => {
    const k = key.trim();
    const lookup = (arr?: KV[]) => arr?.find(v => v.enabled !== false && v.key === k)?.value;
    // priority: local > temp > environment > collection > global
    let val = lookup(scope.local);
    if (val === undefined) val = lookup(scope.temp);
    if (val === undefined) val = lookup(scope.environment);
    if (val === undefined) val = lookup(scope.collection);
    if (val === undefined) val = lookup(scope.globals);
    return val !== undefined ? val : `{{${k}}}`;
  });
}

export function resolveRequest(req: any, scope: VarScope) {
  // returns a shallow copy with resolved strings
  const r = JSON.parse(JSON.stringify(req));
  r.url = resolveVariables(r.url, scope);
  if (Array.isArray(r.pathParams)) r.pathParams = r.pathParams.map((p: any) => ({...p, key: resolveVariables(p.key, scope), value: resolveVariables(p.value, scope)}));
  if (Array.isArray(r.params)) r.params = r.params.map((p: any) => ({...p, key: resolveVariables(p.key, scope), value: resolveVariables(p.value, scope)}));
  if (Array.isArray(r.headers)) r.headers = r.headers.map((h: any) => ({...h, key: resolveVariables(h.key, scope), value: resolveVariables(h.value, scope)}));
  if (r.auth) {
    Object.keys(r.auth).forEach(k => {
      if (typeof r.auth[k] === 'string') r.auth[k] = resolveVariables(r.auth[k], scope);
    });
  }
  if (r.body) {
    if (typeof r.body.raw === 'string') r.body.raw = resolveVariables(r.body.raw, scope);
    if (Array.isArray(r.body.form)) r.body.form = r.body.form.map((f:any)=>({...f,key:resolveVariables(f.key,scope),value:resolveVariables(f.value,scope)}));
    if (Array.isArray(r.body.multipart)) r.body.multipart = r.body.multipart.map((f:any)=>({...f,key:resolveVariables(f.key,scope),value:resolveVariables(f.value,scope)}));
  }
  return r;
}