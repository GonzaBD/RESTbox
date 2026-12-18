import { useEffect, useRef, useState } from "react";
import { Tabs, Tag, Button, Input, Space, Table, message, Select } from "antd";
import { ChevronDown, ChevronUp, Copy, Download, Search, WrapText } from "lucide-react";
import Editor from "@monaco-editor/react";
import { useTabs } from "../stores/tabs";
import { useSettings } from "../stores/settings";
import { defineLagoonThemes } from "../theme/monaco";

const fmtSize = (n: number) => {
  if (!n && n !== 0) return "";
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
};

const extForContentType = (ct: string) => {
  const c = (ct || "").toLowerCase();
  if (c.includes("json")) return "json";
  if (c.includes("html")) return "html";
  if (c.includes("xml")) return "xml";
  if (c.includes("csv")) return "csv";
  if (c.includes("pdf")) return "pdf";
  if (c.includes("image/png")) return "png";
  if (c.includes("image/jpeg")) return "jpg";
  if (c.includes("image/gif")) return "gif";
  if (c.includes("image/webp")) return "webp";
  if (c.includes("image/svg")) return "svg";
  if (c.startsWith("image/")) return "img";
  if (c.startsWith("text/") || c.includes("javascript")) return "txt";
  return "bin";
};

export default function ResponseViewer({ tabId }: { tabId: string }) {
  const tab = useTabs((s) => s.tabs.find((t) => t.id === tabId));
  const monacoTheme = useSettings(s => (s.theme === 'dark' ? 'restbox-dark' : 'restbox-light'));
  const res = tab?.response;
  const [view, setView] = useState<"pretty" | "raw">("pretty");
  const [search, setSearch] = useState("");
  const [wordWrap, setWordWrap] = useState(() => {
    try { return localStorage.getItem('restbox:responseWordWrap') !== '0'; } catch { return true; }
  });
  const toggleWordWrap = () => setWordWrap(w => {
    const next = !w;
    try { localStorage.setItem('restbox:responseWordWrap', next ? '1' : '0'); } catch {}
    return next;
  });
  const [matchIdx, setMatchIdx] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const [editorReady, setEditorReady] = useState(false);
  const editorRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);
  const matchesRef = useRef<any[]>([]);

  const bodyText = res?.bodyText || "";
  // Parsear una sola vez (antes se hacía dos: detección + formateo).
  let parsedJson: any;
  let isJson = false;
  try {
    parsedJson = JSON.parse(bodyText);
    isJson = true;
  } catch {
    isJson = false;
  }
  const pretty = isJson ? JSON.stringify(parsedJson, null, 2) : bodyText;
  const displayBody = view === "pretty" ? pretty : bodyText;

  const applyDecorations = (matches: any[], current: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    const decos = matches.map((m: any, i: number) => ({
      range: m.range,
      options: { inlineClassName: i === current ? "rb-search-match rb-search-match-current" : "rb-search-match" },
    }));
    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, decos);
  };

  // La búsqueda no reemplaza el contenido (eso reseteaba el scroll de Monaco):
  // el documento queda intacto y solo se resaltan las coincidencias.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !editorReady) return;
    const model = editor.getModel();
    if (!model) return;
    if (!search.trim()) {
      matchesRef.current = [];
      setMatchCount(0);
      setMatchIdx(0);
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
      return;
    }
    const matches = model.findMatches(search, false, false, false, null, false, 2000);
    matchesRef.current = matches;
    setMatchCount(matches.length);
    setMatchIdx(0);
    applyDecorations(matches, 0);
    if (matches.length) editor.revealRangeInCenter(matches[0].range, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, displayBody, view, editorReady]);

  const gotoMatch = (idx: number) => {
    const matches = matchesRef.current;
    if (!matches.length) return;
    const i = ((idx % matches.length) + matches.length) % matches.length;
    setMatchIdx(i);
    applyDecorations(matches, i);
    const editor = editorRef.current;
    if (editor) {
      editor.revealRangeInCenter(matches[i].range, 1);
      editor.setPosition({ lineNumber: matches[i].range.startLineNumber, column: matches[i].range.startColumn });
    }
  };

  // Debe quedar DESPUÉS de todos los hooks (mismo orden en cada render).
  if (!res)
    return (
      <div style={{ color: "var(--rb-text-muted)", padding: 24, textAlign: "center" }}>
        Todavía no hay respuesta. Ejecutá una petición para verla acá.
      </div>
    );

  const statusKind =
    res.status >= 200 && res.status < 300
      ? 'success'
      : res.status >= 400
        ? 'error'
        : 'warning';
  const statusColor = `var(--rb-${statusKind})`;
  const statusSubtle = `var(--rb-${statusKind}-subtle)`;

  const handleCopy = () => {
    navigator.clipboard.writeText(displayBody);
    message.success("Copiado");
  };

  const handleDownload = async () => {
    const ext = extForContentType(res.contentType);
    const fp = await window.api.dialog.saveFile({
      defaultPath: `respuesta.${ext}`,
    });
    if (!fp) return;
    try {
      const bodyB64 = res.body || "";
      if (bodyB64) {
        const ok = await (window.api.file as any).writeBinary?.(fp, bodyB64);
        if (ok) { message.success("Respuesta guardada"); return; }
        // Fallback para preload viejo: escribir texto si el contenido es textual
        const fallbackOk = await window.api.file.write(fp, res.bodyText || "");
        if (fallbackOk) { message.success("Respuesta guardada"); return; }
      } else {
        const ok = await window.api.file.write(fp, res.bodyText || "");
        if (ok) { message.success("Respuesta guardada"); return; }
      }
    } catch (e) {
      console.error(e);
    }
    message.error("No se pudo guardar la respuesta");
  };

  const headers = (res.headers || []).map((h: any, i: number) => ({ ...h, __id: `${h.key}-${i}` }));
  const isImage = (res.contentType || "").startsWith("image/");
  const tests = res.tests || [];
  const logs = res.logs || [];
  const passedCount = tests.filter((t: any) => t.passed).length;
  const hasBody = bodyText.length > 0;

  const overview = (
    <Space size={[4, 4]} wrap style={{ display: 'flex', marginBottom: 8 }}>
      <Tag style={{ background: statusSubtle, color: statusColor, borderColor: 'transparent', fontWeight: 600 }}>
        {res.status} {res.statusText}
      </Tag>
      <Tag>Tiempo: {res.duration} ms</Tag>
      <Tag>Tamaño: {fmtSize(res.size)}</Tag>
      {res.contentType && <Tag>{res.contentType}</Tag>}
      {res.timestamp && (
        <Tag style={{ color: 'var(--rb-text-muted)' }}>
          {new Date(res.timestamp).toLocaleString()}
        </Tag>
      )}
    </Space>
  );

  const bodyTab = (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Space style={{ display: 'flex', marginBottom: 8, flexShrink: 0 }} wrap>
        <Select
          value={view}
          onChange={setView}
          options={[
            { value: "pretty", label: "Formateado" },
            { value: "raw", label: "Crudo" },
          ]}
          size="small"
        />
        <Input
          size="small"
          placeholder="Buscar en la respuesta"
          prefix={<Search size={14} />}
          suffix={search.trim() ? <span style={{ fontSize: 11, color: "var(--rb-text-muted)" }}>{matchCount ? `${matchIdx + 1}/${matchCount}` : "0"}</span> : undefined}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onPressEnter={(e) => gotoMatch(e.shiftKey ? matchIdx - 1 : matchIdx + 1)}
          style={{ width: 220 }}
        />
        <Button size="small" icon={<ChevronUp size={14} />} title="Coincidencia anterior (Shift+Enter)" disabled={!matchCount} onClick={() => gotoMatch(matchIdx - 1)} />
        <Button size="small" icon={<ChevronDown size={14} />} title="Siguiente coincidencia (Enter)" disabled={!matchCount} onClick={() => gotoMatch(matchIdx + 1)} />
        <Button size="small" icon={<Copy size={14} />} onClick={handleCopy}>
          Copiar
        </Button>
        <Button
          size="small"
          icon={<Download size={14} />}
          onClick={handleDownload}
        >
          Descargar
        </Button>
        <Button
          size="small"
          type={wordWrap ? 'primary' : 'default'}
          ghost={wordWrap}
          icon={<WrapText size={14} />}
          title={wordWrap ? 'Ajuste de líneas activo · clic para desactivar' : 'Ajustar líneas largas al ancho del panel'}
          onClick={toggleWordWrap}
        >
          Ajustar
        </Button>
      </Space>
      {overview}
      {res.error && (
        <div style={{ color: "var(--rb-error)", marginBottom: 8 }}>{res.error}</div>
      )}
      {isImage ? (
        <img
          src={`data:${res.contentType};base64,${res.body}`}
          alt="respuesta"
          style={{ maxWidth: "100%" }}
        />
      ) : hasBody ? (
        <div style={{ flex: 1, minHeight: 160 }}>
          <Editor
            height="100%"
            language={isJson ? "json" : "plaintext"}
            theme={monacoTheme} beforeMount={defineLagoonThemes}
            value={displayBody}
            onMount={(editor) => { editorRef.current = editor; setEditorReady(true); }}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 13,
              wordWrap: wordWrap ? 'on' : 'off',
              wrappingIndent: 'indent',
            }}
          />
        </div>
      ) : (
        <div style={{ color: "var(--rb-text-muted)", padding: 16 }}>
          La respuesta no tiene cuerpo.
        </div>
      )}
    </div>
  );

  const headerTab = (
    <Table
      size="small"
      pagination={false}
      locale={{ emptyText: 'La respuesta no trajo cabeceras' }}
      dataSource={headers}
      columns={[
        { title: "Clave", dataIndex: "key" },
        { title: "Valor", dataIndex: "value", render: (v: any) => <span style={{ wordBreak: 'break-all' }}>{String(v)}</span> },
      ]}
      rowKey="__id"
    />
  );

  const paneStyle = { padding: "14px 18px" };

  const cookieTab = (
    <div style={paneStyle}>
      {(res.cookies || []).length === 0 ? (
        <div style={{ color: "var(--rb-text-muted)", padding: "8px 0" }}>Sin cookies</div>
      ) : (
        (res.cookies || []).map((c: string, i: number) => (
          <div key={i} style={{ fontFamily: "monospace", fontSize: 12, padding: "4px 0", borderBottom: "1px solid var(--rb-border-subtle)" }}>
            {c}
          </div>
        ))
      )}
    </div>
  );

  return (
    <Tabs
      className="rb-response-tabs"
      items={[
        { key: "body", label: "Cuerpo", children: bodyTab },
        { key: "headers", label: `Cabeceras${headers.length ? ` (${headers.length})` : ''}`, children: headerTab },
        { key: "cookies", label: "Cookies", children: cookieTab },
        {
          key: "request",
          label: "Petición",
          children: (
            <div style={{ fontSize: 12, ...paneStyle }}>
              {!res.sentRequest && (
                <div style={{ color: "var(--rb-text-muted)", padding: "8px 0" }}>Sin información de la petición</div>
              )}
              {res.sentRequest && (
                <div>
                  <div>
                    <strong>{res.sentRequest.method}</strong>{" "}
                    {res.sentRequest.url}
                  </div>
                  <div style={{ marginTop: 8, color: "var(--rb-text-muted)" }}>Cabeceras</div>
                  <table
                    style={{
                      width: "100%",
                      fontSize: 11,
                      borderCollapse: "collapse",
                    }}
                  >
                    <tbody>
                      {Object.keys(res.sentRequest.headers || {}).map((k) => (
                        <tr key={k}>
                          <td style={{ padding: "2px 4px", color: "var(--rb-text-muted)" }}>
                            {k}
                          </td>
                          <td style={{ padding: "2px 4px" }}>
                            {String(res.sentRequest.headers[k])}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {res.sentRequest.body &&
                    res.sentRequest.body !== "[binary/multipart]" && (
                      <>
                        <div style={{ marginTop: 8, color: "var(--rb-text-muted)" }}>Cuerpo</div>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>
                          {res.sentRequest.body}
                        </pre>
                      </>
                    )}
                </div>
              )}
            </div>
          ),
        },
        {
          key: "tests",
          label: `Pruebas (${passedCount}/${tests.length})`,
          children: (
            <div style={paneStyle}>
              {tests.length === 0 && (
                <div style={{ color: "var(--rb-text-muted)", padding: "8px 0" }}>Sin pruebas</div>
              )}
              {tests.map((t: any, i: number) => (
                <div key={i} style={{ marginBottom: 8 }}>
                  <Tag style={{ background: t.passed ? 'var(--rb-success-subtle)' : 'var(--rb-error-subtle)', color: t.passed ? 'var(--rb-success)' : 'var(--rb-error)', borderColor: 'transparent', fontWeight: 600 }}>
                    {t.passed ? "PASA" : "FALLA"}
                  </Tag>{" "}
                  {t.name}
                  {t.error && (
                    <div style={{ color: "var(--rb-error)", fontSize: 12, marginLeft: 50 }}>
                      {t.error}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ),
        },
        {
          key: "console",
          label: "Consola",
          children: (
            <div style={{ fontFamily: "monospace", fontSize: 12, ...paneStyle }}>
              {logs.length === 0 && (
                <div style={{ color: "var(--rb-text-muted)", padding: "8px 0" }}>Sin logs</div>
              )}
              {logs.map((l: string, i: number) => (
                <div key={i} style={{ padding: "3px 0", borderBottom: "1px solid var(--rb-border-subtle)" }}>{l}</div>
              ))}
            </div>
          ),
        },
      ]}
    />
  );
}
