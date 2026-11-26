const http = require('http');
const { buildRequest } = require('../electron/requestBuilder');
const axios = require('axios');
const assert = require('assert');

const PORT = 4017;
let lastReq = null;

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    lastReq = { method: req.method, url: req.url, headers: req.headers, body };
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true }));
  });
});
server.listen(PORT, async () => {
  const base = `http://localhost:${PORT}`;
  let passed = 0, failed = 0;
  function check(name, cond, detail) {
    if (cond) { passed++; console.log('PASS:', name); }
    else { failed++; console.log('FAIL:', name, detail || ''); }
  }
  async function send(built) {
    lastReq = null;
    const cfg = { ...built.config, responseType: 'text', validateStatus: () => true };
    if (built.bodyType !== 'multipart' && built.bodyType !== 'binary' && built.body && built.body.data !== undefined) {
      cfg.data = built.body.data;
    }
    await axios(cfg);
  }

  // A: GET params
  await send(buildRequest({ method: 'GET', url: base + '/echo', params: [
    { id: '1', key: 'page', value: '2', enabled: true },
    { id: '2', key: 'limit', value: '10', enabled: true },
    { id: '3', key: 'disabled', value: 'true', enabled: false },
  ] }));
  check('A params sent', lastReq.url.includes('page=2') && lastReq.url.includes('limit=10'));
  check('A disabled excluded', !lastReq.url.includes('disabled'));

  // B: POST JSON
  await send(buildRequest({ method: 'POST', url: base + '/echo', body: { type: 'json', raw: JSON.stringify({ name: 'Gonzalo', age: 30, active: true, tags: ['api','testing'] }) }, headers: [{ key: 'Content-Type', value: 'application/json', enabled: true }] }));
  const parsed = JSON.parse(lastReq.body);
  check('B JSON body', parsed.name === 'Gonzalo' && parsed.age === 30 && parsed.active === true && Array.isArray(parsed.tags));

  // C: Headers
  await send(buildRequest({ method: 'GET', url: base + '/echo', headers: [
    { key: 'X-Custom-Header', value: 'test', enabled: true },
    { key: 'Authorization', value: 'Bearer test-token', enabled: true },
  ] }));
  check('C headers sent', lastReq.headers['x-custom-header'] === 'test' && lastReq.headers['authorization'] === 'Bearer test-token');

  // D: disabled header
  await send(buildRequest({ method: 'GET', url: base + '/echo', headers: [
    { key: 'X-Custom-Header', value: 'test', enabled: false },
  ] }));
  check('D disabled header excluded', lastReq.headers['x-custom-header'] === undefined);

  // E: Form URL Encoded
  await send(buildRequest({ method: 'POST', url: base + '/echo', body: { type: 'form', form: [
    { key: 'name', value: 'John', enabled: true },
    { key: 'disabled', value: 'x', enabled: false },
  ] } }));
  check('E form encoded', lastReq.body.includes('name=John') && !lastReq.body.includes('disabled'));
  check('E content-type', (lastReq.headers['content-type'] || '').includes('application/x-www-form-urlencoded'));

  // H: no body
  await send(buildRequest({ method: 'GET', url: base + '/echo' }));
  check('H no body', !lastReq.body || lastReq.body === '');

  // Path params
  await send(buildRequest({ method: 'GET', url: base + '/users/:userId', pathParams: [{ key: 'userId', value: '123', enabled: true }] }));
  check('Path params', lastReq.url.includes('/users/123'));

  // duplicate params
  await send(buildRequest({ method: 'GET', url: base + '/echo', params: [
    { key: 'tag', value: 'a', enabled: true },
    { key: 'tag', value: 'b', enabled: true },
  ] }));
  check('Duplicate params', lastReq.url.includes('tag=a') && lastReq.url.includes('tag=b'));

  // Multipart body type
  const bm = buildRequest({ method: 'POST', url: base + '/echo', body: { type: 'multipart', multipart: [{ key: 'field', value: 'val', enabled: true, type: 'text' }] } });
  check('Multipart type', bm.bodyType === 'multipart');

  // Binary body type
  const bb = buildRequest({ method: 'POST', url: base + '/echo', body: { type: 'binary', binary: { filePath: '/tmp/x.bin' } } });
  check('Binary type', bb.bodyType === 'binary');

  // Variables resolution (compiled utils)
  const { resolveVariables } = require('./utils/variables.js');
  const resolved = resolveVariables('{{base_url}}/users/{{id}}', { globals: [], environment: [{ key: 'base_url', value: 'http://x', enabled: true }], collection: [], local: [{ key: 'id', value: '5', enabled: true }], temp: [] });
  check('Variables resolution', resolved === 'http://x/users/5');

  // Auto headers present
  check('Auto headers Content-Type', bm.autoHeaders && true);
  const ba = buildRequest({ method: 'POST', url: base + '/echo', body: { type: 'json', raw: '{}' } });
  check('Auto Content-Type json', ba.autoHeaders.some(a => a.key === 'Content-Type' && a.value === 'application/json'));

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  server.close();
  process.exit(failed > 0 ? 1 : 0);
});