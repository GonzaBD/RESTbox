import { useState } from 'react';
import { Modal, Select, InputNumber, Button, Table, Tag, Space, Checkbox, message } from 'antd';
import { useCollections } from '../stores/collections';
import { useEnvironments } from '../stores/environments';
import { resolveRequest } from '../utils/variables';
import { runScript } from '../services/scripting';
import { useSettings } from '../stores/settings';

interface ResultRow { iter: number; name: string; method: string; status: number; duration: number; passed: boolean; error?: string; }

export default function CollectionRunner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const collections = useCollections(s => s.collections);
  const requestsAll = useCollections(s => s.requests);
  const environments = useEnvironments(s => s.environments);

  const [collId, setCollId] = useState<string | undefined>(undefined);
  const [envId, setEnvId] = useState<string | undefined>(undefined);
  const [iterations, setIterations] = useState(1);
  const [delay, setDelay] = useState(0);
  const [stopOnError, setStopOnError] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [dataRows, setDataRows] = useState<any[]>([]);

  const handleImportData = async () => {
    const p = await window.api.dialog.openFile({ filters: [{ name: 'Data', extensions: ['csv','json'] }], properties: ['openFile'] });
    if (!p || !p[0]) return;
    const text = await window.api.file.read(p[0]);
    if (!text) return;
    if (p[0].endsWith('.json')) {
      try { setDataRows(JSON.parse(text)); message.success('Datos JSON cargados'); } catch { message.error('JSON inválido'); }
    } else {
      // CSV
      const lines = text.trim().split(/\r?\n/);
      if (lines.length < 2) { message.error('El CSV necesita encabezado'); return; }
      const headers = lines[0].split(',').map(h => h.trim());
      const rows = lines.slice(1).map(line => {
        const vals = line.split(',');
        const obj: any = {};
        headers.forEach((h, i) => { obj[h] = vals[i]?.trim(); });
        return obj;
      });
      setDataRows(rows);
      message.success(`Cargadas ${rows.length} filas`);
    }
  };

  const run = async () => {
    if (!collId) { message.warning('Seleccioná una colección'); return; }
    const coll = collections.find(c => c.id === collId);
    const reqs = requestsAll.filter(r => r.collectionId === collId);
    if (reqs.length === 0) { message.warning('Sin peticiones'); return; }
    setRunning(true);
    setResults([]);
    const envStore = useEnvironments.getState();
    const origActive = envStore.activeId;
    if (envId) envStore.setActive(envId);

    const iters = dataRows.length > 0 ? dataRows.length : iterations;
    const allResults: ResultRow[] = [];

    outer: for (let i = 0; i < iters; i++) {
      const dataRow = dataRows[i] || {};
      for (const r of reqs) {
        const globals = envStore.globals;
        const environment = envStore.active()?.variables || [];
        const collection = coll?.variables || [];
        // apply data row as temp variables (highest priority) by injecting into environment copy? We'll resolve manually by adding to a temp scope array.
        const tempScopeVars = Object.keys(dataRow).map(k => ({ id: 't', key: k, value: String(dataRow[k]), enabled: true }));
        const workingReq = JSON.parse(JSON.stringify(r));
        const ctx: any = { globals, environment, collection, request: workingReq, tests: [], logs: [] };
        if (r.preScript && r.preScript.trim()) runScript(r.preScript, ctx);
        const scope: any = { globals, environment, collection, local: [], temp: tempScopeVars };
        const resolved = resolveRequest(workingReq, scope);
        const cfg = useSettings.getState();
        const sslVerify = (r.config as any)?.verifySSL ?? cfg.verifySSL;
        const timeout = cfg.requestTimeout || 30000;
        const res = await window.api.http.send({ ...resolved, config: { ...((resolved as any).config || {}), verifySSL: sslVerify, timeout } });
        ctx.response = res;
        if (r.postScript && r.postScript.trim()) runScript(r.postScript, ctx);
        const passed = res.status >= 200 && res.status < 300 && (ctx.tests.every((t: any) => t.passed));
        const row: ResultRow = { iter: i + 1, name: r.name, method: r.method, status: res.status, duration: res.duration, passed, error: ctx.tests.find((t: any) => !t.passed)?.error };
        allResults.push(row);
        setResults([...allResults]);
        if (stopOnError && !passed) break outer;
        if (delay > 0) await new Promise(ok => setTimeout(ok, delay));
      }
    }

    envStore.setActive(origActive || null);
    setRunning(false);
    message.success('Ejecución finalizada');
  };

  const columns = [
    { title: 'Iter', dataIndex: 'iter', width: 60 },
    { title: 'Request', dataIndex: 'name' },
    { title: 'Method', dataIndex: 'method', width: 80 },
    { title: 'Status', dataIndex: 'status', width: 80, render: (s: number) => <Tag color={s >= 200 && s < 300 ? 'green' : 'red'}>{s}</Tag> },
    { title: 'Time', dataIndex: 'duration', width: 80, render: (d: number) => `${d}ms` },
    { title: 'Result', dataIndex: 'passed', width: 80, render: (p: boolean) => <Tag color={p ? 'green' : 'red'}>{p ? 'PASS' : 'FAIL'}</Tag> },
    { title: 'Error', dataIndex: 'error' },
  ];

  const passedCount = results.filter(r => r.passed).length;

  return (
    <Modal title="Ejecutor de colecciones" open={open} onCancel={onClose} width={900} footer={null}>
      <Space style={{ marginBottom: 12 }} wrap>
        <Select placeholder="Colección" style={{ width: 200 }} value={collId} onChange={setCollId} options={collections.map(c => ({ value: c.id, label: c.name }))} />
        <Select placeholder="Entorno" style={{ width: 200 }} value={envId} onChange={setEnvId} options={environments.map(e => ({ value: e.id, label: e.name }))} allowClear />
        <InputNumber min={1} value={iterations} onChange={(v) => setIterations(v || 1)} addonBefore="Iterations" disabled={dataRows.length > 0} />
        <InputNumber min={0} value={delay} onChange={(v) => setDelay(v || 0)} addonBefore="Delay ms" />
        <Checkbox checked={stopOnError} onChange={e => setStopOnError(e.target.checked)}>Stop on error</Checkbox>
        <Button onClick={handleImportData}>Import Data (CSV/JSON)</Button>
        <Button type="primary" loading={running} onClick={run}>Run</Button>
      </Space>
      {dataRows.length > 0 && <div style={{ marginBottom: 8, color: 'var(--rb-text-muted)' }}>Data rows: {dataRows.length}</div>}
      {results.length > 0 && (
        <div>
          <div style={{ marginBottom: 8 }}>Summary: {passedCount}/{results.length} passed</div>
          <Table size="small" locale={{ emptyText: 'Ejecutá la colección para ver los resultados' }} dataSource={results} columns={columns} rowKey={(_r, i) => String(i)} pagination={{ pageSize: 20 }} />
        </div>
      )}
    </Modal>
  );
}