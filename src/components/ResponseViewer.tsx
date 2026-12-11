import { useState } from "react";
import { Tabs, Tag, Button, Input, Space, Table, message, Select } from "antd";
import { Copy, Download, Search } from "lucide-react";
import Editor from "@monaco-editor/react";
import { useTabs } from "../stores/tabs";
import { useSettings } from "../stores/settings";
import { defineLagoonThemes } from "../theme/monaco";

export default function ResponseViewer({ tabId }: { tabId: string }) {
  const tab = useTabs((s) => s.tabs.find((t) => t.id === tabId));
  const monacoTheme = useSettings(s => (s.theme === 'dark' ? 'restbox-dark' : 'restbox-light'));
  const res = tab?.response;
  const [view, setView] = useState<"pretty" | "raw">("pretty");
  const [search, setSearch] = useState("");

  if (!res)
    return (
      <div style={{ color: "var(--rb-text-muted)", padding: 24, textAlign: "center" }}>
        Todavía no hay respuesta. Ejecutá una petición para verla acá.
      </div>
    );

  const statusColor =
    res.status >= 200 && res.status < 300
      ? '#059669'
      : res.status >= 400
        ? '#DC2626'
        : '#D97706';

  const bodyText = res.bodyText || "";
  const isJson = (() => {
    try {
      JSON.parse(bodyText);
      return true;
    } catch {
      return false;
    }
  })();
  const pretty = isJson
    ? JSON.stringify(JSON.parse(bodyText), null, 2)
    : bodyText;

  const displayBody = view === "pretty" ? pretty : bodyText;

  // filter by search
  const filtered = search
    ? displayBody
        .split("\n")
        .filter((l: string) => l.toLowerCase().includes(search.toLowerCase()))
        .join("\n")
    : displayBody;

  const handleCopy = () => {
    navigator.clipboard.writeText(displayBody);
    message.success("Copiado");
  };

  const handleDownload = async () => {
    const fp = await window.api.dialog.saveFile({
      defaultPath: "response.bin",
    });
    if (fp) {
      // decode base64
      const buf = Uint8Array.from(atob(res.body), (c) => c.charCodeAt(0));
      // Can't write directly from renderer; use a hidden? We'll use fetch? Instead use node via ipc not available. Use Blob download.
      const blob = new Blob([buf]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fp.split("/").pop() || "response.bin";
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const headers = res.headers || [];
  const isImage = (res.contentType || "").startsWith("image/");
  const tests = res.tests || [];
  const logs = res.logs || [];

  const overview = (
    <Space style={{ marginBottom: 8 }}>
      <Tag color={statusColor}>
        {res.status} {res.statusText}
      </Tag>
      <Tag>Time: {res.duration} ms</Tag>
      <Tag>Size: {res.size} B</Tag>
      <Tag>{res.contentType}</Tag>
      <Tag>{res.timestamp}</Tag>
    </Space>
  );

  const bodyTab = (
    <div>
      {overview}
      <Space style={{ marginBottom: 8 }}>
        <Select
          value={view}
          onChange={setView}
          options={[
            { value: "pretty", label: "Pretty" },
            { value: "raw", label: "Raw" },
          ]}
          size="small"
        />
        <Input
          size="small"
          placeholder="Buscar"
          prefix={<Search size={14} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 200 }}
        />
        <Button size="small" icon={<Copy size={14} />} onClick={handleCopy}>
          Copy
        </Button>
        <Button
          size="small"
          icon={<Download size={14} />}
          onClick={handleDownload}
        >
          Download
        </Button>
      </Space>
      {res.error && (
        <div style={{ color: "red", marginBottom: 8 }}>{res.error}</div>
      )}
      {isImage ? (
        <img
          src={`data:${res.contentType};base64,${res.body}`}
          alt="response"
          style={{ maxWidth: "100%" }}
        />
      ) : (
        <Editor
          height="360px"
          language={isJson ? "json" : "plaintext"}
          theme={monacoTheme} beforeMount={defineLagoonThemes}
          value={filtered}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 13,
          }}
        />
      )}
    </div>
  );

  const headerTab = (
    <Table
      size="small"
      pagination={false}
      locale={{ emptyText: 'La respuesta no trajo headers' }}
      dataSource={headers}
      columns={[
        { title: "Key", dataIndex: "key" },
        { title: "Value", dataIndex: "value" },
      ]}
      rowKey={(r: any) => r.key}
    />
  );

  const cookieTab = (
    <div>
      {(res.cookies || []).length === 0 ? (
        <div style={{ color: "var(--rb-text-muted)" }}>No cookies</div>
      ) : (
        (res.cookies || []).map((c: string, i: number) => (
          <div key={i} style={{ fontFamily: "monospace", fontSize: 12 }}>
            {c}
          </div>
        ))
      )}
    </div>
  );

  return (
    <Tabs
      items={[
        { key: "body", label: "Body", children: bodyTab },
        { key: "headers", label: "Headers", children: headerTab },
        { key: "cookies", label: "Cookies", children: cookieTab },
        {
          key: "request",
          label: "Request",
          children: (
            <div style={{ fontSize: 12 }}>
              {!res.sentRequest && (
                <div style={{ color: "var(--rb-text-muted)" }}>No request info</div>
              )}
              {res.sentRequest && (
                <div>
                  <div>
                    <strong>{res.sentRequest.method}</strong>{" "}
                    {res.sentRequest.url}
                  </div>
                  <div style={{ marginTop: 8, color: "var(--rb-text-muted)" }}>Headers</div>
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
                        <div style={{ marginTop: 8, color: "var(--rb-text-muted)" }}>Body</div>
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
          label: `Tests (${tests.filter((t: any) => t.passed).length}/${tests.length})`,
          children: (
            <div>
              {tests.length === 0 && (
                <div style={{ color: "var(--rb-text-muted)" }}>No tests</div>
              )}
              {tests.map((t: any, i: number) => (
                <div key={i} style={{ marginBottom: 4 }}>
                  <Tag color={t.passed ? '#059669' : "red"}>
                    {t.passed ? "PASS" : "FAIL"}
                  </Tag>{" "}
                  {t.name}
                  {t.error && (
                    <div style={{ color: "red", fontSize: 12, marginLeft: 50 }}>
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
          label: "Console",
          children: (
            <div style={{ fontFamily: "monospace", fontSize: 12 }}>
              {logs.length === 0 && (
                <div style={{ color: "var(--rb-text-muted)" }}>No logs</div>
              )}
              {logs.map((l: string, i: number) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          ),
        },
      ]}
    />
  );
}
